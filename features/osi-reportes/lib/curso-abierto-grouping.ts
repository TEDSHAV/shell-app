import type {
  CapacitacionAjusteRaw,
  NivelAgrupacion,
  OsiRawRow,
  OsiSesionRaw,
  SemaforoKey,
} from "../types";

export const ESTATUS_PENDIENTE = 10;
export const ESTATUS_EN_PROCESO = 11;
export const ESTATUS_EJECUTADO = 12;
export const ESTATUS_SUSPENDIDA = 39;
export const ESTATUS_REAGENDADO = 46;

const RIF_SHA = "J-31315131-9";
const SEDE_ABIERTA_REGEX =
  /(sha|rasil|hotel|aula|sede|oficina|sal[oó]n)/i;

export function mapEstatusSemaforo(idEstatus: number | null): SemaforoKey {
  switch (idEstatus) {
    case ESTATUS_EJECUTADO:
      return "Ejecutado";
    case ESTATUS_EN_PROCESO:
      return "En Proceso";
    case ESTATUS_REAGENDADO:
      return "Reagendado";
    case ESTATUS_SUSPENDIDA:
      return "No Ejecutada";
    case ESTATUS_PENDIENTE:
    default:
      return "Pendiente";
  }
}

export function esTipoCapacitacion(tipo: string | null | undefined): boolean {
  const norm = (tipo ?? "").trim().toLowerCase();
  return norm.includes("capacit");
}

export function esTipoServicioTecnico(tipo: string | null | undefined): boolean {
  const norm = (tipo ?? "").trim().toLowerCase();
  return norm.includes("tecnic") || norm.includes("técnic");
}

export function esModalidadAbierto(modalidad: string | null | undefined): boolean {
  return (modalidad ?? "").toLowerCase().includes("abierto");
}

export function esSedeAbierta(osi: Pick<OsiRawRow, "cliente_rif" | "direccion_ejecucion" | "servicio">): boolean {
  if ((osi.cliente_rif ?? "").trim().toUpperCase() === RIF_SHA) return true;
  if (SEDE_ABIERTA_REGEX.test(osi.direccion_ejecucion ?? "")) return true;
  if ((osi.servicio ?? "").toUpperCase().includes("EXCELENCIA OPERACIONAL")) return true;
  return false;
}

