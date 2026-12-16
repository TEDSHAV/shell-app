import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { build_osi_preview_data } from "../packages/osi-formato/src/build-preview-data";
import { resolve_osi_sesiones_count } from "../packages/osi-formato/src/operational-display";
import {
  map_sesiones_planificadas_dia_hora,
  resolve_osi_sesiones_documento_count,
} from "../packages/osi-formato/src/osi-session-slots";

describe("OSI sesiones count cuando Ingeniería ajusta sesiones_ejecucion", () => {
  it("respeta sesiones_ejecucion=1 aunque sesiones_solped sea 2 (caso OSI 3654)", () => {
    const view_row = {
      id_osi: 431,
      nro_osi: "3654",
      id_estatus: 12,
      fecha_emision: "2026-10-26T21:21:26.215Z",
      tipo_servicio: "capacitacion",
      servicio: "PROTECCIÓN RESPIRATORIA",
      participantes_max_solped: 26,
      participantes_ejecucion: 26,
      horas_academicas_solped: 16,
      horas_academicas_ejecucion: 16,
      sesiones_solped: 2,
      sesiones_ejecucion: 1,
      sesiones_programadas: [
        { fecha: "2026-10-27", hora_inicio: "08:00", hora_fin: null },
      ],
      distribucion_ejecucion: [
        { horas: 8, participantes: null },
        { horas: 8, participantes: null },
      ],
    };

    assert.equal(resolve_osi_sesiones_count(view_row, 2), 1);
    assert.equal(
      resolve_osi_sesiones_documento_count({
        sesiones_solped: 2,
        sesiones_programadas: view_row.sesiones_programadas,
        sesiones_ejecucion: 1,
      }),
      1,
    );

    const preview = build_osi_preview_data({
      view_row,
      osi_sesiones: [
        {
          nro_sesion: 1,
          fecha: "2026-10-27",
          hora_inicio: "08:00:00",
          fecha_ejecutada: "2026-10-27",
          hora_ejecutada: null,
        },
      ],
    });

    assert.equal(preview.sesionesSolped, 1);
    assert.equal(preview.sesionesFechaPlanificada?.length, 1);
    assert.deepEqual(
      map_sesiones_planificadas_dia_hora(
        preview.sesionesFechaPlanificada ?? preview.sesionesProgramadas,
        preview.sesionesSolped ?? undefined,
      ),
      [{ fecha: "2026-10-27", hora: "8:00 AM" }],
    );
  });

  it("mantiene 'Por planificar' cuando sesiones_ejecucion es null y falta planificar una sesión", () => {
    const view_row = {
      id_osi: 999,
      nro_osi: "9999",
      id_estatus: 11,
      fecha_emision: "2026-10-26T21:21:26.215Z",
      tipo_servicio: "capacitacion",
      servicio: "CURSO",
      participantes_max_solped: 20,
      horas_academicas_solped: 16,
      sesiones_solped: 2,
      sesiones_ejecucion: null,
      sesiones_programadas: [
        { fecha: "2026-10-27", hora_inicio: "08:00", hora_fin: null },
      ],
    };

    assert.equal(resolve_osi_sesiones_count(view_row, 2), 2);
    const preview = build_osi_preview_data({ view_row });
    assert.equal(preview.sesionesSolped, 2);
    assert.deepEqual(
      map_sesiones_planificadas_dia_hora(
        preview.sesionesFechaPlanificada ?? preview.sesionesProgramadas,
        preview.sesionesSolped ?? undefined,
      ),
      [
        { fecha: "2026-10-27", hora: "8:00 AM" },
        { fecha: "Por planificar", hora: "N/A" },
      ],
    );
  });
});
