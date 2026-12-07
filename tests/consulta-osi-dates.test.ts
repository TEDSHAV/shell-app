import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatOsiTableDate,
  intersectOptionalIdSets,
  normalizeIsoDay,
  resolveEffectiveDateFilter,
  summarizeOsiSessionDates,
} from "../lib/consulta-osi-dates";

describe("consulta-osi-dates", () => {
  it("normalizes date-only and ISO timestamp prefixes", () => {
    assert.equal(normalizeIsoDay("2026-12-08"), "2026-12-08");
    assert.equal(normalizeIsoDay("2026-12-08T14:30:00Z"), "2026-12-08");
    assert.equal(normalizeIsoDay("  "), null);
    assert.equal(normalizeIsoDay(null), null);
  });

  it("formats both date-only and UTC timestamps in America/Caracas without Invalid Date", () => {
    assert.equal(formatOsiTableDate(null), "-");
    assert.equal(formatOsiTableDate(""), "-");
    assert.equal(formatOsiTableDate("2026-12-12"), "12 dic 2026");
    // 2026-12-02T02:00:00Z is 2026-12-01 22:00 in Caracas (-04:00)
    assert.equal(formatOsiTableDate("2026-12-02T02:00:00+00:00"), "01 dic 2026");
  });

  it("summarizes planned, rescheduled, and executed dates across sessions", () => {
    const summary = summarizeOsiSessionDates({
      sessions: [
        {
          nro_sesion: 1,
          fecha: "2026-12-01",
          fecha_reagendada: "2026-12-10",
          reagenda_count: 1,
          fecha_ejecutada: "2026-12-10",
        },
        {
          nro_sesion: 2,
          fecha: "2026-12-03",
          fecha_reagendada: null,
          reagenda_count: 1,
          fecha_ejecutada: null,
        },
      ],
      fallbackInicio: "2026-12-10",
      fallbackFin: "2026-12-10",
    });

    assert.deepEqual(summary, {
      fecha_planificada_inicio: "2026-12-01",
      fecha_planificada_fin: "2026-12-03",
      fecha_reagendada_inicio: "2026-12-10",
      fecha_reagendada_fin: "2026-12-10",
      reagendada_por_confirmar: true,
      fecha_ejecutada_inicio: "2026-12-10",
      fecha_ejecutada_fin: "2026-12-10",
      sesiones_ejecutadas_count: 1,
    });
  });

  it("reads step_metadata reschedules and execution when osi_sesion columns are null", () => {
    const summary = summarizeOsiSessionDates({
      sessions: [
        {
          nro_sesion: 1,
          fecha: "2026-12-05",
          fecha_reagendada: null,
          reagenda_count: 0,
          fecha_ejecutada: null,
        },
      ],
      steps: [
        {
          nro_sesion: 1,
          completed: false,
          step_metadata: { is_rescheduled: true, new_date: "2026-12-18" },
        },
      ],
    });

    assert.equal(summary.fecha_planificada_inicio, "2026-12-05");
    assert.equal(summary.fecha_reagendada_inicio, "2026-12-18");
    assert.equal(summary.reagendada_por_confirmar, false);
    assert.equal(summary.fecha_ejecutada_inicio, null);
  });

  it("falls back to v_osi_lista dates when no osi_sesion rows exist", () => {
    const summary = summarizeOsiSessionDates({
      sessions: [],
      fallbackInicio: "2026-11-20",
      fallbackFin: "2026-11-22",
    });

    assert.equal(summary.fecha_planificada_inicio, "2026-11-20");
    assert.equal(summary.fecha_planificada_fin, "2026-11-22");
    assert.equal(summary.fecha_reagendada_inicio, null);
    assert.equal(summary.fecha_ejecutada_inicio, null);
  });

  it("resolves legacy executionDate filters and new dateFilterType consistently", () => {
    assert.deepEqual(
      resolveEffectiveDateFilter({
        executionDateFrom: "2026-12-01",
        executionDateTo: "2026-12-10",
      }),
      { type: "ejecutada", from: "2026-12-01", to: "2026-12-10" },
    );

    assert.deepEqual(
      resolveEffectiveDateFilter({
        dateFilterType: "reagendada",
        dateFrom: "2026-12-05",
      }),
      { type: "reagendada", from: "2026-12-05", to: undefined },
    );

    assert.deepEqual(resolveEffectiveDateFilter({}), {
      type: "planificada",
      from: undefined,
      to: undefined,
    });
  });

  it("intersects optional ID sets while ignoring unconstrained (null) sets", () => {
    const res = intersectOptionalIdSets(null, new Set([1, 2, 3]), new Set([2, 3, 4]));
    assert.deepEqual([...(res ?? [])], [2, 3]);
    assert.equal(intersectOptionalIdSets(null, null), null);
  });
});
