import { nivel_salud_de_analisis } from "@/lib/osi-nivel-salud";

export type NivelSalud = 0 | 1 | 2 | 3;

export type AnalisisTraza = {
  extra?: number | null;
  cost_req?: number | null;
  cost_osi?: number | null;
  from_pool?: number | null;
  from_colchon?: number | null;
  from_gadmin?: number | null;
  perdida?: number | null;
  level?: number | null;
  escala?: string | null;
  needs_approval?: boolean | null;
  needs_justification?: boolean | null;
};

export type ReqTrazaInput = {
  id: number;
  solicitante: string | null;
  estatus_admin: string | null;
  id_osi: number;
  justificacion: string | null;
  analisis: AnalisisTraza | null;
  /** Suma de las líneas de la requisición. El análisis del extra puede ir en cero. */
  monto_pedido?: number | null;
  nro_sesion?: number | null;
  fecha_sesion?: string | null;
};

/** «Sesión 2 · 10/08/2026». La fecha llega como día de calendario, sin hora. */
export function texto_sesion(
  nro: number | null | undefined,
  fecha: string | null | undefined,
): string | null {
  const numero = Math.floor(Number(nro));
  if (!Number.isFinite(numero) || numero <= 0) return null;
  const dia = (fecha ?? "").slice(0, 10);
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!partes) return `Sesión ${numero}`;
  return `Sesión ${numero} · ${partes[3]}/${partes[2]}/${partes[1]}`;
}

export type OsiTrazaInput = {
  id: number;
  nro: string;
  id_ecc: number | null;
  id_presupuesto: number | null;
  servicio?: string | null;
  empresa?: string | null;
  /** Costo directo que la OSI dejó (traslado, honorarios, impresión, informe). */
  costo?: number | null;
  /** Nivel de descuento guardado en la OSI, si existe. */
  nivel_guardado?: number | null;
  horas?: number | null;
  dias?: number | null;
  is_st?: boolean | null;
};

export type EccTrazaInput = {
  id: number;
  nro: string | null;
  utilidad: number | null;
  gadmin: number | null;
  total?: number | null;
  costos_directos?: number | null;
  impuestos?: number | null;
  horas?: number | null;
  dias?: number | null;
  is_st?: boolean | null;
  id_presupuesto: number | null;
  id_trato?: number | null;
};

export type PptoTrazaInput = {
  id: number;
  nro: string | null;
  /** Suma de las líneas del presupuesto. */
  total?: number | null;
};

export type ReqTraza = {
  id: number;
  solicitante: string;
  estatus_admin: string;
  cost_req: number;
  cost_osi: number;
  extra: number;
  from_pool: number;
  from_colchon: number;
  from_gadmin: number;
  perdida: number;
  nivel: NivelSalud;
  /** Sesión de la OSI a la que pertenece el pedido, si está guardada. */
  nro_sesion: number | null;
  sesion: string | null;
  justificacion: string | null;
  cuenta_en_cierre: boolean;
};

export type OsiTraza = {
  id_osi: number;
  nro_osi: string;
  servicio: string;
  empresa: string;
  /** Lo que cuestan las líneas previstas en la OSI. */
  costo: number;
  horas: number | null;
  dias: number | null;
  is_st: boolean;
  /** Nivel con el que quedó la OSI. */
  nivel: NivelSalud;
  /** Nivel que dejan las requisiciones vivas. Puede ser peor que el de la OSI. */
  nivel_requisiciones: NivelSalud;
  reqs: ReqTraza[];
  cierre: CierreDinero;
};

export type EccTraza = {
  id_ecc: number | null;
  nro_ecc: string;
  utilidad: number | null;
  gadmin: number | null;
  total: number | null;
  costos_directos: number | null;
  impuestos: number | null;
  horas: number | null;
  dias: number | null;
  is_st: boolean;
  id_presupuesto: number | null;
  nro_presupuesto: string | null;
  total_presupuesto: number | null;
  id_trato: number | null;
  nivel: NivelSalud;
  osis: OsiTraza[];
  cierre: CierreDinero;
  tiene_ultimo_nivel: boolean;
};

