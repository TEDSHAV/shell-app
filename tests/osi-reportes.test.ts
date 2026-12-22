import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  agruparOsisCapacitacion,
  ESTATUS_EJECUTADO,
  ESTATUS_PENDIENTE,
  ESTATUS_SUSPENDIDA,
} from "../features/osi-reportes/lib/curso-abierto-grouping";
import {
  agregarReporteOsis,
  construirPendientesControl,
} from "../features/osi-reportes/lib/osi-reportes-aggregator";
import type {
  CapacitacionAjusteRaw,
  OsiRawRow,
  OsiSesionRaw,
} from "../features/osi-reportes/types";

function makeOsi(overrides: Partial<OsiRawRow> & { id_osi: number; nro_osi: string }): OsiRawRow {
  return {
    id_estatus: ESTATUS_EJECUTADO,
    tipo_servicio: "capacitacion",
    id_servicio: 20,
    servicio: "SHA MODULO SUPERVISORIO",
    fecha_emision: "2026-11-01",
    fecha_inicio_real: "2026-11-05",
    fecha_fin_real: "2026-11-05",
    horas_academicas_ejecucion: 8,
    horas_academicas_solped: 8,
    horas_ecc: 8,
    modalidad: "Abierto",
    costo_honorarios_instructor: 0,
    id_sede: 1,
    sede: "Sede SHA",
    id_estado: 1,
    cliente_rif: "J-31315131-9",
    direccion_ejecucion: "Sede SHA Puerto Ordaz",
    nombre_empresa: "Empresa A",
    ejecutivo_negocios: "María Pérez",
    cantidad_dias_campo: null,
    cantidad_dias_informe: null,
    impacto_ecc_pendiente: false,
    impacto_ecc_delta: 0,
    fecha_firma_calidad: "2026-11-01",
    fecha_firma_administracion: "2026-11-01",
    fecha_firma_direccion: "2026-11-01",
    id_curso_abierto: null,
    ...overrides,
  };
}

