"use server";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAdminClient, createClient, peek_dev_db_target } from "@/lib/supabase/server";
import type { DevDbTarget } from "@/lib/supabase/dev-db";
import { notifySessionStatusChange } from "@/actions/osi-session-notifications";
import { getOSIComentariosResumen } from "@/actions/osi-comentarios";
import { getOSICertificados } from "@/actions/osi-extras";
import {
  getUserRole,
  getUserRolesByApp,
  getUserPermissionsByApp,
  getUsuarioDepartamento,
} from "@/actions/apps";
import { has_permission_slug } from "@/lib/ted-slugs";
import type { BuildOsiPreviewInput } from "@sha/osi-formato";
import {
  has_cap_cierre_certificados_step,
  parse_osi_cost_visibility_row,
  user_can_reveal_osi_costs,
} from "@sha/osi-formato";
import type {
  OSIListFilters,
  OSIListItem,
  OSIListResult,
  OSIListFilterOptions,
  OSIStatusOption,
  OSISession,
  OSISessionsFinalCheck,
  SessionExecutionPayload,
  OsiNota,
  OsiGuiaEnvio,
} from "@/types/osi";
import { OSI_STATUS_EJECUTADO_ID } from "@/types/osi";
import {
  intersectOptionalIdSets,
  resolveEffectiveDateFilter,
  summarizeOsiSessionDates,
  type EnProcesoStepDateInput,
  type OsiSessionDatesSummary,
  type SessionDateRowInput,
} from "@/lib/consulta-osi-dates";

// --- Server-side memory cache for default page 1 OSI list ---
interface OsiListCacheEntry {
  result: OSIListResult;
  timestamp: number;
}
const osiListServerCache = new Map<string, OsiListCacheEntry>();
const OSI_LIST_SERVER_CACHE_TTL = 30_000; // 30 seconds

export async function clearOsiListServerCache() {
  osiListServerCache.clear();
}

// --- Caches for OSI Preview ---
let catalogoServiciosCache: { data: Record<number, string>; timestamp: number } | null = null;
const CATALOGO_SERVICIOS_TTL = 300_000; // 5 minutes

async function getCachedServicioNombreById(supabase: any): Promise<Record<number, string>> {
  const now = Date.now();
  if (catalogoServiciosCache && now - catalogoServiciosCache.timestamp < CATALOGO_SERVICIOS_TTL) {
    return catalogoServiciosCache.data;
  }
  const { data: servicios_rows } = await supabase
    .from("catalogo_servicios")
    .select("id, nombre")
    .limit(500);

  const map: Record<number, string> = {};
  for (const row of servicios_rows ?? []) {
    const id = Number((row as { id?: number }).id ?? 0);
    const nombre = String((row as { nombre?: string }).nombre ?? "").trim();
    if (id > 0 && nombre) {
      map[id] = nombre;
    }
  }
  catalogoServiciosCache = { data: map, timestamp: now };
  return map;
}

let visibilityConfigCache: {
  data: Map<string, ReturnType<typeof parse_osi_cost_visibility_row>>;
  timestamp: number;
} | null = null;
const VISIBILITY_CONFIG_TTL = 300_000; // 5 minutes

async function getCachedVisibilityByFormato(supabase: any) {
  const now = Date.now();
  if (visibilityConfigCache && now - visibilityConfigCache.timestamp < VISIBILITY_CONFIG_TTL) {
    return visibilityConfigCache.data;
  }
  const { data: visibility_rows } = await supabase
    .from("osi_cost_visibility_config")
    .select("*");

  const map = new Map<string, ReturnType<typeof parse_osi_cost_visibility_row>>();
  for (const row of visibility_rows ?? []) {
    const parsed = parse_osi_cost_visibility_row(row as Record<string, unknown>);
    if (parsed) map.set(parsed.formato, parsed);
  }
  visibilityConfigCache = { data: map, timestamp: now };
  return map;
}

async function getPreviewUserContext(supabase: any) {
  const [userRes, appRoles, permsByApp] = await Promise.all([
    supabase.auth.getUser(),
    getUserRolesByApp(),
    getUserPermissionsByApp(),
  ]);

  let departamento_id: number | null = null;
  let usuario_id: number | null = null;
  const user = userRes?.data?.user;
  if (user) {
    const { data: usuario } = await supabase
      .from("usuarios")
      .select("id, departamento")
      .eq("id_auth", user.id)
      .maybeSingle();
    const id = Number(usuario?.id ?? 0);
    usuario_id = Number.isFinite(id) && id > 0 ? id : null;
    const dept = Number(usuario?.departamento ?? 0);
    departamento_id = Number.isFinite(dept) && dept > 0 ? dept : null;
  }

  const perms = permsByApp || {};
  const permission_slugs = [
    ...(perms.sgestion ?? []),
    ...(perms.scapacitacion ?? []),
  ];

  return {
    appRoles: appRoles || {},
    usuario_id,
    departamento_id,
    permission_slugs,
  };
}

const OSI_LIST_SELECT_COLUMNS =
  "id_osi, nro_osi, nombre_empresa, servicio, tipo_servicio, id_ciudad_direccion_ejecucion_efectiva, ejecutivo_negocios, fecha_inicio_real, fecha_fin_real, fecha_emision, participantes_ejecucion, participantes_max_solped, id_estatus, sesiones_ejecucion";
const OSI_LIST_STATUS_REAGENDADO_ID = 46;
const POSTGREST_BATCH_SIZE = 1000;
const POSTGREST_IN_FILTER_LIMIT = 400;

async function fetchAllPaginatedRows<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null }>,
): Promise<{ rows: T[]; error: { message?: string; code?: string } | null }> {
  const rows: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await buildQuery(offset, offset + POSTGREST_BATCH_SIZE - 1);
    if (error) return { rows, error };
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < POSTGREST_BATCH_SIZE) break;
    offset += POSTGREST_BATCH_SIZE;
  }
  return { rows, error: null };
}