export type CierreDinero = {
  extra: number;
  desde_utilidad: number;
  desde_diferencial: number;
  desde_gadmin: number;
  perdida: number;
};

export type Trazabilidad = {
  conteo: Record<NivelSalud, number>;
  tarjetas: EccTraza[];
};

function num(value: number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function peor_nivel(reqs: ReqTraza[]): NivelSalud {
  const vivos = reqs.filter((req) => req.cuenta_en_cierre);
  const lista = vivos.length > 0 ? vivos : reqs;
  if (lista.length === 0) return 3;
  return Math.min(...lista.map((req) => req.nivel)) as NivelSalud;
}

function suma_cierre(reqs: ReqTraza[]): CierreDinero {
  const vivos = reqs.filter((req) => req.cuenta_en_cierre);
  return vivos.reduce(
    (acc, req) => ({
      extra: num(acc.extra + req.extra),
      desde_utilidad: num(acc.desde_utilidad + req.from_pool),
      desde_diferencial: num(acc.desde_diferencial + req.from_colchon),
      desde_gadmin: num(acc.desde_gadmin + req.from_gadmin),
      perdida: num(acc.perdida + req.perdida),
    }),
    { extra: 0, desde_utilidad: 0, desde_diferencial: 0, desde_gadmin: 0, perdida: 0 },
  );
}

function nivel_guardado(value: number | null | undefined): NivelSalud | null {
  // null es «sin consumo del pote» (N3). Number(null) es 0 y no debe leerse como N0.
  if (value == null) return null;
  const n = Math.floor(Number(value));
  if (n === 0 || n === 1 || n === 2 || n === 3) return n;
  return null;
}

function a_req(row: ReqTrazaInput): ReqTraza {
  const analisis = row.analisis;
  const nivel = nivel_salud_de_analisis(analisis);
  const estatus = row.estatus_admin || "pendiente";
  const pedido = num(row.monto_pedido);
  return {
    id: row.id,
    solicitante: row.solicitante?.trim() || "Sin solicitante",
    estatus_admin: estatus,
    cost_req: pedido > 0 ? pedido : num(analisis?.cost_req),
    cost_osi: num(analisis?.cost_osi),
    extra: num(analisis?.extra),
    from_pool: num(analisis?.from_pool),
    from_colchon: num(analisis?.from_colchon),
    from_gadmin: num(analisis?.from_gadmin),
    perdida: num(analisis?.perdida),
    nivel,
    nro_sesion: row.nro_sesion != null && row.nro_sesion > 0 ? Math.floor(row.nro_sesion) : null,
    sesion: texto_sesion(row.nro_sesion, row.fecha_sesion),
    justificacion: row.justificacion?.trim() || null,
    cuenta_en_cierre: estatus !== "rechazada",
  };
}

/** Agrupa externas por ECC y OSI. El conteo incluye todas; el cierre, solo las que no están rechazadas. */
export function agrupar_trazabilidad(params: {
  reqs: ReqTrazaInput[];
  osis: OsiTrazaInput[];
  eccs: EccTrazaInput[];
  presupuestos: PptoTrazaInput[];
}): Trazabilidad {
  const conteo: Record<NivelSalud, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const osi_por_id = new Map(params.osis.map((osi) => [osi.id, osi]));
  const ecc_por_id = new Map(params.eccs.map((ecc) => [ecc.id, ecc]));
  const ppto_por_id = new Map(params.presupuestos.map((ppto) => [ppto.id, ppto]));
  const por_ecc = new Map<number | null, Map<number, ReqTraza[]>>();

  for (const row of params.reqs) {
    const req = a_req(row);
    conteo[req.nivel] += 1;
    const osi = osi_por_id.get(row.id_osi);
    const id_ecc = osi?.id_ecc ?? null;
    const osis = por_ecc.get(id_ecc) ?? new Map<number, ReqTraza[]>();
    const lista = osis.get(row.id_osi) ?? [];
    lista.push(req);
    osis.set(row.id_osi, lista);
    por_ecc.set(id_ecc, osis);
  }

  const tarjetas: EccTraza[] = [...por_ecc.entries()].map(([id_ecc, osis]) => {
    const ecc = id_ecc != null ? ecc_por_id.get(id_ecc) : undefined;
    const osi_cards: OsiTraza[] = [...osis.entries()].map(([id_osi, reqs]) => {
      const meta = osi_por_id.get(id_osi);
      const ordenadas = [...reqs].sort((a, b) => b.id - a.id);
      return {
        id_osi,
        nro_osi: meta?.nro || String(id_osi),
        servicio: meta?.servicio?.trim() || "",
        empresa: meta?.empresa?.trim() || "",
        costo: num(meta?.costo) || num(ordenadas.reduce((sum, req) => sum + req.cost_osi, 0)),
        horas: meta?.horas ?? null,
        dias: meta?.dias ?? null,
        is_st: Boolean(meta?.is_st),
        nivel: nivel_guardado(meta?.nivel_guardado) ?? peor_nivel(ordenadas),
        nivel_requisiciones: peor_nivel(ordenadas),
        reqs: ordenadas,
        cierre: suma_cierre(ordenadas),
      };
    });
    osi_cards.sort((a, b) => b.nro_osi.localeCompare(a.nro_osi, "es", { numeric: true }));
    const id_presupuesto = ecc?.id_presupuesto ?? osi_cards
      .map((osi) => osi_por_id.get(osi.id_osi)?.id_presupuesto ?? null)
      .find((id) => id != null && id > 0) ?? null;
    const ppto = id_presupuesto != null ? ppto_por_id.get(id_presupuesto) : undefined;
    const cierre = osi_cards.reduce(
      (acc, osi) => ({
        extra: num(acc.extra + osi.cierre.extra),
        desde_utilidad: num(acc.desde_utilidad + osi.cierre.desde_utilidad),
        desde_diferencial: num(acc.desde_diferencial + osi.cierre.desde_diferencial),
        desde_gadmin: num(acc.desde_gadmin + osi.cierre.desde_gadmin),
        perdida: num(acc.perdida + osi.cierre.perdida),
      }),
      { extra: 0, desde_utilidad: 0, desde_diferencial: 0, desde_gadmin: 0, perdida: 0 },
    );
    return {
      id_ecc,
      nro_ecc: ecc?.nro || (id_ecc != null ? String(id_ecc) : "Sin ECC"),
      utilidad: ecc?.utilidad ?? null,
      gadmin: ecc?.gadmin ?? null,
      total: ecc?.total ?? null,
      costos_directos: ecc?.costos_directos ?? null,
      impuestos: ecc?.impuestos ?? null,
      horas: ecc?.horas ?? null,
      dias: ecc?.dias ?? null,
      is_st: Boolean(ecc?.is_st),
      id_presupuesto,
      nro_presupuesto: ppto?.nro ?? (id_presupuesto != null ? String(id_presupuesto) : null),
      total_presupuesto: ppto?.total ?? null,
      id_trato: ecc?.id_trato ?? null,
      osis: osi_cards,
      cierre,
      nivel: peor_nivel(osi_cards.flatMap((osi) => osi.reqs)),
      tiene_ultimo_nivel: osi_cards.some((osi) => osi.nivel_requisiciones === 0),
    };
  });

  tarjetas.sort((a, b) => b.nro_ecc.localeCompare(a.nro_ecc, "es", { numeric: true }));
  return { conteo, tarjetas };
}

export type ModoCarpeta = "trato" | "presupuesto" | "ecc" | "osi" | "requisicion";

export type PiezaCarpeta<T extends EccTraza> = {
  ecc: T;
  osi: T["osis"][number];
  reqs: ReqTraza[];
};

export type CarpetaTrazabilidad<T extends EccTraza> = {
  clave: string;
  titulo: string;
  detalle: string;
  nivel: NivelSalud;
  rotulo_total: string;
  total: number | null;
  piezas: PiezaCarpeta<T>[];
};

function suma_totales<T extends EccTraza>(tarjetas: T[]): number | null {
  const vistos = new Set<string>();
  let total = 0;
  let alguno = false;
  for (const tarjeta of tarjetas) {
    const clave = String(tarjeta.id_ecc ?? tarjeta.nro_ecc);
    if (vistos.has(clave) || tarjeta.total == null) continue;
    vistos.add(clave);
    total = num(total + tarjeta.total);
    alguno = true;
  }
  return alguno ? total : null;
}

/** Reagrupa las ECC ya armadas. No vuelve a calcular montos ni niveles. */
export function carpetas_trazabilidad<T extends EccTraza>(
  tarjetas: T[],
  modo: ModoCarpeta,
): CarpetaTrazabilidad<T>[] {
  if (modo === "ecc") {
    return tarjetas.map((ecc) => ({
      clave: `ecc-${ecc.id_ecc ?? ecc.nro_ecc}`,
      titulo: `ECC ${ecc.nro_ecc}`,
      detalle: ecc.nro_presupuesto ? `Presupuesto ${ecc.nro_presupuesto}` : "Sin presupuesto",
      nivel: ecc.nivel,
      rotulo_total: "Total ECC",
      total: ecc.total,
      piezas: ecc.osis.map((osi) => ({ ecc, osi, reqs: osi.reqs })),
    }));
  }

  if (modo === "osi") {
    return tarjetas.flatMap((ecc) =>
      ecc.osis.map((osi) => ({
        clave: `osi-${osi.id_osi}`,
        titulo: `OSI ${osi.nro_osi}`,
        detalle: [osi.empresa, osi.servicio, `ECC ${ecc.nro_ecc}`].filter(Boolean).join(" · "),
        nivel: osi.nivel_requisiciones,
        rotulo_total: "Costo OSI",
        total: osi.costo,
        piezas: [{ ecc, osi, reqs: osi.reqs }],
      })),
    );
  }

  if (modo === "requisicion") {
    return tarjetas.flatMap((ecc) =>
      ecc.osis.flatMap((osi) =>
        osi.reqs.map((req) => ({
          clave: `req-${req.id}`,
          titulo: `Requisición ${req.id}`,
          detalle: `${req.solicitante} · OSI ${osi.nro_osi} · ECC ${ecc.nro_ecc}`,
          nivel: req.nivel,
          rotulo_total: "Pedido",
          total: req.cost_req,
          piezas: [{ ecc, osi, reqs: [req] }],
        })),
      ),
    );
  }

  const grupos = new Map<string, T[]>();
  for (const tarjeta of tarjetas) {
    const clave =
      modo === "presupuesto"
        ? `ppto-${tarjeta.id_presupuesto ?? "sin"}`
        : `trato-${tarjeta.id_trato ?? "sin"}`;
    const lista = grupos.get(clave) ?? [];
    lista.push(tarjeta);
    grupos.set(clave, lista);
  }

  return [...grupos.entries()].map(([clave, lista]) => {
    const primero = lista[0];
    const piezas = lista.flatMap((ecc) => ecc.osis.map((osi) => ({ ecc, osi, reqs: osi.reqs })));
    const nivel = peor_nivel(piezas.flatMap((pieza) => pieza.reqs));
    if (modo === "presupuesto") {
      return {
        clave,
        titulo: primero.nro_presupuesto ? `Presupuesto ${primero.nro_presupuesto}` : "Sin presupuesto",
        detalle: `${lista.length} ECC`,
        nivel,
        rotulo_total: "Total de las ECC",
        total: suma_totales(lista),
        piezas,
      };
    }
    return {
      clave,
      titulo: primero.id_trato ? `Trato ${primero.id_trato}` : "Sin trato",
      detalle: primero.osis[0]?.empresa || `${lista.length} ECC`,
      nivel,
      rotulo_total: "Total de las ECC",
      total: suma_totales(lista),
      piezas,
    };
  });
}