describe("curso-abierto-grouping (cascada 4 niveles)", () => {
  it("Nivel 1: agrupa OSIs vinculadas al mismo id_curso_abierto", () => {
    const o1 = makeOsi({ id_osi: 1, nro_osi: "4001", id_curso_abierto: 99, costo_honorarios_instructor: 100, modalidad: "In-Company", cliente_rif: "J-1", direccion_ejecucion: "Cliente" });
    const o2 = makeOsi({ id_osi: 2, nro_osi: "4002", id_curso_abierto: 99, costo_honorarios_instructor: 50, modalidad: "In-Company", cliente_rif: "J-2", direccion_ejecucion: "Otro" });
    const res = agruparOsisCapacitacion([o1, o2], new Map(), new Map());
    assert.equal(res.groups.size, 1);
    const [grp] = [...res.groups.values()];
    assert.equal(grp.nivel, 1);
    assert.equal(grp.titularId, 1);
    assert.deepEqual(grp.osiIds, [1, 2]);
  });

  it("Nivel 2: agrupa OSIs In-Company marcadas emitido_en_otra_osi = true", () => {
    const o1 = makeOsi({ id_osi: 3812, nro_osi: "3812", modalidad: "In-Company", costo_honorarios_instructor: 72, cliente_rif: "J-999", direccion_ejecucion: "Planta Coca-Cola" });
    const o2 = makeOsi({ id_osi: 3828, nro_osi: "3828", modalidad: "In-Company", costo_honorarios_instructor: 0, cliente_rif: "J-999", direccion_ejecucion: "Planta Coca-Cola" });
    const ajustes = new Map<number, CapacitacionAjusteRaw>([
      [3828, { osi_id: 3828, osi_referencia_id: 3812, emitido_en_otra_osi: true, fecha_ejecucion: null }],
    ]);
    const res = agruparOsisCapacitacion([o1, o2], new Map(), ajustes);
    assert.equal(res.groups.size, 1);
    const [grp] = [...res.groups.values()];
    assert.equal(grp.nivel, 2);
    assert.equal(grp.titularId, 3812);
  });

  it("Nivel 3: agrupa Abierto en sede SHA aunque varias OSIs tengan honorarios > 0", () => {
    const o1 = makeOsi({ id_osi: 3793, nro_osi: "3793", id_servicio: 107, servicio: "EXCELENCIA OPERACIONAL", costo_honorarios_instructor: 144 });
    const o2 = makeOsi({ id_osi: 3797, nro_osi: "3797", id_servicio: 107, servicio: "EXCELENCIA OPERACIONAL", costo_honorarios_instructor: 96 });
    const o3 = makeOsi({ id_osi: 3796, nro_osi: "3796", id_servicio: 107, servicio: "EXCELENCIA OPERACIONAL", costo_honorarios_instructor: 0 });
    const ses = new Map<number, OsiSesionRaw[]>([
      [3793, [{ id: 1, id_osi: 3793, nro_sesion: 1, fecha: "2026-11-28", fecha_ejecutada: "2026-11-28", no_se_dio: false }]],
      [3797, [{ id: 2, id_osi: 3797, nro_sesion: 1, fecha: "2026-11-28", fecha_ejecutada: "2026-11-28", no_se_dio: false }]],
      [3796, [{ id: 3, id_osi: 3796, nro_sesion: 1, fecha: "2026-11-28", fecha_ejecutada: "2026-11-28", no_se_dio: false }]],
    ]);
    const res = agruparOsisCapacitacion([o1, o2, o3], ses, new Map());
    assert.equal(res.groups.size, 1);
    const [grp] = [...res.groups.values()];
    assert.equal(grp.nivel, 3);
    assert.equal(grp.titularId, 3793);
  });

  it("Nivel 4: absorbe acompañantes In-House / In-Company con $0 honorarios en sede SHA", () => {
    const o1 = makeOsi({ id_osi: 3677, nro_osi: "3677", id_servicio: 3, modalidad: "In-House", costo_honorarios_instructor: 72 });
    const o2 = makeOsi({ id_osi: 3689, nro_osi: "3689", id_servicio: 3, modalidad: "Abierto", costo_honorarios_instructor: 0 });
    const o3 = makeOsi({ id_osi: 3690, nro_osi: "3690", id_servicio: 3, modalidad: "In-Company", costo_honorarios_instructor: 0 });
    const ses = new Map<number, OsiSesionRaw[]>([
      [3677, [{ id: 1, id_osi: 3677, nro_sesion: 1, fecha: "2026-11-04", fecha_ejecutada: "2026-11-04", no_se_dio: false }]],
      [3689, [{ id: 2, id_osi: 3689, nro_sesion: 1, fecha: "2026-11-04", fecha_ejecutada: "2026-11-04", no_se_dio: false }]],
      [3690, [{ id: 3, id_osi: 3690, nro_sesion: 1, fecha: "2026-11-04", fecha_ejecutada: "2026-11-04", no_se_dio: false }]],
    ]);
    const res = agruparOsisCapacitacion([o1, o2, o3], ses, new Map());
    assert.equal(res.groups.size, 1);
    const [grp] = [...res.groups.values()];
    assert.equal(grp.titularId, 3677);
    assert.equal(grp.osiIds.length, 3);
  });

  it("NO agrupa cursos In-Company simultáneos independientes con honorarios propios en sede externa", () => {
    const o1 = makeOsi({ id_osi: 3833, nro_osi: "3833", id_servicio: 16, modalidad: "In-Company", costo_honorarios_instructor: 144, cliente_rif: "J-100", direccion_ejecucion: "Planta Polar" });
    const o2 = makeOsi({ id_osi: 3835, nro_osi: "3835", id_servicio: 16, modalidad: "In-Company", costo_honorarios_instructor: 72, cliente_rif: "J-200", direccion_ejecucion: "Planta Nestlé" });
    const ses = new Map<number, OsiSesionRaw[]>([
      [3833, [{ id: 1, id_osi: 3833, nro_sesion: 1, fecha: "2026-12-14", fecha_ejecutada: "2026-12-14", no_se_dio: false }]],
      [3835, [{ id: 2, id_osi: 3835, nro_sesion: 1, fecha: "2026-12-14", fecha_ejecutada: "2026-12-14", no_se_dio: false }]],
    ]);
    const res = agruparOsisCapacitacion([o1, o2], ses, new Map());
    assert.equal(res.groups.size, 2);
  });
});