async function fetchRescheduledStatusOsiSet(
  admin: Awaited<ReturnType<typeof createAdminClient>>,
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Set<number>> {
  const [osiRowsRes, sesRowsRes, stepRowsRes] = await Promise.all([
    fetchAllPaginatedRows<{ id: number }>((from, to) =>
      supabase
        .from("ejecucion_osi")
        .select("id")
        .eq("id_estatus", OSI_LIST_STATUS_REAGENDADO_ID)
        .range(from, to),
    ),
    fetchAllPaginatedRows<{ id_osi: number }>((from, to) =>
      admin
        .from("osi_sesion")
        .select("id_osi")
        .is("fecha_ejecutada", null)
        .or("fecha_reagendada.not.is.null,reagenda_count.gt.0")
        .range(from, to),
    ),
    fetchAllPaginatedRows<{ osi_id: number }>((from, to) =>
      admin
        .from("capacitacion_proceso_steps")
        .select("osi_id")
        .eq("step_key", "en_proceso")
        .eq("completed", false)
        .eq("step_metadata->>is_rescheduled", "true")
        .range(from, to),
    ),
  ]);

  const ids = new Set<number>();
  for (const r of osiRowsRes.rows) ids.add(r.id);
  if (!sesRowsRes.error) {
    for (const r of sesRowsRes.rows) ids.add(r.id_osi);
  }
  if (!stepRowsRes.error) {
    for (const r of stepRowsRes.rows) ids.add(r.osi_id);
  }
  return ids;
}

async function fetchDateFilteredOsiSet(
  admin: Awaited<ReturnType<typeof createAdminClient>>,
  supabase: Awaited<ReturnType<typeof createClient>>,
  type: "planificada" | "reagendada" | "ejecutada",
  fromDate: string | undefined,
  toDate: string | undefined,
): Promise<Set<number>> {
  const ids = new Set<number>();

  if (type === "planificada") {
    const [sesRes, viewRes] = await Promise.all([
      fetchAllPaginatedRows<{ id_osi: number }>((from, to) => {
        let q = admin.from("osi_sesion").select("id_osi");
        if (fromDate) q = q.gte("fecha", fromDate);
        if (toDate) q = q.lte("fecha", toDate);
        return q.range(from, to);
      }),
      fetchAllPaginatedRows<{ id_osi: number }>((from, to) => {
        let q = supabase
          .from("v_osi_lista")
          .select("id_osi")
          .not("nro_osi", "like", "PEN-%");
        if (fromDate) q = q.gte("fecha_inicio_real", fromDate);
        if (toDate) q = q.lte("fecha_inicio_real", toDate);
        return q.range(from, to);
      }),
    ]);

    for (const r of sesRes.rows) ids.add(r.id_osi);

    // Fallback for OSIs without osi_sesion rows (e.g. Servicios Técnicos or legacy rows)
    const fallbackCandidates = viewRes.rows
      .map((r) => r.id_osi)
      .filter((id) => Number.isFinite(id) && !ids.has(id));
    if (fallbackCandidates.length > 0) {
      const hasAnySession = new Set<number>();
      for (let i = 0; i < fallbackCandidates.length; i += POSTGREST_IN_FILTER_LIMIT) {
        const chunk = fallbackCandidates.slice(i, i + POSTGREST_IN_FILTER_LIMIT);
        const { data: existingSes } = await admin
          .from("osi_sesion")
          .select("id_osi")
          .in("id_osi", chunk);
        for (const r of existingSes || []) {
          hasAnySession.add((r as { id_osi: number }).id_osi);
        }
      }
      for (const id of fallbackCandidates) {
        if (!hasAnySession.has(id)) ids.add(id);
      }
    }
    return ids;
  }

  if (type === "reagendada") {
    const [sesRes, stepRes] = await Promise.all([
      fetchAllPaginatedRows<{ id_osi: number }>((from, to) => {
        let q = admin
          .from("osi_sesion")
          .select("id_osi")
          .not("fecha_reagendada", "is", null);
        if (fromDate) q = q.gte("fecha_reagendada", fromDate);
        if (toDate) q = q.lte("fecha_reagendada", toDate);
        return q.range(from, to);
      }),
      fetchAllPaginatedRows<{ osi_id: number }>((from, to) => {
        let q = admin
          .from("capacitacion_proceso_steps")
          .select("osi_id")
          .eq("step_key", "en_proceso")
          .eq("completed", false)
          .eq("step_metadata->>is_rescheduled", "true")
          .not("step_metadata->>new_date", "is", null);
        if (fromDate) q = q.gte("step_metadata->>new_date", fromDate);
        if (toDate) q = q.lte("step_metadata->>new_date", toDate);
        return q.range(from, to);
      }),
    ]);
    if (!sesRes.error) {
      for (const r of sesRes.rows) ids.add(r.id_osi);
    }
    if (!stepRes.error) {
      for (const r of stepRes.rows) ids.add(r.osi_id);
    }
    return ids;
  }

  // type === "ejecutada"
  const [sesRes, stepRes] = await Promise.all([
    fetchAllPaginatedRows<{ id_osi: number }>((from, to) => {
      let q = admin
        .from("osi_sesion")
        .select("id_osi")
        .not("fecha_ejecutada", "is", null);
      if (fromDate) q = q.gte("fecha_ejecutada", fromDate);
      if (toDate) q = q.lte("fecha_ejecutada", toDate);
      return q.range(from, to);
    }),
    fetchAllPaginatedRows<{ osi_id: number }>((from, to) => {
      let q = admin
        .from("capacitacion_proceso_steps")
        .select("osi_id")
        .eq("step_key", "en_proceso")
        .eq("completed", true)
        .not("step_metadata->>fecha_ejecutada", "is", null);
      if (fromDate) q = q.gte("step_metadata->>fecha_ejecutada", fromDate);
      if (toDate) q = q.lte("step_metadata->>fecha_ejecutada", toDate);
      return q.range(from, to);
    }),
  ]);
  if (!sesRes.error) {
    for (const r of sesRes.rows) ids.add(r.id_osi);
  }
  if (!stepRes.error) {
    for (const r of stepRes.rows) ids.add(r.osi_id);
  }
  return ids;
}

interface OsiListQueryRow {
  id_osi: number | null;
  nro_osi: string | null;
  nombre_empresa: string | null;
  servicio: string | null;
  tipo_servicio: string | null;
  id_ciudad_direccion_ejecucion_efectiva: number | null;
  ejecutivo_negocios: string | null;
  fecha_inicio_real: string | null;
  fecha_fin_real: string | null;
  fecha_emision: string | null;
  participantes_ejecucion: number | null;
  participantes_max_solped: number | null;
  id_estatus: number | null;
  sesiones_ejecucion: number | null;
}

function buildFilteredOsiListQuery(
  supabase: Awaited<ReturnType<typeof createClient>>,
  selectColumns: string,
  filters: OSIListFilters,
  options?: { count?: "exact" },
) {
  let q = supabase
    .from("v_osi_lista")
    .select(selectColumns, options)
    .not("nro_osi", "like", "PEN-%");

  if (filters.tipoServicio === "capacitacion") {
    q = q.or("tipo_servicio.ilike.%capacitacion%,tipo_servicio.ilike.%capacitación%");
  } else if (filters.tipoServicio === "servicios_tecnicos") {
    q = q.or(
      "tipo_servicio.ilike.%servicios tecnicos%,tipo_servicio.ilike.%servicio tecnico%,tipo_servicio.ilike.%servicios técnicos%,tipo_servicio.ilike.%servicio técnico%",
    );
  }

  const trimmedNroOsi = filters.nroOsi
    ?.replace(/^#|^osi[\s-]*/i, "")
    .trim();
  if (trimmedNroOsi) {
    q = q.ilike("nro_osi", `%${trimmedNroOsi}%`);
  }

  if (filters.companyName?.trim()) {
    q = q.ilike("nombre_empresa", `%${filters.companyName.trim()}%`);
  }

  if (filters.ciudad) {
    const ciudadId = Number.parseInt(filters.ciudad, 10);
    if (Number.isFinite(ciudadId)) {
      q = q.eq("id_ciudad_direccion_ejecucion_efectiva", ciudadId);
    }
  }

  if (filters.ejecutivo?.trim()) {
    q = q.ilike("ejecutivo_negocios", `%${filters.ejecutivo.trim()}%`);
  }

  if (filters.issueDateFrom) {
    const fromStr = filters.issueDateFrom.includes("T")
      ? filters.issueDateFrom
      : `${filters.issueDateFrom}T00:00:00-04:00`;
    q = q.gte("fecha_emision", fromStr);
  }

  if (filters.issueDateTo) {
    const toStr = filters.issueDateTo.includes("T")
      ? filters.issueDateTo
      : `${filters.issueDateTo}T23:59:59.999-04:00`;
    q = q.lte("fecha_emision", toStr);
  }

  if (filters.status) {
    const statusId = Number.parseInt(filters.status, 10);
    if (Number.isFinite(statusId) && statusId !== OSI_LIST_STATUS_REAGENDADO_ID) {
      q = q.eq("id_estatus", statusId);
    }
  }

  return q;
}

export async function getOSIList(
  filters: OSIListFilters = {},
  page = 1,
  limit = 20,
): Promise<OSIListResult> {
  try {
    // Start access check concurrently with DB work to avoid an extra
    // sequential roundtrip on every filter keystroke.
    const accessFilterPromise = getUserOSIAccessFilter();
    const [target, supabase] = await Promise.all([
      peek_dev_db_target(),
      createClient(),
    ]);

    const effectiveDateFilter = resolveEffectiveDateFilter(filters);

    const isDefaultQuery =
      page === 1 &&
      limit === 20 &&
      !filters.nroOsi?.trim() &&
      !filters.companyName &&
      !filters.ciudad &&
      !filters.ejecutivo &&
      !effectiveDateFilter.from &&
      !effectiveDateFilter.to &&
      !filters.issueDateFrom &&
      !filters.issueDateTo &&
      !filters.status &&
      !filters.tipoServicio;

    if (isDefaultQuery) {
      const accessFilter = await accessFilterPromise;
      if (accessFilter === "none") return { osis: [], totalCount: 0 };
      const serverCacheKey = `${accessFilter}:${target}`;
      const cached = osiListServerCache.get(serverCacheKey);
      if (cached && Date.now() - cached.timestamp < OSI_LIST_SERVER_CACHE_TTL) {
        return cached.result;
      }
    }

    const needsIdPreFilter =
      Boolean(effectiveDateFilter.from || effectiveDateFilter.to) ||
      filters.status === String(OSI_LIST_STATUS_REAGENDADO_ID);

    let includeSet: Set<number> | null = null;

    if (needsIdPreFilter) {
      const admin = await createAdminClient(target);
      const [status46Set, dateSet] = await Promise.all([
        filters.status === String(OSI_LIST_STATUS_REAGENDADO_ID)
          ? fetchRescheduledStatusOsiSet(admin, supabase)
          : Promise.resolve(null),
        effectiveDateFilter.from || effectiveDateFilter.to
          ? fetchDateFilteredOsiSet(
              admin,
              supabase,
              effectiveDateFilter.type,
              effectiveDateFilter.from,
              effectiveDateFilter.to,
            )
          : Promise.resolve(null),
      ]);

      includeSet = intersectOptionalIdSets(status46Set, dateSet);

      if (includeSet !== null && includeSet.size === 0) {
        return { osis: [], totalCount: 0 };
      }
    }

    const offset = (page - 1) * limit;
    let data: OsiListQueryRow[] | null = null;
    let count: number | null = 0;

    const canUseDirectPostgrestIdFilter =
      includeSet === null || includeSet.size <= POSTGREST_IN_FILTER_LIMIT;

    if (canUseDirectPostgrestIdFilter) {
      let query = buildFilteredOsiListQuery(
        supabase,
        OSI_LIST_SELECT_COLUMNS,
        filters,
        { count: "exact" },
      );

      if (includeSet !== null) {
        query = query.in("id_osi", [...includeSet]);
      }

      const res = await query
        .order("fecha_inicio_real", { ascending: false, nullsFirst: false })
        .order("id_osi", { ascending: false })
        .range(offset, offset + limit - 1);

      if ((await accessFilterPromise) === "none") {
        return { osis: [], totalCount: 0 };
      }

      if (res.error) {
        if (res.error.code === "PGRST103") {
          return { osis: [], totalCount: res.count ?? 0 };
        }
        console.error("Error fetching OSI list:", res.error);
        return { osis: [], totalCount: 0, error: res.error.message };
      }

      data = res.data as unknown as OsiListQueryRow[];
      count = res.count;
    } else {
      // Large ID filter set (>400 IDs): fetch lightweight matching IDs in order,
      // intersect in memory, and hydrate only the requested page slice.
      const { rows: idRows, error: idError } = await fetchAllPaginatedRows<{ id_osi: number }>(
        (from, to) =>
          buildFilteredOsiListQuery(supabase, "id_osi", filters)
            .order("fecha_inicio_real", { ascending: false, nullsFirst: false })
            .order("id_osi", { ascending: false })
            .range(from, to) as unknown as PromiseLike<{
            data: { id_osi: number }[] | null;
            error: { message?: string; code?: string } | null;
          }>,
      );

      if ((await accessFilterPromise) === "none") {
        return { osis: [], totalCount: 0 };
      }

      if (idError) {
        console.error("Error fetching OSI list IDs:", idError);
        return { osis: [], totalCount: 0 };
      }

      const filteredIds: number[] = [];
      for (const r of idRows) {
        if (!Number.isFinite(r.id_osi)) continue;
        if (includeSet && !includeSet.has(r.id_osi)) continue;
        filteredIds.push(r.id_osi);
      }

      count = filteredIds.length;
      const pageIds = filteredIds.slice(offset, offset + limit);
      if (pageIds.length === 0) {
        return { osis: [], totalCount: count };
      }

      const { data: pageRows, error: pageError } = await supabase
        .from("v_osi_lista")
        .select(OSI_LIST_SELECT_COLUMNS)
        .in("id_osi", pageIds);

      if (pageError) {
        console.error("Error hydrating OSI page rows:", pageError);
        return { osis: [], totalCount: 0 };
      }

      const byId = new Map<number, OsiListQueryRow>(
        ((pageRows || []) as OsiListQueryRow[])
          .filter((r): r is OsiListQueryRow & { id_osi: number } => r.id_osi != null)
          .map((r) => [r.id_osi, r]),
      );
      data = pageIds.map((id) => byId.get(id)).filter((r): r is OsiListQueryRow => Boolean(r));
    }

    const accessFilter = await accessFilterPromise;
    if (accessFilter === "none") return { osis: [], totalCount: 0 };
    if (!data || data.length === 0) return { osis: [], totalCount: count || 0 };
    const serverCacheKey = `${accessFilter}:${target}`;

    // Fetch statuses, city names, visibility flags, sessions, notes, guides, and comments in parallel.
    const cityIds = (data || [])
      .map((osi: any) => osi.id_ciudad_direccion_ejecucion_efectiva)
      .filter((id: number | null) => id !== null);
    const uniqueCityIds = [...new Set(cityIds)] as number[];
    const pageOsiIds = (data || [])
      .map((osi: any) => osi.id_osi)
      .filter((id: number | null) => id !== null) as number[];

    const adminClientPromise = pageOsiIds.length > 0 ? createAdminClient(target) : null;

    const [
      statuses,
      cityResult,
      visibleOsiIds,
      sesionesProgramadasResult,
      osiSesionesResult,
      notasResult,
      stepsResult,
      comentariosResumen,
      certificadosPorOsi,
    ] = await Promise.all([
      getOSIStatuses(target),
      uniqueCityIds.length > 0
        ? supabase
            .from("cat_ciudades")
            .select("id, nombre_ciudad")
            .in("id", uniqueCityIds)
        : Promise.resolve({ data: null }),
      getVisibleOsiIdsForList(pageOsiIds),
      pageOsiIds.length > 0
        ? supabase
            .from("ejecucion_osi")
            .select("id, sesiones_programadas")
            .in("id", pageOsiIds)
        : Promise.resolve({ data: null }),
      adminClientPromise
        ? adminClientPromise.then(async (admin) => {
            const withExec = await admin
              .from("osi_sesion")
              .select("id_osi, nro_sesion, fecha, fecha_reagendada, reagenda_count, fecha_ejecutada")
              .in("id_osi", pageOsiIds)
              .order("nro_sesion", { ascending: true });
            if (!withExec.error) return withExec.data || [];
            if (!is_missing_column_error(withExec.error)) {
              console.error("Error fetching osi_sesion summary for list:", withExec.error);
              return [];
            }
            const base = await admin
              .from("osi_sesion")
              .select("id_osi, nro_sesion, fecha")
              .in("id_osi", pageOsiIds)
              .order("nro_sesion", { ascending: true });
            return base.data || [];
          })
        : Promise.resolve([]),
      adminClientPromise
        ? adminClientPromise.then(async (admin) => {
            const { data: notas } = await admin
              .from("capacitacion_osi_notas")
              .select("id, osi_id, nota, created_at, created_by")
              .in("osi_id", pageOsiIds)
              .order("created_at", { ascending: false });

            if (!notas || notas.length === 0) return { data: [] };

            const userIds = [
              ...new Set(notas.map((n: any) => n.created_by).filter(Boolean)),
            ] as string[];
            const userNameMap = new Map<string, string>();
            if (userIds.length > 0) {
              const { data: usuarios } = await admin
                .from("usuarios")
                .select("id_auth, nombre")
                .in("id_auth", userIds);
              for (const u of usuarios || []) {
                if (u.id_auth && u.nombre) userNameMap.set(u.id_auth, u.nombre);
              }
            }

            return {
              data: notas.map((n: any) => ({
                id: n.id as number,
                osiId: n.osi_id as number,
                nota: n.nota as string,
                createdAt: n.created_at as string,
                autorNombre: n.created_by ? userNameMap.get(n.created_by) ?? null : null,
              })),
            };
          })
        : Promise.resolve({ data: [] }),
      adminClientPromise
        ? adminClientPromise.then(async (admin) => {
            const { data: stepRows } = await admin
              .from("capacitacion_proceso_steps")
              .select("osi_id, nro_sesion, step_key, completed, notes, step_metadata, completed_at")
              .in("osi_id", pageOsiIds)
              .in("step_key", ["sobre_enviado_zoom", "en_proceso"]);
            return { data: stepRows || [] };
          })
        : Promise.resolve({ data: [] }),
      getOSIComentariosResumen(pageOsiIds),
      getOSICertificados(
        ((data || []) as Array<{ id_osi: number | null; nro_osi: string | null }>)
          .filter((osi): osi is { id_osi: number; nro_osi: string | null } => osi.id_osi != null)
          .map((osi) => ({ id_osi: osi.id_osi, nro_osi: osi.nro_osi ?? null })),
      ),
    ]);

    const statusMap = new Map(statuses.map((s) => [s.id, s]));
    const cityMap = new Map((cityResult.data || []).map((c: any) => [c.id, c.nombre_ciudad]));

    const sessionCountMap = new Map<number, number>();
    for (const row of (sesionesProgramadasResult as any)?.data || []) {
      const osiId = row.id as number;
      const sesiones = row.sesiones_programadas;
      sessionCountMap.set(osiId, Array.isArray(sesiones) ? sesiones.length : 0);
    }

    const sessionsByOsiId = new Map<number, SessionDateRowInput[]>();
    for (const s of osiSesionesResult as Array<SessionDateRowInput & { id_osi: number }>) {
      const list = sessionsByOsiId.get(s.id_osi) || [];
      list.push(s);
      sessionsByOsiId.set(s.id_osi, list);
    }

    // Map notas by osi_id
    const notasByOsi = new Map<number, OsiNota[]>();
    for (const n of ((notasResult as any)?.data || []) as OsiNota[]) {
      const existing = notasByOsi.get(n.osiId) || [];
      existing.push(n);
      notasByOsi.set(n.osiId, existing);
    }

    // Map tracking / guia info and en_proceso reschedule/execution metadata by osi_id
    const guiasByOsi = new Map<number, OsiGuiaEnvio[]>();
    const enProcesoStepsByOsi = new Map<number, EnProcesoStepDateInput[]>();
    for (const row of ((stepsResult as any)?.data || [])) {
      const osiId = row.osi_id as number;
      if (row.step_key === "sobre_enviado_zoom" && row.completed === true) {
        const meta = (row.step_metadata as Record<string, unknown>) || {};
        const guia = ((meta.guia as string) || (row.notes as string) || "").trim();
        if (!guia) continue;
        const list = guiasByOsi.get(osiId) || [];
        list.push({
          nro_sesion: row.nro_sesion as number,
          guia,
          fecha: (row.completed_at as string) || null,
        });
        guiasByOsi.set(osiId, list);
      } else if (row.step_key === "en_proceso") {
        const list = enProcesoStepsByOsi.get(osiId) || [];
        list.push({
          nro_sesion: row.nro_sesion as number,
          completed: Boolean(row.completed),
          step_metadata: (row.step_metadata as Record<string, unknown> | null) ?? null,
        });
        enProcesoStepsByOsi.set(osiId, list);
      }
    }

    const enrichedOSIs: OSIListItem[] = (data || []).map((osi: any) => {
      const status = osi.id_estatus ? statusMap.get(osi.id_estatus) : null;
      const osiGuias = osi.id_osi ? guiasByOsi.get(osi.id_osi) ?? [] : [];
      const nroGuiaZoom = osiGuias.length > 0 ? osiGuias.map((g) => g.guia).join(", ") : null;
      const osiSessions = osi.id_osi ? sessionsByOsiId.get(osi.id_osi) ?? [] : [];
      const osiSteps = osi.id_osi ? enProcesoStepsByOsi.get(osi.id_osi) ?? [] : [];
      const dateSummary: OsiSessionDatesSummary = summarizeOsiSessionDates({
        sessions: osiSessions,
        steps: osiSteps,
        fallbackInicio: osi.fecha_inicio_real,
        fallbackFin: osi.fecha_fin_real,
      });
      const programadasCount = osi.id_osi ? (sessionCountMap.get(osi.id_osi) ?? 0) : 0;
      const totalSesiones = osi.id_osi
        ? Math.max(programadasCount, osiSessions.length)
        : null;

      return {
        id_osi: osi.id_osi,
        nro_osi: osi.nro_osi,
        nombre_empresa: osi.nombre_empresa,
        servicio: osi.servicio,
        tipo_servicio: osi.tipo_servicio,
        ciudad_ejecucion: osi.id_ciudad_direccion_ejecucion_efectiva
          ? cityMap.get(osi.id_ciudad_direccion_ejecucion_efectiva) ?? null
          : null,
        ejecutivo_negocios: osi.ejecutivo_negocios,
        fecha_inicio_real: osi.fecha_inicio_real,
        fecha_fin_real: osi.fecha_fin_real,
        fecha_emision: osi.fecha_emision,
        ...dateSummary,
        participantes: osi.participantes_ejecucion ?? osi.participantes_max_solped ?? null,
        id_estatus: osi.id_estatus,
        status_name: status?.nombre_estado || "Desconocido",
        status_color: status?.color_hex || "#9CA3AF",
        oculto_para_cliente: osi.id_osi ? !visibleOsiIds.has(osi.id_osi) : true,
        sesiones_ejecucion: osi.sesiones_ejecucion ?? null,
        total_sesiones: totalSesiones,
        notas: osi.id_osi ? notasByOsi.get(osi.id_osi) ?? [] : [],
        nro_guia_zoom: nroGuiaZoom,
        guias_envio: osiGuias,
        comentarios_count: osi.id_osi ? comentariosResumen[osi.id_osi]?.total ?? 0 : 0,
        certificados_count: osi.id_osi ? certificadosPorOsi[osi.id_osi] ?? 0 : 0,
      };
    });

    const finalResult: OSIListResult = {
      osis: enrichedOSIs,
      totalCount: count || 0,
    };

    if (isDefaultQuery) {
      osiListServerCache.set(serverCacheKey, {
        result: finalResult,
        timestamp: Date.now(),
      });
    }

    return finalResult;
  } catch (err) {
    console.error("Unexpected error in getOSIList:", err);
    return {
      osis: [],
      totalCount: 0,
      error: err instanceof Error ? err.message : "Error inesperado al consultar OSIs",
    };
  }
}

// Inner cached implementation — keyed by the user's access filter so that
// different departments get different filter options. Revalidated every 5
// minutes via the "osi-filters" tag.
const getOSIListFilterOptionsCached = unstable_cache(
  async (accessFilter: OSIAccessFilter, target: DevDbTarget): Promise<OSIListFilterOptions> => {
    if (accessFilter === "none") {
      return { companies: [], ejecutivos: [], cityOptions: [], statuses: [], accessFilter };
    }

    const supabase = await createAdminClient(target);

    // Paginate v_osi_lista in batches so we don't hit PostgREST's 1000-row cap
    // and silently drop companies/ejecutivos/cities.
    const [viewRes, statuses] = await Promise.all([
      fetchAllPaginatedRows<{
        id_empresa: number | null;
        nombre_empresa: string | null;
        ejecutivo_negocios: string | null;
        id_ciudad_direccion_ejecucion_efectiva: number | null;
      }>((from, to) =>
        supabase
          .from("v_osi_lista")
          .select("id_empresa, nombre_empresa, ejecutivo_negocios, id_ciudad_direccion_ejecucion_efectiva")
          .not("nro_osi", "like", "PEN-%")
          .order("id_osi", { ascending: false })
          .range(from, to),
      ),
      getOSIStatuses(target),
    ]);

    const viewRows = viewRes.rows;

    // Dedupe companies by nombre_empresa so that every distinct office name
    // appears as a selectable option (e.g. multiple Coca-Cola offices that
    // share the same id_empresa but have different display names).
    const companyMap = new Map<string, { id_empresa: number; nombre_empresa: string }>();
    for (const r of viewRows) {
      const nombre = r.nombre_empresa?.trim();
      if (nombre && r.id_empresa != null && !companyMap.has(nombre)) {
        companyMap.set(nombre, { id_empresa: r.id_empresa, nombre_empresa: r.nombre_empresa! });
      }
    }
    const companies = [...companyMap.values()].sort((a, b) =>
      a.nombre_empresa.localeCompare(b.nombre_empresa),
    );

    // Dedupe ejecutivos from the single result set
    const ejecutivos = [...new Set(
      viewRows.map((r) => r.ejecutivo_negocios).filter((e): e is string => Boolean(e)),
    )].sort();

    // Dedupe city IDs from the single result set
    const uniqueCityIds = [...new Set(
      viewRows
        .map((r) => r.id_ciudad_direccion_ejecucion_efectiva)
        .filter((id): id is number => id != null),
    )];

    // Fetch city names for the city IDs (separate small query on cat_ciudades)
    let cityOptions: { id: number; nombre_ciudad: string }[] = [];
    if (uniqueCityIds.length > 0) {
      const { data: cityData } = await supabase
        .from("cat_ciudades")
        .select("id, nombre_ciudad")
        .in("id", uniqueCityIds)
        .order("nombre_ciudad");
      cityOptions = (cityData || []).map((c: any) => ({
        id: c.id,
        nombre_ciudad: c.nombre_ciudad,
      }));
    }

    return { companies, ejecutivos, cityOptions, statuses, accessFilter };
  },
  ["osi-filter-options"],
  { tags: ["osi-filters"], revalidate: 300 }
);

export async function getOSIListFilterOptions(): Promise<OSIListFilterOptions> {
  try {
    const accessFilter = await getUserOSIAccessFilter();
    const target = await peek_dev_db_target();
    return getOSIListFilterOptionsCached(accessFilter, target);
  } catch (err) {
    console.error("Error fetching OSI filter options:", err);
    return { companies: [], ejecutivos: [], cityOptions: [], statuses: [], accessFilter: "none" };
  }
}

const getOSIStatuses = unstable_cache(
  async (target: DevDbTarget): Promise<OSIStatusOption[]> => {
    try {
      const supabase = await createAdminClient(target);
      const { data, error } = await supabase
        .from("conf_estatus")
        .select("id, nombre_estado, color_hex, orden, es_estado_final")
        .eq("tabla_referencia", "ejecucion_osi")
        .order("orden");

      if (error) {
        console.error("Error fetching OSI statuses:", error);
        return [];
      }

      return (data || []).map((s: any) => ({
        id: s.id,
        nombre_estado: s.nombre_estado,
        color_hex: s.color_hex,
        orden: s.orden,
        es_estado_final: s.es_estado_final,
      }));
    } catch {
      return [];
    }
  },
  ["osi-statuses"],
  { tags: ["osi-statuses"], revalidate: 300 }
);

export async function getOSIPreviewBundle(
  osiId: number,
): Promise<BuildOsiPreviewInput | null> {
  if (!Number.isFinite(osiId) || osiId <= 0) return null;

  try {
    const supabase = await createClient();

    // Fire all independent queries concurrently in parallel
    const [
      accessFilter,
      viewRowResult,
      baseRowResult,
      recursosResult,
      sesionesResult,
      stepsResult,
      servicio_nombre_by_id,
      visibility_by_formato,
      userCtx,
    ] = await Promise.all([
      getUserOSIAccessFilter(),
      supabase
        .from("v_osi_formato_completo")
        .select("*")
        .eq("id_osi", osiId)
        .single(),
      supabase
        .from("ejecucion_osi")
        .select("id, pretenciones_adicionales_osi, observaciones_adicionales_osi")
        .eq("id", osiId)
        .maybeSingle(),
      supabase
        .from("osi_recursos_estimados")
        .select("id_sesion, public_cost_mask")
        .eq("id_osi", osiId)
        .limit(50),
      supabase
        .from("osi_sesion")
        .select("nro_sesion, fecha, hora_inicio, fecha_ejecutada, hora_ejecutada")
        .eq("id_osi", osiId)
        .order("nro_sesion", { ascending: true }),
      supabase
        .from("capacitacion_proceso_steps")
        .select("step_key, completed")
        .eq("osi_id", osiId),
      getCachedServicioNombreById(supabase),
      getCachedVisibilityByFormato(supabase),
      getPreviewUserContext(supabase),
    ]);

    if (accessFilter === "none") return null;

    const view_row = viewRowResult.data;
    if (viewRowResult.error || !view_row) {
      console.error("Error fetching OSI preview view:", viewRowResult.error);
      return null;
    }

    const osi_base_row = baseRowResult.data;
    const recursos_rows = recursosResult.data;
    if (recursosResult.error) {
      console.error("Error fetching OSI recursos mask:", recursosResult.error);
    }

    // Prefer global mask; else first session row with a non-empty mask object.
    const public_cost_mask = resolve_public_cost_mask(
      (recursos_rows ?? []) as Array<{
        id_sesion?: number | null;
        public_cost_mask?: unknown;
      }>,
      (view_row as Record<string, unknown>).desglose_recursos_sesiones,
    );

    const id_ecc = Number(
      (view_row as Record<string, unknown>).id_ecc_actual ??
        (view_row as Record<string, unknown>).id_ecc_origen ??
        0,
    );

    let ecc_children: Record<string, unknown>[] = [];
    if (id_ecc > 0) {
      const { data: children, error: children_error } = await supabase
        .from("ecc_encabezado")
        .select(
          "id_servicio, numero_areas, numero_trabajadores, numero_puntos_evaluar, pretenciones_cliente, observaciones_cliente",
        )
        .eq("id_ecc_consolidada", id_ecc);
      if (children_error) {
        console.error(
          "Error fetching ECC children for OSI preview (contrapropuesta):",
          children_error,
        );
      }
      ecc_children = (children ?? []) as Record<string, unknown>[];
    }

    const osi_sesiones_rows = sesionesResult.data;

    // Madre consolidada = contrapropuesta ST (CAP pone OSI en hijas, no en madre).
    const clase_ecc = String(
      (view_row as Record<string, unknown>).clase_ecc ?? "",
    ).toLowerCase();
    const tipo_servicio = String(
      (view_row as Record<string, unknown>).tipo_servicio ?? "",
    )
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    const is_cap =
      clase_ecc !== "consolidada" && tipo_servicio.includes("capacitacion");
    const visibility_formato = is_cap ? "capacitacion" : "servicios_tecnicos";
    const visibility_config =
      visibility_by_formato.get(visibility_formato) ?? null;
    const visibility_ctx = {
      role: null,
      app_roles: userCtx.appRoles,
      usuario_id: userCtx.usuario_id,
      departamento_id: userCtx.departamento_id,
      permission_slugs: userCtx.permission_slugs,
    };
    const can_reveal_costs = user_can_reveal_osi_costs(
      visibility_formato,
      visibility_config,
      visibility_ctx,
    );

    const can_reveal_st_monetary = is_cap
      ? can_reveal_costs
      : user_can_reveal_osi_costs(
          "servicios_tecnicos",
          visibility_by_formato.get("servicios_tecnicos") ?? null,
          visibility_ctx,
        );
    const st_default_hide =
      visibility_by_formato.get("servicios_tecnicos")?.default_hide_monetary ??
      true;

    const cap_proceso_steps = stepsResult.data;
    if (stepsResult.error) {
      console.warn(
        "capacitacion_proceso_steps no disponible para preview OSI:",
        stepsResult.error.message,
      );
    }

    const cap_cierre_certificados_step_completed = has_cap_cierre_certificados_step(
      (cap_proceso_steps ?? []) as Array<{
        step_key?: unknown;
        completed?: unknown;
      }>,
    );

    return {
      view_row: view_row as Record<string, unknown>,
      osi_base_row: (osi_base_row ?? null) as Record<string, unknown> | null,
      ecc_children,
      servicio_nombre_by_id,
      public_cost_mask,
      can_reveal_st_monetary,
      st_monetary_public_view: can_reveal_st_monetary ? st_default_hide : true,
      can_see_private_costs: is_cap ? can_reveal_costs : can_reveal_st_monetary,
      cap_cierre_certificados_step_completed,
      osi_sesiones: (osi_sesiones_rows ?? []) as Array<Record<string, unknown>>,
    };
  } catch (err) {
    console.error("Unexpected error in getOSIPreviewBundle:", err);
    return null;
  }
}

function as_mask_record(value: unknown): Record<string, boolean> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return null;
  const out: Record<string, boolean> = {};
  for (const [key, raw] of entries) {
    out[key] = Boolean(raw);
  }
  return out;
}

/**
 * Resolve OSI public cost mask for por_sesion or global recursos rows.
 * Prefer id_sesion IS NULL; else first non-empty mask from recursos or desglose.
 */
function resolve_public_cost_mask(
  recursos_rows: Array<{
    id_sesion?: number | null;
    public_cost_mask?: unknown;
  }>,
  desglose: unknown,
): Record<string, boolean> {
  const global_row = recursos_rows.find((r) => r.id_sesion == null);
  const from_global = as_mask_record(global_row?.public_cost_mask);
  if (from_global) return from_global;

  for (const row of recursos_rows) {
    const mask = as_mask_record(row.public_cost_mask);
    if (mask) return mask;
  }

  if (Array.isArray(desglose)) {
    for (const item of desglose) {
      if (!item || typeof item !== "object") continue;
      const mask = as_mask_record(
        (item as Record<string, unknown>).public_cost_mask,
      );
      if (mask) return mask;
    }
  }

  return {};
}

export type OSIAccessFilter = "all" | "capacitacion" | "servicios_tecnicos" | "other" | "none";

const getCachedUserOSIAccessFilter = cache(async (): Promise<OSIAccessFilter> => {
  try {
    // Use the shared cached role lookup instead of a separate auth.getClaims()
    // call. getUserRole already checks claims first (no DB call) and only
    // falls back to getUserRolesByApp (cached via getUsuarioRecord) when
    // claims are absent.
    const globalRole = (await getUserRole())?.toLowerCase();

    if (globalRole === "superadmin") return "all";

    // Use the shared cached departamento lookup instead of re-fetching
    // auth.getUser + usuarios + departamentos (3 redundant calls).
    const deptName = await getUsuarioDepartamento();
    if (!deptName) return "none";

    const deptUpper = deptName.toUpperCase();

    if (deptUpper.includes("CAPACITACION")) return "capacitacion";
    if (deptUpper.includes("SERVICIOS TECNICOS") || deptUpper.includes("SERVICIO TECNICO")) return "servicios_tecnicos";
    if (deptUpper.includes("TED")) return "all";

    return "other";
  } catch (err) {
    console.error("Error getting OSI access filter:", err);
    return "none";
  }
});

export async function getUserOSIAccessFilter(): Promise<OSIAccessFilter> {
  return getCachedUserOSIAccessFilter();
}

export async function canAccessConsultaOSI(): Promise<boolean> {
  const filter = await getUserOSIAccessFilter();
  return filter !== "none";
}

export async function canChangeOSIStatus(_osiId?: number): Promise<boolean> {
  // Los cambios de estatus de OSIs y sesiones ya no se permiten desde Consulta de OSIs.
  // Toda la gestión de estatus (ejecutado, en proceso, reagendado, etc.) debe realizarse
  // exclusivamente desde el módulo de Capacitación (Seguimiento de Servicios / Confirmación en Vivo).
  return false;
}

// ─── Cliente visibility ("Ocultar para cliente") ───

// Returns the set of osi_ids (from the given list) that are explicitly marked
// VISIBLE for the cliente portal. With inverted logic, OSIs are hidden by
// default (no row = hidden); staff must explicitly toggle them to visible.
// Used by getOSIList to flag rows that are NOT visible as "oculto_para_cliente".
async function getVisibleOsiIdsForList(osiIds: number[]): Promise<Set<number>> {
  if (!osiIds.length) return new Set();
  try {
    const supabase = await createAdminClient();
    const { data, error } = await supabase
      .from("osi_visibilidad_cliente")
      .select("osi_id")
      .in("osi_id", osiIds)
      .eq("oculto", false);
    if (error) {
      console.error("Error fetching visible osi ids:", error);
      return new Set();
    }
    return new Set((data || []).map((r: any) => r.osi_id as number));
  } catch (err) {
    console.error("Unexpected error in getVisibleOsiIdsForList:", err);
    return new Set();
  }
}

const OSI_PORTAL_RELEASE_DOCS_PERM = "scapacitacion:portal:release-docs";

// True when the current user may toggle "Mostrar / Ocultar para cliente":
//   1. Coordinador and lider of negocios
//   2. Coordinador of capacitacion
//   3. Any user from TED department
const getCachedCanHideOSIFromClient = cache(async (): Promise<boolean> => {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    // 1. Any user from TED department
    const deptName = (await getUsuarioDepartamento())?.trim().toLowerCase() || "";
    if (deptName === "ted" || deptName.includes("ted")) return true;

    // Check specific release-docs permission
    const perms = await getUserPermissionsByApp();
    if (has_permission_slug(perms, OSI_PORTAL_RELEASE_DOCS_PERM)) return true;

    // Resolve app roles from authprisma
    const appRoles = await getUserRolesByApp();

    // 2. Coordinador of capacitacion
    const capRole = (appRoles?.scapacitacion || appRoles?.capacitacion)?.toLowerCase();
    if (capRole === "coordinador") return true;

    // 3. Coordinador and lider of negocios (authprisma app slug: sgestion or negocios)
    const negociosRole = (appRoles?.sgestion || appRoles?.negocios)?.toLowerCase();
    if (negociosRole === "coordinador" || negociosRole === "lider") return true;

    // Lookup usuario record for cargo, gerencias, and departamentos fallbacks
    const { data: usuario } = await supabase
      .from("usuarios")
      .select("id, cargo, departamento")
      .eq("id_auth", user.id)
      .single();

    if (!usuario) return false;

    const cargo = (usuario.cargo || "").toLowerCase();

    // TED check via cargo
    if (cargo.includes("ted")) return true;

    // Capacitación coordinador check via cargo
    if (cargo.includes("coordinador") && (cargo.includes("capacitacion") || cargo.includes("capacitación"))) {
      return true;
    }

    // Negocios coordinador / lider check via cargo
    if (
      (cargo.includes("lider") || cargo.includes("líder") || cargo.includes("coordinador")) &&
      (cargo.includes("negocio") || deptName.includes("negocio"))
    ) {
      return true;
    }

    // Check gerencias table for lider of negocios
    const { data: ledGerencia } = await supabase
      .from("gerencias")
      .select("id")
      .ilike("nombre", "%negocio%")
      .eq("lider", usuario.id)
      .maybeSingle();

    if (ledGerencia) return true;

    // Check departamentos table for coordinador of negocios or capacitacion
    const { data: coordinatedDept } = await supabase
      .from("departamentos")
      .select("nombre")
      .eq("coordinador", usuario.id);

    if (coordinatedDept && coordinatedDept.length > 0) {
      for (const d of coordinatedDept) {
        const dName = (d.nombre || "").toLowerCase();
        if (dName.includes("capacita") || dName.includes("negocio")) return true;
      }
    }

    return false;
  } catch (err) {
    console.error("Error checking canHideOSIFromClient:", err);
    return false;
  }
});