export function horasTotalesOsi(osi: Pick<OsiRawRow, "horas_academicas_ejecucion" | "horas_ecc" | "horas_academicas_solped">): number {
  const raw =
    osi.horas_academicas_ejecucion ??
    osi.horas_ecc ??
    osi.horas_academicas_solped ??
    0;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function fechaIsoSoloDia(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return null;
}

export interface CapOsiGroupResult {
  /** Mapa id_osi -> clave de grupo efectivo */
  groupKeyByOsi: Map<number, string>;
  /** Mapa clave de grupo -> lista de OSIs integrantes + nivel de regla aplicado */
  groups: Map<
    string,
    {
      key: string;
      nivel: NivelAgrupacion;
      titularId: number;
      osiIds: number[];
      fechaRef: string;
    }
  >;
}

/**
 * Aplica la cascada de 4 niveles para agrupar OSIs de Capacitación que pertenecen
 * al mismo curso abierto / dictado compartido:
 *  - Nivel 1: vínculo nativo `id_curso_abierto`.
 *  - Nivel 2: ajuste explícito `capacitacion_indicadores_ajustes.emitido_en_otra_osi = true` -> `osi_referencia_id`.
 *  - Nivel 3: modalidad `Abierto` en sede SHA/Hotel/Aula compartiendo `(fecha, id_servicio, sede/estado)` (aunque >1 OSI tenga honorarios).
 *  - Nivel 4: absorción de acompañantes (`In-House` / `In-Company`) con `costo_honorarios_instructor = 0` en sede abierta
 *             que compartan `(fecha, id_servicio, sede/estado)` con un grupo abierto o titular con honorarios.
 */
export function agruparOsisCapacitacion(
  capOsis: OsiRawRow[],
  sesionesByOsi: Map<number, OsiSesionRaw[]>,
  ajustesByOsi: Map<number, CapacitacionAjusteRaw>,
): CapOsiGroupResult {
  const byId = new Map<number, OsiRawRow>();
  for (const osi of capOsis) byId.set(osi.id_osi, osi);

  // Union-Find simple para fusionar OSIs sin perder trazabilidad del nivel
  const parent = new Map<number, number>();
  const levelByRoot = new Map<number, NivelAgrupacion>();
  for (const osi of capOsis) parent.set(osi.id_osi, osi.id_osi);

  const find = (id: number): number => {
    let cur = id;
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur)!;
    }
    let x = id;
    while (parent.get(x) !== cur) {
      const next = parent.get(x)!;
      parent.set(x, cur);
      x = next;
    }
    return cur;
  };

  const union = (a: number, b: number, nivel: NivelAgrupacion) => {
    if (!parent.has(a) || !parent.has(b)) return;
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    // Preferir como raíz a quien tenga costo_honorarios_instructor > 0 o menor id_osi
    const oa = byId.get(ra)!;
    const ob = byId.get(rb)!;
    const costA = Number(oa.costo_honorarios_instructor ?? 0);
    const costB = Number(ob.costo_honorarios_instructor ?? 0);
    const keepA = costA > 0 && costB <= 0 ? true : costB > 0 && costA <= 0 ? false : ra < rb;
    const winner = keepA ? ra : rb;
    const loser = keepA ? rb : ra;
    parent.set(loser, winner);
    const prevNivel = levelByRoot.get(winner);
    levelByRoot.set(winner, prevNivel ? (Math.min(prevNivel, nivel) as NivelAgrupacion) : nivel);
  };

  // Helper: fechas activas de sesión de cada OSI (para comparar coincidencias por fecha)
  const fechasSesionDeOsi = (osi: OsiRawRow): string[] => {
    const ses = (sesionesByOsi.get(osi.id_osi) ?? []).filter((s) => !s.no_se_dio);
    const fechas = new Set<string>();
    for (const s of ses) {
      const f = fechaIsoSoloDia(s.fecha_ejecutada) ?? fechaIsoSoloDia(s.fecha);
      if (f) fechas.add(f);
    }
    if (fechas.size === 0) {
      const aj = ajustesByOsi.get(osi.id_osi);
      const fallback =
        fechaIsoSoloDia(aj?.fecha_ejecucion) ??
        fechaIsoSoloDia(osi.fecha_inicio_real) ??
        fechaIsoSoloDia(osi.fecha_emision);
      if (fallback) fechas.add(fallback);
    }
    return [...fechas].sort();
  };

  // NIVEL 1: Vínculo nativo `curso_abierto`
  const byCursoAbierto = new Map<number, number[]>();
  for (const osi of capOsis) {
    if (osi.id_curso_abierto) {
      const arr = byCursoAbierto.get(osi.id_curso_abierto) ?? [];
      arr.push(osi.id_osi);
      byCursoAbierto.set(osi.id_curso_abierto, arr);
    }
  }
  for (const ids of byCursoAbierto.values()) {
    for (let i = 1; i < ids.length; i++) union(ids[0], ids[i], 1);
  }

  // NIVEL 2: Ajuste explícito `emitido_en_otra_osi = true`
  for (const osi of capOsis) {
    const aj = ajustesByOsi.get(osi.id_osi);
    if (aj?.emitido_en_otra_osi && aj.osi_referencia_id && byId.has(aj.osi_referencia_id)) {
      union(aj.osi_referencia_id, osi.id_osi, 2);
    }
  }

  // Índice por (fecha, id_servicio, ubicacion) para Niveles 3 y 4
  const buckets = new Map<string, OsiRawRow[]>();
  for (const osi of capOsis) {
    if (!osi.id_servicio) continue;
    const ubic = `${osi.id_sede ?? "s0"}|${osi.id_estado ?? "e0"}`;
    for (const f of fechasSesionDeOsi(osi)) {
      const k = `${f}|${osi.id_servicio}|${ubic}`;
      const list = buckets.get(k) ?? [];
      list.push(osi);
      buckets.set(k, list);
    }
  }

  // NIVEL 3: Todas las OSIs `Abierto` en sede abierta en el mismo bucket
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const abiertas = list.filter((o) => esModalidadAbierto(o.modalidad) && esSedeAbierta(o));
    for (let i = 1; i < abiertas.length; i++) {
      union(abiertas[0].id_osi, abiertas[i].id_osi, 3);
    }
  }

  // NIVEL 4: Absorción de acompañantes ($0 honorarios) en sede abierta compartiendo bucket
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const enSedeAbierta = list.filter((o) => esSedeAbierta(o));
    if (enSedeAbierta.length < 2) continue;

    const conAbierto = enSedeAbierta.some((o) => esModalidadAbierto(o.modalidad));
    const conCosto = enSedeAbierta.filter((o) => Number(o.costo_honorarios_instructor ?? 0) > 0);
    if (!conAbierto && conCosto.length > 1) {
      // Múltiples cursos independientes en sede SHA/hotel con honorarios propios (p. ej. 2 salones In-House)
      continue;
    }

    const anchor =
      conCosto[0] ??
      enSedeAbierta.find((o) => esModalidadAbierto(o.modalidad)) ??
      enSedeAbierta[0];

    for (const candidate of enSedeAbierta) {
      if (candidate.id_osi === anchor.id_osi) continue;
      const costo = Number(candidate.costo_honorarios_instructor ?? 0);
      if (costo <= 0 || (esModalidadAbierto(candidate.modalidad) && conAbierto)) {
        union(anchor.id_osi, candidate.id_osi, 4);
      }
    }
  }

  // Construir mapa final de grupos
  const membersByRoot = new Map<number, number[]>();
  for (const osi of capOsis) {
    const r = find(osi.id_osi);
    const arr = membersByRoot.get(r) ?? [];
    arr.push(osi.id_osi);
    membersByRoot.set(r, arr);
  }

  const groupKeyByOsi = new Map<number, string>();
  const groups: CapOsiGroupResult["groups"] = new Map();

  for (const [root, osiIds] of membersByRoot.entries()) {
    // Determinar titular: quien tenga honorarios > 0 (mayor costo), o que NO tenga emitido_en_otra_osi, o menor id_osi
    const sorted = [...osiIds].sort((a, b) => {
      const oa = byId.get(a)!;
      const ob = byId.get(b)!;
      const ajA = ajustesByOsi.get(a)?.emitido_en_otra_osi ? 1 : 0;
      const ajB = ajustesByOsi.get(b)?.emitido_en_otra_osi ? 1 : 0;
      if (ajA !== ajB) return ajA - ajB;
      const cA = Number(oa.costo_honorarios_instructor ?? 0);
      const cB = Number(ob.costo_honorarios_instructor ?? 0);
      if (cA !== cB) return cB - cA;
      return a - b;
    });
    const titularId = sorted[0];
    const titular = byId.get(titularId)!;
    const fechaRef =
      fechasSesionDeOsi(titular)[0] ??
      fechaIsoSoloDia(titular.fecha_inicio_real) ??
      fechaIsoSoloDia(titular.fecha_emision) ??
      "";
    const key = `grp-${titularId}`;
    const nivel = levelByRoot.get(root) ?? 3;
    groups.set(key, { key, nivel, titularId, osiIds: sorted, fechaRef });
    for (const id of sorted) groupKeyByOsi.set(id, key);
  }

  return { groupKeyByOsi, groups };
}

