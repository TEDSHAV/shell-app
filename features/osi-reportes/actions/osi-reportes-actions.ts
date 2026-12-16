"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserOSIAccessFilter } from "@/actions/osi";
import { hoy_caracas } from "@/features/osi-calendario/lib/mes-grid";
import {
  agregarReporteOsis,
  construirPendientesControl,
} from "../lib/osi-reportes-aggregator";
import type {
  CapacitacionAjusteRaw,
  OsiMetricasPayload,
  OsiRawRow,
  OsiReportFiltersInput,
  OsiSesionRaw,
  PendientesControlPayload,
  PeriodicidadReporte,
} from "../types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const V_OSI_COLUMNS = [
  "id_osi",
  "nro_osi",
  "id_estatus",
  "tipo_servicio",
  "id_servicio",
  "servicio",
  "fecha_emision",
  "fecha_inicio_real",
  "fecha_fin_real",
  "horas_academicas_ejecucion",
  "horas_academicas_solped",
  "id_ecc_actual",
  "id_ecc_origen",
  "costo_honorarios_instructor",
  "id_sede",
  "sede",
  "id_estado_direccion_ejecucion_efectiva",
  "cliente_rif",
  "direccion_ejecucion_real",
  "direccion_ejecucion",
  "nombre_empresa",
  "ejecutivo_negocios",
  "cantidad_dias_campo",
  "cantidad_dias_informe",
  "impacto_ecc_pendiente",
  "impacto_ecc_delta",
  "fecha_firma_calidad",
  "fecha_firma_administracion",
  "fecha_firma_direccion",
].join(", ");