export async function canHideOSIFromClient(): Promise<boolean> {
  return getCachedCanHideOSIFromClient();
}

export async function setOSIHiddenForClient(
  osiId: number,
  hidden: boolean,
): Promise<{ success: boolean; error?: string }> {
  if (!Number.isFinite(osiId) || osiId <= 0) {
    return { success: false, error: "OSI inválido" };
  }
  try {
    const canHide = await canHideOSIFromClient();
    if (!canHide) {
      return {
        success: false,
        error: "No tiene permisos para ocultar OSIs para el cliente",
      };
    }

    const supabase = await createClient();

    // Resolve current usuarios.id for the audit column.
    const { data: { user } } = await supabase.auth.getUser();
    let updatedBy: number | null = null;
    if (user) {
      const { data: usuario } = await supabase
        .from("usuarios")
        .select("id")
        .eq("id_auth", user.id)
        .maybeSingle();
      updatedBy = usuario?.id ?? null;
    }

    // Use the admin (service-role) client for the upsert so RLS on the
    // control table doesn't block the write. The permission check above
    // already gated who can call this; the admin client just ensures the
    // write actually lands.
    const admin = await createAdminClient();
    const { error } = await admin
      .from("osi_visibilidad_cliente")
      .upsert(
        {
          osi_id: osiId,
          oculto: hidden,
          updated_by: updatedBy,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "osi_id" },
      );

    if (error) {
      console.error("Error upserting osi_visibilidad_cliente:", error);
      return { success: false, error: "Error al actualizar la visibilidad" };
    }

    await clearOsiListServerCache();
    return { success: true };
  } catch (err) {
    console.error("Unexpected error in setOSIHiddenForClient:", err);
    return { success: false, error: "Error inesperado" };
  }
}

