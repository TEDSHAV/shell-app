import type {
  CapacitacionAjusteRaw,
  CapServicioBucketRow,
  CategoriaPendiente,
  EmpresaPeriodoRow,
  OsiMetricasPayload,
  OsiMiembroCursoAbierto,
  OsiRawRow,
  OsiReportFiltersInput,
  OsiSesionRaw,
  PendienteControlItem,
  PendientesControlPayload,
  PeriodicidadReporte,
  PeriodoBucketResumen,
  SemaforoCounts,
  SemaforoKey,
  StServicioBucketRow,
} from "../types";
import {
  agruparOsisCapacitacion,
  ESTATUS_EJECUTADO,
  ESTATUS_SUSPENDIDA,
  esTipoCapacitacion,
  esTipoServicioTecnico,
  fechaIsoSoloDia,
  horasTotalesOsi,
  mapEstatusSemaforo,
  sesionesEjecutadasCap,
} from "./curso-abierto-grouping";

const MESES_LARGO = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const MESES_CORTO = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function emptySem(): SemaforoCounts {
  return {
    Ejecutado: 0,
    "En Proceso": 0,
    Pendiente: 0,
    Reagendado: 0,
    "No Ejecutada": 0,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function inicioSemanaIso(fechaIso: string): string {
  const [y, m, d] = fechaIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // lunes = 0
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt.toISOString().slice(0, 10);
}

export function bucketMetaParaFecha(
  fechaIso: string,
  periodicidad: PeriodicidadReporte,
): { key: string; label: string; short: string } {
  const [yStr, mStr] = fechaIso.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (periodicidad === "anual") {
    return { key: `${y}`, label: `Año ${y}`, short: `${y}` };
  }
  if (periodicidad === "trimestral") {
    const q = Math.floor((m - 1) / 3) + 1;
    return { key: `${y}-Q${q}`, label: `T${q} ${y}`, short: `T${q} ${String(y).slice(2)}` };
  }
  if (periodicidad === "semanal") {
    const lunes = inicioSemanaIso(fechaIso);
    const [, lm, ld] = lunes.split("-");
    return {
      key: `W-${lunes}`,
      label: `Sem. ${ld}/${lm}/${lunes.slice(0, 4)}`,
      short: `${ld}/${lm}`,
    };
  }
  return {
    key: `${yStr}-${mStr}`,
    label: `${MESES_LARGO[m - 1] ?? mStr} ${y}`,
    short: `${MESES_CORTO[m - 1] ?? mStr}`,
  };
}

export function construirBucketsEnRango(
  desde: string,
  hasta: string,
  periodicidad: PeriodicidadReporte,
): Array<{ key: string; label: string; short: string }> {
  const seen = new Map<string, { key: string; label: string; short: string }>();
  const [dy, dm, dd] = desde.split("-").map(Number);
  const [hy, hm, hd] = hasta.split("-").map(Number);
  const cur = new Date(Date.UTC(dy, dm - 1, dd));
  const end = new Date(Date.UTC(hy, hm - 1, hd));

  while (cur <= end) {
    const iso = cur.toISOString().slice(0, 10);
    const meta = bucketMetaParaFecha(iso, periodicidad);
    if (!seen.has(meta.key)) seen.set(meta.key, meta);
    if (periodicidad === "semanal") {
      cur.setUTCDate(cur.getUTCDate() + 7);
    } else if (periodicidad === "mensual") {
      cur.setUTCMonth(cur.getUTCMonth() + 1, 1);
    } else if (periodicidad === "trimestral") {
      cur.setUTCMonth(cur.getUTCMonth() + 3, 1);
    } else {
      cur.setUTCFullYear(cur.getUTCFullYear() + 1, 0, 1);
    }
  }
  const endMeta = bucketMetaParaFecha(hasta, periodicidad);
  if (!seen.has(endMeta.key)) seen.set(endMeta.key, endMeta);

  return [...seen.values()];
}

function fechaEjecucionOsi(
  osi: OsiRawRow,
  sesiones: OsiSesionRaw[],
  ajuste?: CapacitacionAjusteRaw,
): string | null {
  if (osi.id_estatus !== ESTATUS_EJECUTADO) return null;
  const fechasSes = sesiones
    .filter((s) => !s.no_se_dio)
    .map((s) => fechaIsoSoloDia(s.fecha_ejecutada) ?? fechaIsoSoloDia(s.fecha))
    .filter((f): f is string => Boolean(f))
    .sort();
  return (
    fechasSes[0] ??
    fechaIsoSoloDia(ajuste?.fecha_ejecucion) ??
    fechaIsoSoloDia(osi.fecha_inicio_real) ??
    fechaIsoSoloDia(osi.fecha_emision)
  );
}

function dentroRango(fecha: string | null, desde: string, hasta: string): fecha is string {
  return Boolean(fecha && fecha >= desde && fecha <= hasta);
}

/**
 * Construye las alertas de Pendientes y Control (borradores PEN-, vencidas sin ejecutar,
 * firmas pendientes, impacto ECC pendiente y OSIs sin tipo_servicio).
 */
export function construirPendientesControl(
  allOsis: OsiRawRow[],
  hoyIso: string,
): PendientesControlPayload {
  const conteo: Record<CategoriaPendiente, number> = {
    pen: 0,
    vencida: 0,
    firma: 0,
    ecc: 0,
    sin_tipo: 0,
  };
  const items: PendienteControlItem[] = [];

  for (const osi of allOsis) {
    const tipo: PendienteControlItem["tipo"] = esTipoCapacitacion(osi.tipo_servicio)
      ? "CAP"
      : esTipoServicioTecnico(osi.tipo_servicio)
        ? "ST"
        : "SIN TIPO";
    const base = {
      id_osi: osi.id_osi,
      nro_osi: osi.nro_osi,
      tipo,
      servicio: osi.servicio ?? "Sin servicio",
      empresa: osi.nombre_empresa ?? "Sin empresa",
      ejecutivo: osi.ejecutivo_negocios ?? "Sin ejecutivo",
      fecha: fechaIsoSoloDia(osi.fecha_inicio_real) ?? fechaIsoSoloDia(osi.fecha_emision),
    };

    if (osi.nro_osi.toUpperCase().startsWith("PEN-")) {
      conteo.pen++;
      items.push({ ...base, categoria: "pen", alerta: "Borrador PEN- sin oficializar" });
      continue;
    }

    if (tipo === "SIN TIPO") {
      conteo.sin_tipo++;
      items.push({ ...base, categoria: "sin_tipo", alerta: "Sin tipo de servicio asignado" });
    }

    const fechaPlan = fechaIsoSoloDia(osi.fecha_inicio_real);
    if (
      osi.id_estatus !== ESTATUS_EJECUTADO &&
      osi.id_estatus !== ESTATUS_SUSPENDIDA &&
      fechaPlan &&
      fechaPlan < hoyIso
    ) {
      conteo.vencida++;
      items.push({ ...base, categoria: "vencida", alerta: "Fecha planificada vencida sin cierre" });
    }

    const firmasFaltantes: string[] = [];
    if (!osi.fecha_firma_administracion) firmasFaltantes.push("Admin");
    if (!osi.fecha_firma_direccion) firmasFaltantes.push("Dirección");
    if (!osi.fecha_firma_calidad) firmasFaltantes.push("Calidad");
    if (firmasFaltantes.length > 0 && osi.id_estatus !== ESTATUS_SUSPENDIDA) {
      conteo.firma++;
      items.push({
        ...base,
        categoria: "firma",
        alerta: `Firma pendiente (${firmasFaltantes.join(" / ")})`,
      });
    }

    if (osi.impacto_ecc_pendiente) {
      conteo.ecc++;
      const delta = Number(osi.impacto_ecc_delta ?? 0);
      const sign = delta >= 0 ? "+" : "-";
      items.push({
        ...base,
        categoria: "ecc",
        alerta: `Impacto ECC pendiente (${sign}$${Math.abs(Math.round(delta))})`,
      });
    }
  }

  items.sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));
  return { conteo, items };
}

