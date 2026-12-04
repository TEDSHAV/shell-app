/**
 * Misma cuenta que la comparación OSI contra ECC
 * (`apply_ecc_margin_logic_to_osi`): el gasto admin sigue horas o días,
 * la utilidad sigue los costos directos y el impuesto sigue la base.
 */

export type MargenDocumento = {
  directos: number;
  impuestos: number;
  utilidad: number;
  gadmin: number;
  total: number;
};

function redondear(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function margenes_como_la_osi(params: {
  is_st: boolean;
  horas_ecc: number;
  horas_osi: number;
  dias_ecc: number;
  dias_osi: number;
  directos_ecc: number;
  directos_osi: number;
  gadmin_ecc: number;
  utilidad_ecc: number;
  impuestos_ecc: number;
}): MargenDocumento {
  const base_factor = params.is_st ? Math.max(params.dias_ecc, 0) : Math.max(params.horas_ecc, 0);
  const next_factor = params.is_st ? Math.max(params.dias_osi, 0) : Math.max(params.horas_osi, 0);
  const gadmin =
    base_factor > 0
      ? redondear(params.gadmin_ecc * (next_factor / base_factor))
      : redondear(params.gadmin_ecc);
  const utilidad =
    params.directos_ecc > 0
      ? redondear(params.utilidad_ecc * (params.directos_osi / params.directos_ecc))
      : redondear(params.utilidad_ecc);
  const ecc_base = params.directos_ecc + params.gadmin_ecc + params.utilidad_ecc;
  const osi_base = params.directos_osi + gadmin + utilidad;
  const impuestos =
    ecc_base > 0
      ? redondear(params.impuestos_ecc * (osi_base / ecc_base))
      : redondear(params.impuestos_ecc);
  const directos = redondear(params.directos_osi);
  return {
    directos,
    impuestos,
    utilidad,
    gadmin,
    total: redondear(directos + impuestos + utilidad + gadmin),
  };
}

/** La requisición lleva la parte de la OSI que cubren sus costos directos. */
export function margenes_de_requisicion(
  osi: MargenDocumento,
  pedido: number,
  costo_osi: number,
): MargenDocumento {
  const directos = redondear(pedido);
  if (!(costo_osi > 0)) {
    return { directos, impuestos: 0, utilidad: 0, gadmin: 0, total: directos };
  }
  const factor = pedido / costo_osi;
  const impuestos = redondear(osi.impuestos * factor);
  const utilidad = redondear(osi.utilidad * factor);
  const gadmin = redondear(osi.gadmin * factor);
  return {
    directos,
    impuestos,
    utilidad,
    gadmin,
    total: redondear(directos + impuestos + utilidad + gadmin),
  };
}

export type GananciaTraza = {
  directos: number;
  impuestos: number;
  utilidad: number;
  gadmin: number;
  total: number;
};

/**
 * Lo que queda a favor: costos directos no pedidos y utilidad no gastada.
 * El impuesto no entra. El gasto admin no suma; si se usó, esa parte es pérdida.
 */
export function ganancia_de_ecc(params: {
  directos_ecc: number;
  directos_req: number;
  utilidad_ecc: number;
  utilidad_usada: number;
  gadmin_usado: number;
}): GananciaTraza {
  const directos = redondear(params.directos_ecc - params.directos_req);
  const utilidad = redondear(params.utilidad_ecc - Math.max(0, params.utilidad_usada));
  const usado = Math.max(0, params.gadmin_usado);
  const gadmin = usado > 0 ? redondear(-usado) : 0;
  return {
    directos,
    impuestos: 0,
    utilidad,
    gadmin,
    total: redondear(directos + utilidad + gadmin),
  };
}