export async function updateOSIStatus(
  osiId: number,
  newStatusId: number,
): Promise<{ success: boolean; error?: string }> {
  try {
    const canChange = await canChangeOSIStatus(osiId);
    if (!canChange) {
      return { success: false, error: "El estatus de las OSIs debe gestionarse exclusivamente desde el módulo de Capacitación." };
    }

    const supabase = await createClient();

    // Ejecutada (12) requiere correlativo fiscal emitido (sin prefijo PEN-).
    if (newStatusId === OSI_STATUS_EJECUTADO_ID) {
      const { data: osi_row, error: osi_read_error } = await supabase
        .from("ejecucion_osi")
        .select("nro_osi_secuencial")
        .eq("id", osiId)
        .maybeSingle();

      if (osi_read_error) {
        console.error("Error reading OSI correlativo before status update:", osi_read_error);
        return { success: false, error: "Error al validar el correlativo de la OSI" };
      }

      const nro = String(osi_row?.nro_osi_secuencial ?? "").trim();
      if (/^PEN-\d+$/i.test(nro)) {
        return {
          success: false,
          error:
            "No se puede marcar como Ejecutada: la OSI aún tiene correlativo pendiente (PEN-). Debe emitirse primero desde Negocios/Ingeniería.",
        };
      }
    }

    const { error: updateError } = await supabase
      .from("ejecucion_osi")
      .update({ id_estatus: newStatusId })
      .eq("id", osiId);

    if (updateError) {
      console.error("Error updating OSI status:", updateError);
      return { success: false, error: "Error al actualizar el estado" };
    }

    // Notification is sent by DB trigger notify_shell_osi_status_changed
    // on ejecucion_osi.id_estatus update (see SGestion migration).

    return { success: true };
  } catch (err) {
    console.error("Unexpected error in updateOSIStatus:", err);
    return { success: false, error: "Error inesperado" };
  }
}