/**
 * Motor principal de agregación para el reporte de Métricas por OSI.
 * - OSIs Emitidas y Semáforo: agrupadas por `fecha_emision` (usando OSIs efectivas ya agrupadas para CAP).
 * - OSIs Ejecutadas y Horas Dictadas: agrupadas por fecha de ejecución (`fecha_ejecutada` / `fecha_inicio_real`).
 * - Excluye borradores `PEN-` y `tipo_servicio = NULL` del reporte operativo (se cuentan en `pendientesTotal`).
 */
export function agregarReporteOsis(params: {
  allOsis: OsiRawRow[];
  sesiones: OsiSesionRaw[];
  ajustes: CapacitacionAjusteRaw[];
  filters: Required<Pick<OsiReportFiltersInput, "desde" | "hasta" | "periodicidad">> &
    Pick<OsiReportFiltersInput, "empresa" | "ejecutivo" | "busqueda">;
  hoyIso: string;
}): OsiMetricasPayload {
  const { allOsis, sesiones, ajustes, filters, hoyIso } = params;
  const { desde, hasta, periodicidad } = filters;

  const pendientes = construirPendientesControl(allOsis, hoyIso);

  const sesionesByOsi = new Map<number, OsiSesionRaw[]>();
  for (const s of sesiones) {
    const arr = sesionesByOsi.get(s.id_osi) ?? [];
    arr.push(s);
    sesionesByOsi.set(s.id_osi, arr);
  }
  const ajustesByOsi = new Map<number, CapacitacionAjusteRaw>();
  for (const a of ajustes) ajustesByOsi.set(a.osi_id, a);

  // Filtrar borradores PEN- y tipo_servicio NULL del reporte operativo
  const oficiales = allOsis.filter(
    (o) =>
      !o.nro_osi.toUpperCase().startsWith("PEN-") &&
      (esTipoCapacitacion(o.tipo_servicio) || esTipoServicioTecnico(o.tipo_servicio)),
  );

  // Catálogo de filtros disponibles antes de aplicar empresa/ejecutivo/búsqueda
  const empresasSet = new Set<string>();
  const ejecutivosSet = new Set<string>();
  for (const o of oficiales) {
    if (o.nombre_empresa) empresasSet.add(o.nombre_empresa);
    if (o.ejecutivo_negocios) ejecutivosSet.add(o.ejecutivo_negocios);
  }

  // Agrupar CAP ANTES de filtrar por empresa/ejecutivo para no romper grupos multiempresa
  const allCapOficiales = oficiales.filter((o) => esTipoCapacitacion(o.tipo_servicio));
  const grouping = agruparOsisCapacitacion(allCapOficiales, sesionesByOsi, ajustesByOsi);

  const q = (filters.busqueda ?? "").trim().toLowerCase();
  const filtered = oficiales.filter((o) => {
    if (filters.empresa && o.nombre_empresa !== filters.empresa) return false;
    if (filters.ejecutivo && o.ejecutivo_negocios !== filters.ejecutivo) return false;
    if (q && !(o.servicio ?? "").toLowerCase().includes(q)) return false;
    return true;
  });

  const capOsis = filtered.filter((o) => esTipoCapacitacion(o.tipo_servicio));
  const stOsis = filtered.filter((o) => esTipoServicioTecnico(o.tipo_servicio));
  const capById = new Map(allCapOficiales.map((o) => [o.id_osi, o]));

  const bucketDefs = construirBucketsEnRango(desde, hasta, periodicidad);
  const bucketIndex = new Map(bucketDefs.map((b, i) => [b.key, i]));

  const periodos: PeriodoBucketResumen[] = bucketDefs.map((b) => ({
    key: b.key,
    label: b.label,
    short: b.short,
    capEmitidasEfectivas: 0,
    capEmitidasBrutas: 0,
    capEjecutadasEfectivas: 0,
    capEjecutadasBrutas: 0,
    capHorasDictadas: 0,
    capHorasSinAgrupar: 0,
    stEmitidas: 0,
    stEjecutadas: 0,
    stDiasCampo: 0,
    stDiasInforme: 0,
    capSem: emptySem(),
    stSem: emptySem(),
    capServicios: [],
    stServicios: [],
  }));

  // Acumuladores por período para CAP
  const capEmitGroupsPerBucket = bucketDefs.map(() => new Set<string>());
  const capExecGroupsPerBucket = bucketDefs.map(() => new Set<string>());
  const capSemGroupsPerBucket = bucketDefs.map(() => new Map<string, SemaforoKey>());

  // Servicios CAP por bucket: key = `${id_servicio ?? nombre}`
  type CapSrvAcc = {
    id_servicio: number | null;
    nombre: string;
    emitOsisBrutas: Set<number>;
    emitGroups: Set<string>;
    horasBrutas: number;
    // sessionDedup: `${groupKey}|${fecha}` -> max horas
    sessionMaxHours: Map<string, number>;
    groupKeys: Set<string>;
  };
  const capSrvPerBucket = bucketDefs.map(() => new Map<string, CapSrvAcc>());

  const getCapSrv = (bIdx: number, osi: OsiRawRow): CapSrvAcc => {
    const map = capSrvPerBucket[bIdx];
    const srvKey = `${osi.id_servicio ?? "x"}|${(osi.servicio ?? "Sin servicio").trim()}`;
    let acc = map.get(srvKey);
    if (!acc) {
      acc = {
        id_servicio: osi.id_servicio,
        nombre: (osi.servicio ?? "Sin servicio").trim(),
        emitOsisBrutas: new Set(),
        emitGroups: new Set(),
        horasBrutas: 0,
        sessionMaxHours: new Map(),
        groupKeys: new Set(),
      };
      map.set(srvKey, acc);
    }
    return acc;
  };

  // 1) CAP: Emitidas por fecha_emision (fallback a fecha_inicio_real/sesión solo si fecha_emision es NULL)
  //         + Ejecutadas por fecha de ejecución + Horas por sesión ejecutada
  for (const osi of capOsis) {
    const gKey = grouping.groupKeyByOsi.get(osi.id_osi) ?? `grp-${osi.id_osi}`;
    const sesOsi = sesionesByOsi.get(osi.id_osi) ?? [];
    const ajuste = ajustesByOsi.get(osi.id_osi);
    const primeraSesFecha = sesOsi
      .filter((s) => !s.no_se_dio)
      .map((s) => fechaIsoSoloDia(s.fecha) ?? fechaIsoSoloDia(s.fecha_ejecutada))
      .filter((f): f is string => Boolean(f))
      .sort()[0] ?? null;

    const fEmit =
      fechaIsoSoloDia(osi.fecha_emision) ??
      fechaIsoSoloDia(osi.fecha_inicio_real) ??
      primeraSesFecha;
    if (dentroRango(fEmit, desde, hasta)) {
      const bKey = bucketMetaParaFecha(fEmit, periodicidad).key;
      const bIdx = bucketIndex.get(bKey);
      if (bIdx !== undefined) {
        periodos[bIdx].capEmitidasBrutas++;
        capEmitGroupsPerBucket[bIdx].add(gKey);
        const est = mapEstatusSemaforo(osi.id_estatus);
        const prevEst = capSemGroupsPerBucket[bIdx].get(gKey);
        // Si alguna OSI del grupo está Ejecutada, priorizar Ejecutado en el semáforo del grupo
        if (!prevEst || est === "Ejecutado") {
          capSemGroupsPerBucket[bIdx].set(gKey, est);
        }
        const srv = getCapSrv(bIdx, osi);
        srv.emitOsisBrutas.add(osi.id_osi);
        srv.emitGroups.add(gKey);
        srv.groupKeys.add(gKey);
      }
    }

    const fExec = fechaEjecucionOsi(osi, sesOsi, ajuste);
    if (dentroRango(fExec, desde, hasta)) {
      const bKey = bucketMetaParaFecha(fExec, periodicidad).key;
      const bIdx = bucketIndex.get(bKey);
      if (bIdx !== undefined) {
        periodos[bIdx].capEjecutadasBrutas++;
        capExecGroupsPerBucket[bIdx].add(gKey);
      }
    }

    // Horas dictadas por sesión ejecutada (solo id_estatus = 12)
    const sesItems = sesionesEjecutadasCap(osi, sesOsi, gKey, ajuste);
    for (const item of sesItems) {
      if (!dentroRango(item.fecha, desde, hasta)) continue;
      const bKey = bucketMetaParaFecha(item.fecha, periodicidad).key;
      const bIdx = bucketIndex.get(bKey);
      if (bIdx === undefined) continue;
      const srv = getCapSrv(bIdx, osi);
      srv.horasBrutas += item.horas;
      srv.groupKeys.add(gKey);
      const dedupKey = `${gKey}|${item.fecha}`;
      const curMax = srv.sessionMaxHours.get(dedupKey) ?? 0;
      if (item.horas > curMax) srv.sessionMaxHours.set(dedupKey, item.horas);
    }
  }

  // Consolidar CAP por bucket
  for (let i = 0; i < periodos.length; i++) {
    const p = periodos[i];
    p.capEmitidasEfectivas = capEmitGroupsPerBucket[i].size;
    p.capEjecutadasEfectivas = capExecGroupsPerBucket[i].size;
    for (const est of capSemGroupsPerBucket[i].values()) {
      p.capSem[est]++;
    }

    let totHorasDictadas = 0;
    let totHorasBrutas = 0;
    const rows: CapServicioBucketRow[] = [];

    for (const [srvKey, acc] of capSrvPerBucket[i].entries()) {
      let horasDict = 0;
      for (const h of acc.sessionMaxHours.values()) horasDict += h;
      totHorasDictadas += horasDict;
      totHorasBrutas += acc.horasBrutas;

      const cursosAbiertos: CapServicioBucketRow["cursosAbiertos"] = [];
      for (const gKey of acc.groupKeys) {
        const g = grouping.groups.get(gKey);
        if (!g || g.osiIds.length < 2) continue;
        const miembros: OsiMiembroCursoAbierto[] = g.osiIds
          .map((id) => capById.get(id))
          .filter((x): x is OsiRawRow => Boolean(x))
          .map((m) => ({
            id_osi: m.id_osi,
            nro_osi: m.nro_osi,
            empresa: m.nombre_empresa ?? "Sin empresa",
            fecha: fechaIsoSoloDia(m.fecha_inicio_real) ?? fechaIsoSoloDia(m.fecha_emision) ?? "",
            estatus: mapEstatusSemaforo(m.id_estatus),
            modalidad: m.modalidad ?? "Sin modalidad",
            horas: round1(horasTotalesOsi(m)),
            rol: m.id_osi === g.titularId ? "Titular" : "Agrupada",
            nivel: g.nivel,
          }));
        if (miembros.length < 2) continue;
        const horasBrutasGrp = round1(miembros.reduce((a, m) => a + m.horas, 0));
        const horasRealesGrp = round1(Math.max(...miembros.map((m) => m.horas), 0));
        const titular = capById.get(g.titularId);
        cursosAbiertos.push({
          key: gKey,
          titulo: `Curso abierto · ${g.fechaRef || "Sin fecha"}${titular?.sede ? ` · ${titular.sede}` : ""} (Nivel ${g.nivel})`,
          nivel: g.nivel,
          horasReales: horasRealesGrp,
          horasBrutas: horasBrutasGrp,
          osis: miembros,
        });
      }

      const osisEfectivas = acc.emitGroups.size || acc.groupKeys.size;
      const osisBrutas = Math.max(acc.emitOsisBrutas.size, osisEfectivas);
      rows.push({
        id: `${p.key}-${srvKey}`,
        id_servicio: acc.id_servicio,
        nombre: acc.nombre,
        osisEfectivas,
        osisBrutas,
        osisAgrupadas: Math.max(0, osisBrutas - osisEfectivas),
        horasDictadas: round1(horasDict),
        horasSinAgrupar: round1(acc.horasBrutas),
        cursosAbiertos,
      });
    }

    rows.sort((a, b) => b.osisEfectivas - a.osisEfectivas || b.horasDictadas - a.horasDictadas);
    p.capServicios = rows;
    p.capHorasDictadas = round1(totHorasDictadas);
    p.capHorasSinAgrupar = round1(totHorasBrutas);
  }

  // 2) ST: Emitidas por fecha_emision (fallback a fecha_inicio_real solo si fecha_emision es NULL) + Ejecutadas por fecha de ejecución
  const stSrvPerBucket = bucketDefs.map(() => new Map<string, StServicioBucketRow>());
  for (const osi of stOsis) {
    const fEmit = fechaIsoSoloDia(osi.fecha_emision) ?? fechaIsoSoloDia(osi.fecha_inicio_real);
    if (dentroRango(fEmit, desde, hasta)) {
      const bKey = bucketMetaParaFecha(fEmit, periodicidad).key;
      const bIdx = bucketIndex.get(bKey);
      if (bIdx !== undefined) {
        const p = periodos[bIdx];
        p.stEmitidas++;
        p.stSem[mapEstatusSemaforo(osi.id_estatus)]++;
        const campo = Number(osi.cantidad_dias_campo ?? 0) || 0;
        const informe = Number(osi.cantidad_dias_informe ?? 0) || 0;
        p.stDiasCampo += campo;
        p.stDiasInforme += informe;

        const srvKey = `${osi.id_servicio ?? "x"}|${(osi.servicio ?? "Sin servicio").trim()}`;
        const map = stSrvPerBucket[bIdx];
        const cur = map.get(srvKey) ?? {
          id_servicio: osi.id_servicio,
          nombre: (osi.servicio ?? "Sin servicio").trim(),
          osis: 0,
          ejecutadas: 0,
          diasCampo: 0,
          diasInforme: 0,
        };
        cur.osis++;
        if (osi.id_estatus === ESTATUS_EJECUTADO) cur.ejecutadas++;
        cur.diasCampo += campo;
        cur.diasInforme += informe;
        map.set(srvKey, cur);
      }
    }

    const sesOsi = sesionesByOsi.get(osi.id_osi) ?? [];
    const fExec = fechaEjecucionOsi(osi, sesOsi);
    if (dentroRango(fExec, desde, hasta)) {
      const bKey = bucketMetaParaFecha(fExec, periodicidad).key;
      const bIdx = bucketIndex.get(bKey);
      if (bIdx !== undefined) {
        periodos[bIdx].stEjecutadas++;
      }
    }
  }

  for (let i = 0; i < periodos.length; i++) {
    periodos[i].stServicios = [...stSrvPerBucket[i].values()].sort((a, b) => b.osis - a.osis);
    periodos[i].stDiasCampo = round1(periodos[i].stDiasCampo);
    periodos[i].stDiasInforme = round1(periodos[i].stDiasInforme);
  }

  // 3) Empresas atendidas por período (sobre OSIs emitidas en el rango, fallback a fecha_inicio_real si fecha_emision es NULL)
  const empMap = new Map<
    string,
    { nombre: string; ejecutivo: string; capPorPeriodo: number[]; stPorPeriodo: number[] }
  >();
  for (const osi of filtered) {
    const fEmit = fechaIsoSoloDia(osi.fecha_emision) ?? fechaIsoSoloDia(osi.fecha_inicio_real);
    if (!dentroRango(fEmit, desde, hasta)) continue;
    const bIdx = bucketIndex.get(bucketMetaParaFecha(fEmit, periodicidad).key);
    if (bIdx === undefined) continue;
    const nombre = (osi.nombre_empresa ?? "Sin empresa").trim();
    let entry = empMap.get(nombre);
    if (!entry) {
      entry = {
        nombre,
        ejecutivo: (osi.ejecutivo_negocios ?? "Sin ejecutivo").trim(),
        capPorPeriodo: new Array(periodos.length).fill(0),
        stPorPeriodo: new Array(periodos.length).fill(0),
      };
      empMap.set(nombre, entry);
    }
    if (esTipoCapacitacion(osi.tipo_servicio)) entry.capPorPeriodo[bIdx]++;
    else entry.stPorPeriodo[bIdx]++;
  }

  const empresas: EmpresaPeriodoRow[] = [...empMap.values()]
    .map((e) => {
      const capTotal = e.capPorPeriodo.reduce((a, b) => a + b, 0);
      const stTotal = e.stPorPeriodo.reduce((a, b) => a + b, 0);
      return { ...e, capTotal, stTotal, total: capTotal + stTotal };
    })
    .sort((a, b) => b.total - a.total);

  return {
    desde,
    hasta,
    periodicidad,
    periodos,
    empresas,
    filtrosDisponibles: {
      empresas: [...empresasSet].sort(),
      ejecutivos: [...ejecutivosSet].sort(),
    },
    pendientesTotal: Object.values(pendientes.conteo).reduce((a, b) => a + b, 0),
  };
}
