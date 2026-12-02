export type ReqOsiCostGateResult = {
  extra: number;
  pote: number;
  from_pool: number;
  from_colchon: number;
  remaining_after_req: number;
  needs_approval: boolean;
  needs_justification: boolean;
  /** Parte del extra que consume el gasto administrativo de la ECC (tras utilidad y diferencial). */
  from_gadmin: number;
  /** Lo que el extra pasa más allá del gasto administrativo: se trabaja por debajo del costo. */
  perdida: number;
  level: 0 | 1 | 2 | 3;
  estatus: "no_aplica" | "pendiente" | "justifica";
  /** «salud»: level es N3 sana … N0 sin utilidad (análisis guardados antes no lo traen). */
  escala: "salud";
};

export type OsiReqSlice = {
  id?: number | null;
  id_sesion?: number | null;
  nro_sesion?: number | null;
  costo_traslado?: number | null;
  traslado_externo?: number | null;
  costo_impresion_material?: number | null;
  impresion_total?: number | null;
  costo_honorarios_instructor?: number | null;
  honorarios_total?: number | null;
  honorarios_horas?: number | null;
  horas_honorarios_instructor?: number | null;
  informe_final_total?: number | null;
};

function money(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function sum_osi_req_slice(row: OsiReqSlice | null | undefined): number {
  if (!row) return 0;
  return money(
    Number(row.costo_traslado ?? 0) +
      Number(row.traslado_externo ?? 0) +
      Number(row.costo_impresion_material ?? row.impresion_total ?? 0) +
      Number(row.costo_honorarios_instructor ?? row.honorarios_total ?? 0) +
      Number(row.informe_final_total ?? 0),
  );
}

function close_money(a: number, b: number): boolean {
  return Math.abs(money(a) - money(b)) < 0.02;
}

export function resolve_osi_cost_for_req(params: {
  view_totals: OsiReqSlice;
  desglose?: OsiReqSlice[] | null;
  id_sesion?: number | null;
  req_item?: OsiReqSlice | null;
}): number {
  const rows = (params.desglose ?? []).filter((row) => row != null);
  const id_sesion = Number(params.id_sesion ?? 0);
  if (id_sesion > 0) {
    const by_id = rows.find(
      (row) =>
        Number(row.id_sesion ?? 0) === id_sesion ||
        Number(row.id ?? 0) === id_sesion,
    );
    const sliced = sum_osi_req_slice(by_id);
    if (sliced > 0) return sliced;
  }
  const item = params.req_item;
  if (item && rows.length > 0) {
    const req_h = Number(
      item.honorarios_total ?? item.costo_honorarios_instructor ?? 0,
    );
    const req_i = Number(
      item.impresion_total ?? item.costo_impresion_material ?? 0,
    );
    const req_hours = Number(
      item.honorarios_horas ?? item.horas_honorarios_instructor ?? 0,
    );
    const matched =
      rows.find(
        (row) =>
          close_money(
            Number(row.costo_honorarios_instructor ?? row.honorarios_total ?? 0),
            req_h,
          ) &&
          close_money(
            Number(row.costo_impresion_material ?? row.impresion_total ?? 0),
            req_i,
          ),
      ) ??
      rows.find((row) =>
        close_money(
          Number(row.horas_honorarios_instructor ?? row.honorarios_horas ?? 0),
          req_hours,
        ),
      );
    const sliced = sum_osi_req_slice(matched);
    if (sliced > 0) return sliced;
    if (rows.length === 1) return sum_osi_req_slice(rows[0]);
  }
  return sum_osi_req_slice(params.view_totals);
}

export function sum_req_direct_cost(params: {
  osi_fixed_items?: Array<{
    dias_traslado?: number | null;
    costo_traslado?: number | null;
    impresion_total?: number | null;
    honorarios_total?: number | null;
    informe_final_total?: number | null;
  }>;
  additional_items?: Array<{ total?: number | null }>;
}): number {
  const from_fixed = (params.osi_fixed_items ?? []).reduce((sum, row) => {
    const dias = Number(row.dias_traslado ?? 1);
    const unit_traslado = Number(row.costo_traslado ?? 0);
    return (
      sum +
      dias * unit_traslado +
      Number(row.impresion_total ?? 0) +
      Number(row.honorarios_total ?? 0) +
      Number(row.informe_final_total ?? 0)
    );
  }, 0);
  const from_extra = (params.additional_items ?? []).reduce(
    (sum, row) => sum + Number(row.total ?? 0),
    0,
  );
  return money(from_fixed + from_extra);
}

/** S3: extras already committed by other REQs eat remaining, then colchón. */
export function consume_shared_air(params: {
  remaining: number;
  colchon: number;
  /** Gasto administrativo de la ECC: lo último que se consume antes de la pérdida. */
  gadmin?: number;
  extras: number[];
}): { remaining: number; colchon: number; gadmin: number } {
  let remaining = money(Math.max(0, params.remaining));
  let colchon = money(Math.max(0, params.colchon));
  let gadmin = money(Math.max(0, params.gadmin ?? 0));
  for (const raw of params.extras) {
    const extra = money(Math.max(0, raw));
    if (extra <= 0) continue;
    const from_pool = money(Math.min(extra, remaining));
    remaining = money(remaining - from_pool);
    const rest = money(extra - from_pool);
    const from_colchon = money(Math.min(rest, colchon));
    colchon = money(colchon - from_colchon);
    gadmin = money(gadmin - Math.min(money(rest - from_colchon), gadmin));
  }
  return { remaining, colchon, gadmin };
}

export function analyze_req_osi_cost_gate(params: {
  cost_osi: number;
  cost_req: number;
  remaining_for_req: number;
  colchon_ecc_osi: number;
  consumed_osi: number;
  utilidad_ecc: number;
  percents?: { n1?: number; n2?: number; n3?: number };
  nivel_justificacion_req?: number;
  osi_level?: number;
  /** Gasto administrativo de la ECC disponible para esta REQ. */
  gadmin_ecc?: number;
}): ReqOsiCostGateResult {
  const extra = money(Math.max(0, params.cost_req - params.cost_osi));
  const remaining_pool = money(Math.max(0, params.remaining_for_req));
  const colchon = money(Math.max(0, params.colchon_ecc_osi));
  const pote = remaining_pool;
  const from_pool = money(Math.min(extra, remaining_pool));
  const from_colchon = money(
    Math.min(Math.max(0, extra - remaining_pool), colchon),
  );
  const remaining_after_req = money(Math.max(0, remaining_pool - extra));
  // Orden de consumo: utilidad (pote) → diferencial ECC-OSI (colchón) → gasto administrativo → pérdida.
  const rest_tras_colchon = money(Math.max(0, extra - from_pool - from_colchon));
  const gadmin_disponible = money(Math.max(0, params.gadmin_ecc ?? 0));
  const from_gadmin = money(Math.min(rest_tras_colchon, gadmin_disponible));
  const perdida = money(rest_tras_colchon - from_gadmin);
  if (extra <= 0) {
    return {
      extra: 0,
      pote,
      from_pool: 0,
      from_colchon: 0,
      remaining_after_req: remaining_pool,
      needs_approval: false,
      needs_justification: false,
      from_gadmin: 0,
      perdida: 0,
      level: 3,
      estatus: "no_aplica",
      escala: "salud",
    };
  }
  const needs_approval = extra > money(remaining_pool + colchon);
  const n1 = params.percents?.n1 ?? 10;
  const n2 = params.percents?.n2 ?? 20;
  const n3 = params.percents?.n3 ?? 30;
  const denom = n3 > 0 ? n3 : 100;
  // Nivel de salud (2026-11-12): N3 sana … N0 sin utilidad; bajar = ganar menos. El tramo de consumo se
  // mide sobre el remanente del pote; si la REQ se lo come entero, N0. Misma regla que SGestion.
  let tramo: 1 | 2 | 3 = 3;
  if (remaining_pool > 0) {
    const cap1 = money(remaining_pool * (n1 / denom));
    const cap2 = money(remaining_pool * (n2 / denom));
    if (extra <= cap1) tramo = 1;
    else if (extra <= cap2) tramo = 2;
    else tramo = 3;
  }
  const level: 0 | 1 | 2 | 3 = extra > remaining_pool ? 0 : tramo === 1 ? 3 : tramo === 2 ? 2 : 1;
  const just_n = Math.min(
    3,
    Math.max(0, Math.floor(Number(params.nivel_justificacion_req ?? 2))),
  );
  // OSI sin nivel guardado = N3 (no consumió el pote).
  const osi_level = Math.min(3, Math.max(0, Math.floor(Number(params.osi_level ?? 3))));
  const bajo_de_nivel = level < osi_level;
  const needs_justification =
    extra > 0 && !needs_approval && bajo_de_nivel && level <= just_n;
  // El último nivel se registra (needs_approval) y el pedido sigue. No hay sello.
  let estatus: ReqOsiCostGateResult["estatus"] = "no_aplica";
  if (needs_justification) estatus = "justifica";
  return {
    extra,
    pote,
    from_pool,
    from_colchon,
    remaining_after_req,
    needs_approval,
    needs_justification,
    from_gadmin,
    perdida,
    level,
    estatus,
    escala: "salud",
  };
}