export interface SesionEjecutadaItem {
  id_osi: number;
  groupKey: string;
  fecha: string;
  horas: number;
}

/**
 * Calcula las sesiones ejecutadas de una OSI CAP (solo id_estatus = 12).
 * Divide las horas totales de la OSI entre sus sesiones no canceladas (`no_se_dio = false`)
 * y asigna cada sesión a su `fecha_ejecutada` (con fallback a `fecha`).
 */
export function sesionesEjecutadasCap(
  osi: OsiRawRow,
  sesiones: OsiSesionRaw[],
  groupKey: string,
  ajuste?: CapacitacionAjusteRaw,
): SesionEjecutadaItem[] {
  if (osi.id_estatus !== ESTATUS_EJECUTADO) return [];
  const totalHoras = horasTotalesOsi(osi);
  const validas = sesiones.filter((s) => !s.no_se_dio);

  if (validas.length === 0) {
    const f =
      fechaIsoSoloDia(ajuste?.fecha_ejecucion) ??
      fechaIsoSoloDia(osi.fecha_inicio_real) ??
      fechaIsoSoloDia(osi.fecha_emision);
    return f ? [{ id_osi: osi.id_osi, groupKey, fecha: f, horas: totalHoras }] : [];
  }

  const horasPorSesion = totalHoras / validas.length;
  const items: SesionEjecutadaItem[] = [];
  for (const s of validas) {
    const f =
      fechaIsoSoloDia(s.fecha_ejecutada) ??
      fechaIsoSoloDia(s.fecha) ??
      fechaIsoSoloDia(ajuste?.fecha_ejecucion) ??
      fechaIsoSoloDia(osi.fecha_inicio_real);
    if (!f) continue;
    items.push({
      id_osi: osi.id_osi,
      groupKey,
      fecha: f,
      horas: horasPorSesion,
    });
  }
  return items;
}