const OSI_SESION_SELECT_WITH_EXEC =
  "id, id_osi, nro_sesion, fecha, hora_inicio, hora_fin, fecha_ejecutada, hora_ejecutada, ejecutada_en_fecha_planificada, fecha_reagendada, hora_reagendada, reagenda_count";
const OSI_SESION_SELECT_BASE =
  "id, id_osi, nro_sesion, fecha, hora_inicio, hora_fin";

function is_missing_column_error(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const msg = String(error.message ?? "").toLowerCase();
  return (
    msg.includes("fecha_ejecutada") ||
    msg.includes("hora_ejecutada") ||
    msg.includes("ejecutada_en_fecha_planificada") ||
    (msg.includes("column") && msg.includes("does not exist")) ||
    error.code === "42703" ||
    error.code === "PGRST204"
  );
}

/**
 * If osi_sesion has no rows but ejecucion_osi.sesiones_programadas does,
 * materialize rows so consulta-osi can show/update session status.
 */
async function ensure_osi_sesiones_from_programadas(
  osiId: number,
): Promise<void> {
  try {
    const supabase = await createClient();
    const { data: osiRow } = await supabase
      .from("ejecucion_osi")
      .select("sesiones_programadas")
      .eq("id", osiId)
      .maybeSingle();

    const programmed = Array.isArray(osiRow?.sesiones_programadas)
      ? (osiRow.sesiones_programadas as Array<Record<string, unknown>>)
      : [];
    if (programmed.length === 0) return;

    const rows = programmed
      .map((item, index) => {
        const fecha =
          typeof item.fecha === "string" ? item.fecha.trim() : "";
        if (!fecha) return null;
        return {
          id_osi: osiId,
          nro_sesion: index + 1,
          fecha,
          hora_inicio:
            typeof item.hora_inicio === "string" ? item.hora_inicio : null,
          hora_fin: typeof item.hora_fin === "string" ? item.hora_fin : null,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (rows.length === 0) return;

    // Admin bypasses RLS insert mutators (finance/sales) so capacitacion
    // operators can still expand and mark execution for legacy OSIs.
    const admin = await createAdminClient();
    const { error } = await admin.from("osi_sesion").upsert(rows, {
      onConflict: "id_osi,nro_sesion",
      ignoreDuplicates: true,
    });
    if (error) {
      console.error("Error ensuring osi_sesion from programadas:", error);
    }
  } catch (err) {
    console.error("Unexpected error ensuring osi_sesion:", err);
  }
}

async function fetch_osi_sesion_rows(osiId: number) {
  const supabase = await createClient();
  const withExec = await supabase
    .from("osi_sesion")
    .select(OSI_SESION_SELECT_WITH_EXEC)
    .eq("id_osi", osiId)
    .order("nro_sesion", { ascending: true });

  if (!withExec.error) {
    return { sessions: withExec.data ?? [], hasExecCols: true as const };
  }

  if (!is_missing_column_error(withExec.error)) {
    console.error("Error fetching OSI sessions:", withExec.error);
    return { sessions: [], hasExecCols: false as const };
  }

  // Migration not applied yet — fall back to pre–Fase 2 columns.
  const base = await supabase
    .from("osi_sesion")
    .select(OSI_SESION_SELECT_BASE)
    .eq("id_osi", osiId)
    .order("nro_sesion", { ascending: true });

  if (base.error) {
    console.error("Error fetching OSI sessions (base):", base.error);
    return { sessions: [], hasExecCols: false as const };
  }
  return { sessions: base.data ?? [], hasExecCols: false as const };
}

export async function getOSISessions(osiId: number): Promise<OSISession[]> {
  if (!Number.isFinite(osiId) || osiId <= 0) return [];

  try {
    let { sessions, hasExecCols } = await fetch_osi_sesion_rows(osiId);

    if (sessions.length === 0) {
      await ensure_osi_sesiones_from_programadas(osiId);
      ({ sessions, hasExecCols } = await fetch_osi_sesion_rows(osiId));
    }

    if (sessions.length === 0) return [];

    const sessionIds = sessions.map((s) => s.id as number);
    const supabase = await createClient();

    const { data: statusHistory, error: historyError } = await supabase
      .from("historial_cambios_estado")
      .select("id_registro, id_estatus_nuevo, fecha_cambio")
      .eq("tabla_afectada", "osi_sesion")
      .in("id_registro", sessionIds)
      .order("fecha_cambio", { ascending: false });

    if (historyError) {
      console.error("Error fetching session status history:", historyError);
    }

    const latestStatusBySession = new Map<number, number | null>();
    for (const row of statusHistory || []) {
      const sid = row.id_registro as number;
      if (!latestStatusBySession.has(sid)) {
        latestStatusBySession.set(sid, row.id_estatus_nuevo as number | null);
      }
    }

    const { data: salonRows } = await supabase.rpc("fn_osi_salones", { p_osi_ids: [osiId] });
    const salonBySesion = new Map<number, string>();
    for (const r of (salonRows ?? []) as Array<{ nro_sesion: number; salon: string | null }>) {
      if (r.salon) salonBySesion.set(Number(r.nro_sesion), r.salon);
    }

    return sessions.map((s) => {
      const statusId = latestStatusBySession.get(s.id as number) ?? null;
      const exec = hasExecCols ? (s as Record<string, unknown>) : null;
      return {
        id: s.id as number,
        id_osi: s.id_osi as number,
        nro_sesion: s.nro_sesion as number,
        fecha: s.fecha as string,
        hora_inicio: (s.hora_inicio as string | null) ?? null,
        hora_fin: (s.hora_fin as string | null) ?? null,
        fecha_ejecutada: exec
          ? ((exec.fecha_ejecutada as string | null) ?? null)
          : null,
        hora_ejecutada: exec
          ? ((exec.hora_ejecutada as string | null) ?? null)
          : null,
        ejecutada_en_fecha_planificada: exec
          ? ((exec.ejecutada_en_fecha_planificada as boolean | null) ?? null)
          : null,
        fecha_reagendada: exec
          ? ((exec.fecha_reagendada as string | null) ?? null)
          : null,
        hora_reagendada: exec
          ? ((exec.hora_reagendada as string | null) ?? null)
          : null,
        reagenda_count: exec
          ? ((exec.reagenda_count as number | null) ?? null)
          : null,
        id_estatus: statusId,
        salon: salonBySesion.get(s.nro_sesion as number) ?? null,
      } as OSISession;
    });
  } catch (err) {
    console.error("Unexpected error in getOSISessions:", err);
    return [];
  }
}

export async function updateSessionStatus(
  sessionId: number,
  newStatusId: number,
  execution?: SessionExecutionPayload | null,
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();

    const { data: session, error: sessionError } = await supabase
      .from("osi_sesion")
      .select("id_osi, fecha, hora_inicio, fecha_reagendada, hora_reagendada")
      .eq("id", sessionId)
      .single();

    if (sessionError || !session) {
      return { success: false, error: "Sesión no encontrada" };
    }

    const canChange = await canChangeOSIStatus(session.id_osi);
    if (!canChange) {
      return { success: false, error: "El estatus de las sesiones debe gestionarse exclusivamente desde el módulo de Capacitación." };
    }

    const EJECUTADO_ID = 12;
    if (newStatusId === EJECUTADO_ID && !execution) {
      return {
        success: false,
        error: "Debe confirmar la fecha de ejecución de la sesión",
      };
    }

    if (newStatusId === EJECUTADO_ID && execution) {
      const reagendada = (session.fecha_reagendada as string | null) ?? null;
      const plan = (session.fecha as string | null) ?? null;
      const pisa_reagenda = Boolean(
        reagendada && plan && reagendada !== plan && execution.fecha_ejecutada === plan,
      );
      const fecha_ejecutada = pisa_reagenda ? reagendada : execution.fecha_ejecutada;
      const hora_ejecutada = pisa_reagenda
        ? ((session.hora_reagendada as string | null) ?? execution.hora_ejecutada)
        : execution.hora_ejecutada;
      const { error: sesionUpdateError } = await supabase
        .from("osi_sesion")
        .update({
          fecha_ejecutada,
          hora_ejecutada,
          ejecutada_en_fecha_planificada: pisa_reagenda
            ? false
            : execution.ejecutada_en_fecha_planificada,
        })
        .eq("id", sessionId);

      if (sesionUpdateError) {
        console.error(
          "Error updating session execution dates:",
          sesionUpdateError,
        );
        if (is_missing_column_error(sesionUpdateError)) {
          return {
            success: false,
            error:
              "Falta aplicar la migración de fechas de ejecución (osi_sesion.fecha_ejecutada). Ejecuta supabase db push.",
          };
        }
        return {
          success: false,
          error: "Error al guardar la fecha de ejecución",
        };
      }
    } else {
      // Leaving EJECUTADO: clear execution dates when columns exist.
      const { error: clearError } = await supabase
        .from("osi_sesion")
        .update({
          fecha_ejecutada: null,
          hora_ejecutada: null,
          ejecutada_en_fecha_planificada: null,
        })
        .eq("id", sessionId);
      if (clearError && !is_missing_column_error(clearError)) {
        console.error("Error clearing session execution dates:", clearError);
      }
    }

    const { data: prevStatusRow } = await supabase
      .from("historial_cambios_estado")
      .select("id_estatus_nuevo")
      .eq("tabla_afectada", "osi_sesion")
      .eq("id_registro", sessionId)
      .order("fecha_cambio", { ascending: false })
      .limit(1)
      .maybeSingle();

    const prevStatusId = prevStatusRow?.id_estatus_nuevo ?? null;

    const { data: { user } } = await supabase.auth.getUser();
    let userId: number | null = null;
    if (user) {
      const { data: usuario } = await supabase
        .from("usuarios")
        .select("id")
        .eq("id_auth", user.id)
        .maybeSingle();
      userId = usuario?.id ?? null;
    }

    // El 46 (Re-agendado) no guarda aquí el conteo ni la fila de reagenda.
    // Lo completa trg_historial_reagenda_desde_estatus, el mismo registro que usa el calendario.
    const { error: insertError } = await supabase
      .from("historial_cambios_estado")
      .insert({
        tabla_afectada: "osi_sesion",
        id_registro: sessionId,
        id_estatus_anterior: prevStatusId,
        id_estatus_nuevo: newStatusId,
        fecha_cambio: new Date().toISOString(),
        id_usuario_cambio: userId,
      });

    if (insertError) {
      console.error("Error inserting session status change:", insertError);
      return { success: false, error: "Error al registrar el cambio de estado" };
    }

    // Fire-and-forget notification (errors logged, don't block the status change)
    try {
      console.log("[updateSessionStatus] Gathering data for notification, sessionId=" + sessionId + ", osiId=" + session.id_osi);

      const [osiData, newStatusData, prevStatusData] = await Promise.all([
        supabase
          .from("v_osi_lista")
          .select("nro_osi")
          .eq("id_osi", session.id_osi)
          .maybeSingle(),
        supabase
          .from("conf_estatus")
          .select("nombre_estado")
          .eq("id", newStatusId)
          .maybeSingle(),
        prevStatusId
          ? supabase
              .from("conf_estatus")
              .select("nombre_estado")
              .eq("id", prevStatusId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

      const sessionData = await supabase
        .from("osi_sesion")
        .select("nro_sesion")
        .eq("id", sessionId)
        .maybeSingle();

      console.log("[updateSessionStatus] Notification data:", {
        nroOsi: osiData.data?.nro_osi,
        nroSesion: sessionData.data?.nro_sesion,
        newStatusName: newStatusData.data?.nombre_estado,
        prevStatusName: prevStatusData?.data?.nombre_estado ?? null,
        osiError: osiData.error,
        newStatusError: newStatusData.error,
        sessionError: sessionData.error,
      });

      await notifySessionStatusChange({
        osiId: session.id_osi,
        nroOsi: osiData.data?.nro_osi ?? `ID ${session.id_osi}`,
        sessionNumber: sessionData.data?.nro_sesion ?? 0,
        newStatusName: newStatusData.data?.nombre_estado ?? "Desconocido",
        prevStatusName: prevStatusData?.data?.nombre_estado ?? null,
      });

      console.log("[updateSessionStatus] notifySessionStatusChange completed");
    } catch (notifErr) {
      console.error("Error sending session status notification:", notifErr);
    }

    return { success: true };
  } catch (err) {
    console.error("Unexpected error in updateSessionStatus:", err);
    return { success: false, error: "Error inesperado" };
  }
}

export async function checkAllSessionsFinal(
  totalSessions: number,
  statusIds: number[],
): Promise<OSISessionsFinalCheck> {
  try {
    if (totalSessions === 0) {
      return { allFinal: false, totalSessions: 0, finalCount: 0 };
    }

    if (statusIds.length < totalSessions) {
      const supabase = await createClient();
      const finalCount = statusIds.length > 0
        ? (await supabase
            .from("conf_estatus")
            .select("id")
            .in("id", statusIds)
            .eq("es_estado_final", true)
          ).data?.length ?? 0
        : 0;
      return { allFinal: false, totalSessions, finalCount };
    }

    const supabase = await createClient();
    const { data: finalStatuses } = await supabase
      .from("conf_estatus")
      .select("id")
      .in("id", statusIds)
      .eq("es_estado_final", true);

    const finalCount = finalStatuses?.length ?? 0;
    return {
      allFinal: finalCount === totalSessions,
      totalSessions,
      finalCount,
    };
  } catch (err) {
    console.error("Unexpected error in checkAllSessionsFinal:", err);
    return { allFinal: false, totalSessions: 0, finalCount: 0 };
  }
}

export async function addOsiNota(
  osiId: number,
  nota: string,
): Promise<{ success: boolean; data?: OsiNota; error?: string }> {
  if (!Number.isFinite(osiId) || osiId <= 0) {
    return { success: false, error: "OSI id inválido" };
  }

  const trimmed = (nota ?? "").trim();
  if (!trimmed) {
    return { success: false, error: "La nota no puede estar vacía" };
  }

  if (trimmed.length > 2000) {
    return { success: false, error: "La nota no puede exceder 2000 caracteres" };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const userId = user?.id ?? null;

    const admin = await createAdminClient();

    const { data: inserted, error: insertError } = await admin
      .from("capacitacion_osi_notas")
      .insert({
        osi_id: osiId,
        nota: trimmed,
        created_by: userId,
      })
      .select("id, osi_id, nota, created_at, created_by")
      .single();

    if (insertError) {
      console.error("[actions/osi] Error inserting nota:", insertError);
      return { success: false, error: insertError.message };
    }

    let autorNombre: string | null = null;
    if (userId) {
      const { data: usuario } = await admin
        .from("usuarios")
        .select("nombre")
        .eq("id_auth", userId)
        .single();
      autorNombre = usuario?.nombre ?? null;
    }

    await clearOsiListServerCache();

    return {
      success: true,
      data: {
        id: inserted.id as number,
        osiId: inserted.osi_id as number,
        nota: inserted.nota as string,
        createdAt: inserted.created_at as string,
        autorNombre,
      },
    };
  } catch (err) {
    console.error("[actions/osi] Unexpected error adding nota:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Error desconocido",
    };
  }
}

export async function deleteOsiNota(
  notaId: number,
): Promise<{ success: boolean; error?: string }> {
  if (!Number.isFinite(notaId) || notaId <= 0) {
    return { success: false, error: "Nota id inválido" };
  }

  try {
    const admin = await createAdminClient();
    const { error: deleteError } = await admin
      .from("capacitacion_osi_notas")
      .delete()
      .eq("id", notaId);

    if (deleteError) {
      console.error("[actions/osi] Error deleting nota:", deleteError);
      return { success: false, error: deleteError.message };
    }

    await clearOsiListServerCache();
    return { success: true };
  } catch (err) {
    console.error("[actions/osi] Unexpected error deleting nota:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Error desconocido",
    };
  }
}
