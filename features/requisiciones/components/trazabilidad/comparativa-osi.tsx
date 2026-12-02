import type { OsiTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import type { EccTraza, NivelSalud, ReqTraza } from "@/features/requisiciones/lib/req-trazabilidad";
import { margenes_como_la_osi, margenes_de_requisicion } from "@/features/requisiciones/lib/margenes-ecc";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

import { tono_nivel, usd } from "./formato";

const COLUMNAS =
  "grid grid-cols-[minmax(7rem,1.2fr)_repeat(3,minmax(5.5rem,0.8fr))_minmax(0,1.2fr)] items-center gap-x-2";

function Fila({
  nombre,
  ecc,
  osi,
  req,
  lectura,
}: {
  nombre: string;
  ecc: string;
  osi: string;
  req: string;
  lectura: string;
}) {
  return (
    <div className={`${COLUMNAS} border-t border-slate-100 px-3 py-2.5`}>
      <span className="text-sm font-medium text-slate-800">{nombre}</span>
      <span className="text-right text-xs tabular-nums text-slate-700">{ecc}</span>
      <span className="text-right text-xs tabular-nums text-slate-800">{osi}</span>
      <span className="text-right text-xs font-semibold tabular-nums text-slate-950">{req}</span>
      <span className="text-right text-xs text-slate-500">{lectura}</span>
    </div>
  );
}

function positivo(value: number | null | undefined, respaldo: number | null | undefined): number {
  const propio = Number(value ?? 0);
  if (propio > 0) return propio;
  return Number(respaldo ?? 0);
}

function suma(
  reqs: ReqTraza[],
  campo: keyof Pick<ReqTraza, "cost_req" | "from_pool" | "from_gadmin" | "from_colchon" | "extra" | "perdida">,
): number {
  const total = reqs
    .filter((req) => req.cuenta_en_cierre)
    .reduce((sum, req) => sum + req[campo], 0);
  return Math.round(total * 100) / 100;
}

function niveles_req(reqs: ReqTraza[]): string {
  const vivos = reqs.filter((req) => req.cuenta_en_cierre);
  const lista = vivos.length > 0 ? vivos : reqs;
  if (lista.length === 1) return NIVEL_SALUD_LABEL[lista[0].nivel];
  return lista
    .map((req) => `Req ${req.id} ${req.sesion ?? "Sin sesión"} ${NIVEL_SALUD_LABEL[req.nivel]}`)
    .join(" · ");
}

function peor(reqs: ReqTraza[]): NivelSalud {
  const vivos = reqs.filter((req) => req.cuenta_en_cierre);
  const lista = vivos.length > 0 ? vivos : reqs;
  if (lista.length === 0) return 3;
  return Math.min(...lista.map((req) => req.nivel)) as NivelSalud;
}

function lectura_final(nivel: NivelSalud, consumio_utilidad: number): string {
  if (nivel === 3 && consumio_utilidad <= 0) return "El pedido cabe en la OSI. No se usó utilidad.";
  if (nivel === 0) return "Así quedó: ya no hay utilidad.";
  return "Así quedó: la requisición empezó a usar el margen.";
}

/** Tabla ECC vs OSI vs requisición, con el nivel de cada una y el cierre. */
export function ComparativaOsi({
  osi,
  ecc,
  reqs,
}: {
  osi: OsiTrazaVista;
  ecc: Pick<
    EccTraza,
    "nivel" | "total" | "costos_directos" | "utilidad" | "gadmin" | "impuestos" | "horas" | "dias" | "is_st"
  >;
  reqs: ReqTraza[];
}) {
  const pedido = suma(reqs, "cost_req");
  const de_utilidad = suma(reqs, "from_pool");
  const nivel_final = peor(reqs);
  const de_osi = margenes_como_la_osi({
    is_st: osi.is_st || ecc.is_st,
    horas_ecc: Number(ecc.horas ?? 0),
    horas_osi: positivo(osi.horas, ecc.horas),
    dias_ecc: Number(ecc.dias ?? 0),
    dias_osi: positivo(osi.dias, ecc.dias),
    directos_ecc: Number(ecc.costos_directos ?? 0),
    directos_osi: osi.costo,
    gadmin_ecc: Number(ecc.gadmin ?? 0),
    utilidad_ecc: Number(ecc.utilidad ?? 0),
    impuestos_ecc: Number(ecc.impuestos ?? 0),
  });
  const de_req = margenes_de_requisicion(de_osi, pedido, osi.costo);
  const total_ecc =
    ecc.total ??
    Math.round(
      (Number(ecc.costos_directos ?? 0) +
        Number(ecc.impuestos ?? 0) +
        Number(ecc.utilidad ?? 0) +
        Number(ecc.gadmin ?? 0)) *
        100,
    ) / 100;

  return (
    <section className="rounded-xl border border-sky-200 bg-gradient-to-r from-sky-50/80 to-white p-3">
      <div className="mb-3">
        <p className="text-sm font-semibold text-sky-950">
          OSI {osi.nro_osi}
          {osi.servicio ? <span className="font-normal text-slate-600"> · {osi.servicio}</span> : null}
        </p>
        <p className="text-xs text-slate-500">{osi.empresa || "Sin empresa"}</p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className={`${COLUMNAS} min-w-[40rem] bg-slate-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500`}>
          <span>Qué</span>
          <span className="text-right">ECC</span>
          <span className="text-right">OSI</span>
          <span className="text-right">Requisición</span>
          <span className="text-right">Cómo se lee</span>
        </div>
        <Fila
          nombre="Nivel"
          ecc={NIVEL_SALUD_LABEL[ecc.nivel]}
          osi={NIVEL_SALUD_LABEL[osi.nivel]}
          req={niveles_req(reqs)}
          lectura={
            osi.nivel === nivel_final
              ? lectura_final(nivel_final, de_utilidad)
              : `La OSI se guardó en ${NIVEL_SALUD_LABEL[osi.nivel]}. El pedido quedó en ${NIVEL_SALUD_LABEL[nivel_final]}.`
          }
        />
        <Fila
          nombre="Nivel"
          ecc={NIVEL_SALUD_LABEL[ecc.nivel]}
          osi={NIVEL_SALUD_LABEL[osi.nivel]}
          req={niveles_req(reqs)}
          lectura={
            osi.nivel === nivel_final
              ? lectura_final(nivel_final, de_utilidad)
              : `La OSI se guardó en ${NIVEL_SALUD_LABEL[osi.nivel]}. El pedido quedó en ${NIVEL_SALUD_LABEL[nivel_final]}.`
          }
        />
        <Fila
          nombre="Costos directos"
          ecc={usd(ecc.costos_directos)}
          osi={usd(de_osi.directos)}
          req={usd(de_req.directos)}
          lectura="Traslado, honorarios, impresión e informe"
        />
        <Fila
          nombre="Impuestos"
          ecc={usd(ecc.impuestos)}
          osi={usd(de_osi.impuestos)}
          req={usd(de_req.impuestos)}
          lectura="La misma tasa de la ECC sobre directos, gasto admin y utilidad"
        />
        <Fila
          nombre="Utilidad"
          ecc={usd(ecc.utilidad)}
          osi={usd(de_osi.utilidad)}
          req={usd(de_req.utilidad)}
          lectura="La misma tasa de la ECC sobre los costos directos"
        />
        <Fila
          nombre="Gasto admin."
          ecc={usd(ecc.gadmin)}
          osi={usd(de_osi.gadmin)}
          req={usd(de_req.gadmin)}
          lectura="Sigue las horas, o los días si es servicio técnico. Si no cambian, queda igual"
        />
        <Fila
          nombre="Total"
          ecc={usd(total_ecc)}
          osi={usd(de_osi.total)}
          req={usd(de_req.total)}
          lectura="Directos + impuestos + utilidad + gasto admin. La requisición lleva su parte de la OSI"
        />
      </div>
      <p className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${tono_nivel(nivel_final)}`}>
        Así quedó: {NIVEL_SALUD_LABEL[nivel_final]}
      </p>
    </section>
  );
}