function defaultRango(hoyIso: string): { desde: string; hasta: string } {
  const [y, m] = hoyIso.split("-").map(Number);
  const startMonth = Math.max(1, m - 2);
  const desde = `${y}-${String(startMonth).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const hasta = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { desde, hasta };
}

function restarDiasIso(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - dias);
  return dt.toISOString().slice(0, 10);
}

function sumarDiasIso(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

type RawVosi = {
  id_osi: number;
  nro_osi: string | null;
  id_estatus: number | null;
  tipo_servicio: string | null;
  id_servicio: number | null;
  servicio: string | null;
  fecha_emision: string | null;
  fecha_inicio_real: string | null;
  fecha_fin_real: string | null;
  horas_academicas_ejecucion: number | null;
  horas_academicas_solped: number | null;
  id_ecc_actual: number | null;
  id_ecc_origen: number | null;
  costo_honorarios_instructor: number | null;
  id_sede: number | null;
  sede: string | null;
  id_estado_direccion_ejecucion_efectiva: number | null;
  cliente_rif: string | null;
  direccion_ejecucion_real: string | null;
  direccion_ejecucion: string | null;
  nombre_empresa: string | null;
  ejecutivo_negocios: string | null;
  cantidad_dias_campo: number | null;
  cantidad_dias_informe: number | null;
  impacto_ecc_pendiente: boolean | null;
  impacto_ecc_delta: number | null;
  fecha_firma_calidad: string | null;
  fecha_firma_administracion: string | null;
  fecha_firma_direccion: string | null;
};

async function fetchDatasetEnRango(desde: string, hasta: string): Promise<
  Result<{
    allOsis: OsiRawRow[];
    sesiones: OsiSesionRaw[];
    ajustes: CapacitacionAjusteRaw[];
  }>
> {
  // Onda 1: acceso + cliente en paralelo
  const [access, supabase] = await Promise.all([
    getUserOSIAccessFilter(),
    createClient(),
  ]);
  if (access === "none") return { ok: false, error: "Sin acceso a OSIs" };

  // Ventana ampliada de consulta (60 días antes / 15 días después) para capturar
  // OSIs emitidas antes del rango pero ejecutadas dentro del rango (o viceversa).
  const fetchDesde = restarDiasIso(desde, 60);
  const fetchHasta = sumarDiasIso(hasta, 15);

  const [osisRes, ajustesRes, cursosAbiertosRes] = await Promise.all([
    supabase
      .from("v_osi_formato_completo")
      .select(V_OSI_COLUMNS)
      .or(
        `and(fecha_emision.gte.${fetchDesde},fecha_emision.lte.${fetchHasta}),and(fecha_inicio_real.gte.${fetchDesde},fecha_inicio_real.lte.${fetchHasta})`,
      )
      .range(0, 4999),
    supabase
      .from("capacitacion_indicadores_ajustes")
      .select("osi_id, osi_referencia_id, emitido_en_otra_osi, fecha_ejecucion")
      .range(0, 4999),
    supabase
      .from("curso_abierto")
      .select("id, id_osi")
      .not("id_osi", "is", null)
      .range(0, 1999),
  ]);

  if (osisRes.error) {
    console.error("Error leyendo v_osi_formato_completo:", osisRes.error);
    return { ok: false, error: "No se pudieron cargar las OSIs del período" };
  }

  const rawOsis = (osisRes.data ?? []) as unknown as RawVosi[];
  const osiIds = rawOsis.map((o) => o.id_osi);
  const eccIds = [
    ...new Set(
      rawOsis
        .map((o) => o.id_ecc_actual ?? o.id_ecc_origen)
        .filter((id): id is number => typeof id === "number" && id > 0),
    ),
  ];

  // Onda 2: sesiones y ECC/modalidades en paralelo (en lotes si supera 500 IDs)
  const [sesionesChunks, eccChunks] = await Promise.all([
    Promise.all(
      chunkArray(osiIds, 400).map((ids) =>
        supabase
          .from("osi_sesion")
          .select("id, id_osi, nro_sesion, fecha, fecha_ejecutada, no_se_dio")
          .in("id_osi", ids)
          .range(0, 4999),
      ),
    ),
    Promise.all(
      chunkArray(eccIds, 400).map((ids) =>
        supabase
          .from("ecc_encabezado")
          .select("id, horas_totales, modalidades(nombre)")
          .in("id", ids)
          .range(0, 4999),
      ),
    ),
  ]);

  const sesiones: OsiSesionRaw[] = [];
  for (const res of sesionesChunks) {
    if (res.error) {
      console.error("Error leyendo osi_sesion:", res.error);
      continue;
    }
    sesiones.push(...((res.data ?? []) as unknown as OsiSesionRaw[]));
  }

  const eccMap = new Map<number, { horas: number | null; modalidad: string | null }>();
  for (const res of eccChunks) {
    if (res.error) {
      console.error("Error leyendo ecc_encabezado:", res.error);
      continue;
    }
    for (const row of (res.data ?? []) as unknown as Array<{
      id: number;
      horas_totales: number | null;
      modalidades: { nombre?: string } | Array<{ nombre?: string }> | null;
    }>) {
      const mod = Array.isArray(row.modalidades)
        ? row.modalidades[0]?.nombre ?? null
        : row.modalidades?.nombre ?? null;
      eccMap.set(row.id, { horas: row.horas_totales ?? null, modalidad: mod });
    }
  }

  const cursoAbiertoByOsi = new Map<number, number>();
  if (!cursosAbiertosRes.error) {
    for (const ca of (cursosAbiertosRes.data ?? []) as unknown as Array<{
      id: number;
      id_osi: number | null;
    }>) {
      if (ca.id_osi) cursoAbiertoByOsi.set(ca.id_osi, ca.id);
    }
  }

  const allOsis: OsiRawRow[] = rawOsis.map((o) => {
    const eccId = o.id_ecc_actual ?? o.id_ecc_origen;
    const eccInfo = eccId ? eccMap.get(eccId) : undefined;
    return {
      id_osi: o.id_osi,
      nro_osi: o.nro_osi ?? String(o.id_osi),
      id_estatus: o.id_estatus,
      tipo_servicio: o.tipo_servicio,
      id_servicio: o.id_servicio,
      servicio: o.servicio,
      fecha_emision: o.fecha_emision,
      fecha_inicio_real: o.fecha_inicio_real,
      fecha_fin_real: o.fecha_fin_real,
      horas_academicas_ejecucion: o.horas_academicas_ejecucion,
      horas_academicas_solped: o.horas_academicas_solped,
      horas_ecc: eccInfo?.horas ?? null,
      modalidad: eccInfo?.modalidad ?? null,
      costo_honorarios_instructor: o.costo_honorarios_instructor,
      id_sede: o.id_sede,
      sede: o.sede,
      id_estado: o.id_estado_direccion_ejecucion_efectiva,
      cliente_rif: o.cliente_rif,
      direccion_ejecucion: o.direccion_ejecucion_real ?? o.direccion_ejecucion,
      nombre_empresa: o.nombre_empresa,
      ejecutivo_negocios: o.ejecutivo_negocios,
      cantidad_dias_campo: o.cantidad_dias_campo,
      cantidad_dias_informe: o.cantidad_dias_informe,
      impacto_ecc_pendiente: o.impacto_ecc_pendiente,
      impacto_ecc_delta: o.impacto_ecc_delta,
      fecha_firma_calidad: o.fecha_firma_calidad,
      fecha_firma_administracion: o.fecha_firma_administracion,
      fecha_firma_direccion: o.fecha_firma_direccion,
      id_curso_abierto: cursoAbiertoByOsi.get(o.id_osi) ?? null,
    };
  });

  const ajustes = ajustesRes.error
    ? []
    : ((ajustesRes.data ?? []) as unknown as CapacitacionAjusteRaw[]);

  return { ok: true, data: { allOsis, sesiones, ajustes } };
}

export async function getOsiMetricasReport(
  input?: OsiReportFiltersInput,
): Promise<Result<OsiMetricasPayload>> {
  const hoyIso = hoy_caracas();
  const def = defaultRango(hoyIso);
  const desde = input?.desde && /^\d{4}-\d{2}-\d{2}$/.test(input.desde) ? input.desde : def.desde;
  const hasta = input?.hasta && /^\d{4}-\d{2}-\d{2}$/.test(input.hasta) ? input.hasta : def.hasta;
  const periodicidad: PeriodicidadReporte = input?.periodicidad ?? "mensual";

  const ds = await fetchDatasetEnRango(desde, hasta);
  if (!ds.ok) return ds;

  const payload = agregarReporteOsis({
    allOsis: ds.data.allOsis,
    sesiones: ds.data.sesiones,
    ajustes: ds.data.ajustes,
    filters: {
      desde,
      hasta,
      periodicidad,
      empresa: input?.empresa || undefined,
      ejecutivo: input?.ejecutivo || undefined,
      busqueda: input?.busqueda || undefined,
    },
    hoyIso,
  });

  return { ok: true, data: payload };
}

export async function getOsiPendientesControl(
  input?: Pick<OsiReportFiltersInput, "desde" | "hasta">,
): Promise<Result<PendientesControlPayload>> {
  const hoyIso = hoy_caracas();
  const def = defaultRango(hoyIso);
  const desde = input?.desde && /^\d{4}-\d{2}-\d{2}$/.test(input.desde) ? input.desde : def.desde;
  const hasta = input?.hasta && /^\d{4}-\d{2}-\d{2}$/.test(input.hasta) ? input.hasta : def.hasta;

  const ds = await fetchDatasetEnRango(desde, hasta);
  if (!ds.ok) return ds;

  const payload = construirPendientesControl(ds.data.allOsis, hoyIso);
  return { ok: true, data: payload };
}