describe("agregarReporteOsis (fechas separadas + horas multisesión + pendientes)", () => {
  it("separa Emitidas por fecha_emision y Ejecutadas/Horas por fecha_ejecutada (incl. multisesión cruzando meses)", () => {
    // Emitida en febrero, 2 sesiones: una ejecutada en febrero (8h) y otra en marzo (8h) -> 16h totales
    const capMulti = makeOsi({
      id_osi: 100,
      nro_osi: "3500",
      fecha_emision: "2026-02-25",
      fecha_inicio_real: "2026-02-28",
      horas_academicas_ejecucion: null,
      horas_ecc: 16,
      modalidad: "In-Company",
      cliente_rif: "J-1",
      direccion_ejecucion: "Planta",
    });
    const st1 = makeOsi({
      id_osi: 200,
      nro_osi: "3501",
      tipo_servicio: "servicios tecnicos",
      id_servicio: 50,
      servicio: "Evaluación Ergonómica",
      fecha_emision: "2026-02-27",
      fecha_inicio_real: "2026-03-04",
      cantidad_dias_campo: 3,
      cantidad_dias_informe: 2,
    });
    const sesiones: OsiSesionRaw[] = [
      { id: 1, id_osi: 100, nro_sesion: 1, fecha: "2026-02-28", fecha_ejecutada: "2026-02-28", no_se_dio: false },
      { id: 2, id_osi: 100, nro_sesion: 2, fecha: "2026-03-02", fecha_ejecutada: "2026-03-02", no_se_dio: false },
    ];

    const report = agregarReporteOsis({
      allOsis: [capMulti, st1],
      sesiones,
      ajustes: [],
      filters: { desde: "2026-02-01", hasta: "2026-03-31", periodicidad: "mensual" },
      hoyIso: "2026-03-15",
    });

    assert.equal(report.periodos.length, 2);
    const [feb, mar] = report.periodos;
    // Emitidas caen en febrero por fecha_emision
    assert.equal(feb.capEmitidasEfectivas, 1);
    assert.equal(mar.capEmitidasEfectivas, 0);
    assert.equal(feb.stEmitidas, 1);
    assert.equal(mar.stEmitidas, 0);
    // ST ejecutada cae en marzo por fecha_inicio_real (sin sesiones)
    assert.equal(feb.stEjecutadas, 0);
    assert.equal(mar.stEjecutadas, 1);
    // Horas CAP: 8h en febrero y 8h en marzo (fallback horas_ecc = 16 / 2 sesiones)
    assert.equal(feb.capHorasDictadas, 8);
    assert.equal(mar.capHorasDictadas, 8);
  });

  it("envía PEN-, vencidas, firmas pendientes, impacto ECC y tipo_servicio NULL a Pendientes y Control", () => {
    const pen = makeOsi({ id_osi: 1, nro_osi: "PEN-99" });
    const sinTipo = makeOsi({ id_osi: 2, nro_osi: "3600", tipo_servicio: null, id_estatus: ESTATUS_EJECUTADO });
    const vencidaFirmaEcc = makeOsi({
      id_osi: 3,
      nro_osi: "3601",
      id_estatus: ESTATUS_PENDIENTE,
      fecha_inicio_real: "2026-02-01",
      fecha_firma_direccion: null,
      impacto_ecc_pendiente: true,
      impacto_ecc_delta: 180,
    });
    const suspendida = makeOsi({
      id_osi: 4,
      nro_osi: "3602",
      id_estatus: ESTATUS_SUSPENDIDA,
      fecha_inicio_real: "2026-02-01",
      fecha_firma_direccion: null,
    });

    const pend = construirPendientesControl([pen, sinTipo, vencidaFirmaEcc, suspendida], "2026-03-10");
    assert.equal(pend.conteo.pen, 1);
    assert.equal(pend.conteo.sin_tipo, 1);
    assert.equal(pend.conteo.vencida, 1);
    assert.equal(pend.conteo.firma, 1);
    assert.equal(pend.conteo.ecc, 1);
  });

  it("usa fallback a fecha_inicio_real cuando fecha_emision es NULL (histórico Ene–Abr 2026)", () => {
    const historica = makeOsi({
      id_osi: 901,
      nro_osi: "2900",
      fecha_emision: null,
      fecha_inicio_real: "2026-01-15",
      horas_academicas_ejecucion: 8,
    });
    const report = agregarReporteOsis({
      allOsis: [historica],
      sesiones: [
        { id: 1, id_osi: 901, nro_sesion: 1, fecha: "2026-01-15", fecha_ejecutada: "2026-01-15", no_se_dio: false },
      ],
      ajustes: [],
      filters: { desde: "2026-01-01", hasta: "2026-01-31", periodicidad: "mensual" },
      hoyIso: "2026-12-22",
    });
    assert.equal(report.periodos[0].capEmitidasEfectivas, 1);
    assert.equal(report.periodos[0].capEjecutadasEfectivas, 1);
    assert.equal(report.periodos[0].capHorasDictadas, 8);
    assert.equal(report.empresas.length, 1);
    assert.equal(report.empresas[0].capTotal, 1);
  });
});
