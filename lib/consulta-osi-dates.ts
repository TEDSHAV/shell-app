import type { OSIDateFilterType, OSIListFilters } from "@/types/osi";

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DAY_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Extracts a YYYY-MM-DD calendar day from a date-only string or ISO prefix,
 * returning null for empty or invalid values.
 */
export function normalizeIsoDay(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const m = trimmed.match(ISO_DAY_PREFIX_RE);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/**
 * Formats a date-only ("YYYY-MM-DD") or ISO timestamp string for Consulta de OSIs
 * (e.g. "12 dic 2026"). Pure date-only values are parsed at local noon so they
 * never shift across timezones; full timestamps are formatted in America/Caracas
 * to match the server-side -04:00 issue-date filter boundaries.
 */
export function formatOsiTableDate(value: string | null | undefined): string {
  if (!value) return "-";
  const trimmed = value.trim();
  if (!trimmed) return "-";

  const pureMatch = trimmed.match(DATE_ONLY_RE);
  if (pureMatch) {
    const d = new Date(`${trimmed}T12:00:00`);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Caracas",
  });
}

export interface SessionDateRowInput {
  nro_sesion: number;
  fecha: string | null;
  fecha_reagendada?: string | null;
  reagenda_count?: number | null;
  fecha_ejecutada?: string | null;
}

export interface EnProcesoStepDateInput {
  nro_sesion: number;
  completed?: boolean | null;
  step_metadata?: Record<string, unknown> | null;
}

export interface OsiSessionDatesSummary {
  fecha_planificada_inicio: string | null;
  fecha_planificada_fin: string | null;
  fecha_reagendada_inicio: string | null;
  fecha_reagendada_fin: string | null;
  reagendada_por_confirmar: boolean;
  fecha_ejecutada_inicio: string | null;
  fecha_ejecutada_fin: string | null;
  sesiones_ejecutadas_count: number;
}

/**
 * Summarizes planned, rescheduled, and executed date ranges across an OSI's
 * sessions (and optional capacitacion `en_proceso` step metadata), falling back
 * to `v_osi_lista.fecha_inicio_real` / `fecha_fin_real` when no `osi_sesion`
 * rows exist.
 */
export function summarizeOsiSessionDates(params: {
  sessions: SessionDateRowInput[];
  steps?: EnProcesoStepDateInput[];
  fallbackInicio?: string | null;
  fallbackFin?: string | null;
}): OsiSessionDatesSummary {
  const { sessions, steps = [], fallbackInicio, fallbackFin } = params;

  const stepBySesion = new Map<number, EnProcesoStepDateInput>();
  for (const st of steps) {
    stepBySesion.set(Number(st.nro_sesion ?? 1), st);
  }

  const plannedDates: string[] = [];
  const rescheduledDates: string[] = [];
  const executedDates: string[] = [];
  let reagendadaPorConfirmar = false;

  const readStepReschedule = (st: EnProcesoStepDateInput | undefined) => {
    if (!st || st.completed) return { isRescheduled: false, newDate: null as string | null };
    const meta = st.step_metadata ?? null;
    const flag = meta?.is_rescheduled === true || meta?.is_rescheduled === "true";
    const newDate = flag ? normalizeIsoDay(meta?.new_date) : null;
    return { isRescheduled: flag, newDate };
  };

  const readStepExecuted = (st: EnProcesoStepDateInput | undefined): string | null => {
    if (!st || !st.completed) return null;
    return normalizeIsoDay(st.step_metadata?.fecha_ejecutada);
  };

  if (sessions.length > 0) {
    for (const s of sessions) {
      const planned = normalizeIsoDay(s.fecha);
      if (planned) plannedDates.push(planned);

      const st = stepBySesion.get(Number(s.nro_sesion ?? 1));
      const stepResched = readStepReschedule(st);
      const resched = normalizeIsoDay(s.fecha_reagendada) ?? stepResched.newDate;
      if (resched) {
        rescheduledDates.push(resched);
      } else if (!normalizeIsoDay(s.fecha_ejecutada) && ((s.reagenda_count ?? 0) > 0 || stepResched.isRescheduled)) {
        reagendadaPorConfirmar = true;
      }

      const exec = normalizeIsoDay(s.fecha_ejecutada) ?? readStepExecuted(st);
      if (exec) {
        executedDates.push(exec);
      }
    }
  } else {
    // No materialized osi_sesion rows yet — inspect step metadata if present
    for (const st of steps) {
      const stepResched = readStepReschedule(st);
      if (stepResched.newDate) {
        rescheduledDates.push(stepResched.newDate);
      } else if (stepResched.isRescheduled) {
        reagendadaPorConfirmar = true;
      }
      const exec = readStepExecuted(st);
      if (exec) executedDates.push(exec);
    }
  }

  plannedDates.sort();
  rescheduledDates.sort();
  executedDates.sort();

  const planInicio =
    plannedDates.length > 0 ? plannedDates[0] : normalizeIsoDay(fallbackInicio);
  const planFin =
    plannedDates.length > 0
      ? plannedDates[plannedDates.length - 1]
      : normalizeIsoDay(fallbackFin) ?? planInicio;

  return {
    fecha_planificada_inicio: planInicio,
    fecha_planificada_fin: planFin,
    fecha_reagendada_inicio: rescheduledDates[0] ?? null,
    fecha_reagendada_fin:
      rescheduledDates.length > 0 ? rescheduledDates[rescheduledDates.length - 1] : null,
    reagendada_por_confirmar: reagendadaPorConfirmar,
    fecha_ejecutada_inicio: executedDates[0] ?? null,
    fecha_ejecutada_fin:
      executedDates.length > 0 ? executedDates[executedDates.length - 1] : null,
    sesiones_ejecutadas_count: executedDates.length,
  };
}

/**
 * Resolves the effective service-date filter type and bounds, preserving
 * backward compatibility with legacy executionDateFrom / executionDateTo.
 */
export function resolveEffectiveDateFilter(filters: OSIListFilters): {
  type: OSIDateFilterType;
  from: string | undefined;
  to: string | undefined;
} {
  const hasLegacyExec = Boolean(filters.executionDateFrom || filters.executionDateTo);
  const type: OSIDateFilterType =
    filters.dateFilterType ?? (hasLegacyExec ? "ejecutada" : "planificada");
  const from = (filters.dateFrom || filters.executionDateFrom || "").trim() || undefined;
  const to = (filters.dateTo || filters.executionDateTo || "").trim() || undefined;
  return { type, from, to };
}

/**
 * Intersects optional OSI ID sets. `null` represents "unconstrained".
 */
export function intersectOptionalIdSets(
  ...sets: Array<Set<number> | null>
): Set<number> | null {
  let acc: Set<number> | null = null;
  for (const s of sets) {
    if (s === null) continue;
    if (acc === null) {
      acc = new Set(s);
    } else {
      for (const id of acc) {
        if (!s.has(id)) acc.delete(id);
      }
    }
  }
  return acc;
}
