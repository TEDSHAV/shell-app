"use client";

import { useState } from "react";

import type { OsiTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import { ganancia_de_ecc, margenes_como_la_osi, margenes_de_requisicion, type MargenDocumento } from "@/features/requisiciones/lib/margenes-ecc";
import type { EccTraza, NivelSalud, ReqTraza } from "@/features/requisiciones/lib/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

import { tono_nivel, usd } from "./formato";

const COLUMNAS =
  "grid grid-cols-[minmax(6.5rem,1fr)_repeat(3,minmax(4.5rem,0.7fr))_repeat(2,minmax(4.5rem,0.65fr))_minmax(0,1.15fr)] items-center gap-x-2";

function queda_entre(ecc: number | null, osi: number, req: number): number {
  const base = Number(ecc ?? 0);
  return Math.round((base - osi + (osi - req)) * 100) / 100;
}

function firmado(value: number): string {
  const texto = usd(Math.abs(value));
  if (value < 0) return `− ${texto}`;
  if (value > 0) return `+ ${texto}`;
  return usd(0);
}

function Fila({
  nombre,
  ecc,
  osi,
  req,
  diferencia,
  ganancia,
  lectura,
  desglose,
}: {
  nombre: string;
  ecc: string;
  osi: string;
  req: string;
  diferencia: string;
  ganancia: string;
  lectura: string;
  desglose?: Array<{ titulo: string; req: string; diferencia: string; ganancia?: string }>;
}) {
  return (
    <>
      <div className={`${COLUMNAS} border-t border-slate-100 px-3 py-2.5`}>
        <span className="text-sm font-medium text-slate-800">{nombre}</span>
        <span className="text-right text-xs tabular-nums text-slate-700">{ecc}</span>
        <span className="text-right text-xs tabular-nums text-slate-800">{osi}</span>
        <span className="text-right text-xs font-semibold tabular-nums text-slate-950">{req}</span>
        <span className="text-right text-xs tabular-nums text-slate-700">{diferencia}</span>
        <span className="text-right text-xs font-semibold tabular-nums text-emerald-900">{ganancia}</span>
        <span className="text-right text-xs text-slate-500">{lectura}</span>
      </div>
      {desglose?.map((item) => (
        <div key={item.titulo} className={`${COLUMNAS} bg-slate-50 px-3 py-1.5`}>
          <span className="pl-3 text-[11px] text-slate-500">{item.titulo}</span>
          <span />
          <span />
          <span className="text-right text-[11px] tabular-nums text-slate-700">{item.req}</span>
          <span className="text-right text-[11px] tabular-nums text-slate-500">{item.diferencia}</span>
          <span className="text-right text-[11px] tabular-nums text-slate-500">{item.ganancia ?? "—"}</span>
          <span />
        </div>
      ))}
    </>
  );
}

function positivo(value: number | null | undefined, respaldo: number | null | undefined): number {
  const propio = Number(value ?? 0);
  if (propio > 0) return propio;
  return Number(respaldo ?? 0);
}

function suma(
  reqs: ReqTraza[],
  campo: keyof Pick<ReqTraza, "cost_req" | "from_pool" | "from_gadmin">,
): number {
  const total = reqs
    .filter((req) => req.cuenta_en_cierre)
    .reduce((sum, req) => sum + req[campo], 0);
  return Math.round(total * 100) / 100;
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

function titulo_req(req: ReqTraza, varias: boolean): string {
  const sesion = req.sesion ?? (varias ? "Sin sesión" : null);
  const estado = req.cuenta_en_cierre ? NIVEL_SALUD_LABEL[req.nivel] : "Rechazada, no suma";
  return [`Req ${req.id}`, sesion, estado].filter(Boolean).join(" · ");
}

/** Tabla ECC vs OSI vs requisición. La diferencia es ECC − OSI + (OSI − requisición). */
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
  const [abiertas, setAbiertas] = useState(false);
  const orden = [...reqs].sort(
    (a, b) => (a.nro_sesion ?? 999) - (b.nro_sesion ?? 999) || a.id - b.id,
  );
  const vivas = orden.filter((req) => req.cuenta_en_cierre);
  const varias = vivas.length > 1;
  const pedido = suma(orden, "cost_req");
  const de_utilidad = suma(orden, "from_pool");
  const de_gadmin = suma(orden, "from_gadmin");
  const nivel_final = peor(orden);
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
  const ganado = ganancia_de_ecc({
    directos_ecc: Number(ecc.costos_directos ?? 0),
    directos_req: pedido,
    utilidad_ecc: Number(ecc.utilidad ?? 0),
    utilidad_usada: de_utilidad,
    gadmin_usado: de_gadmin,
  });
  const por_req = new Map<number, MargenDocumento>(
    orden.map((req) => [req.id, margenes_de_requisicion(de_osi, req.cost_req, osi.costo)]),
  );
  const abierto = varias && abiertas;
  const nota_suma = varias ? ` Suma de ${vivas.length} requisiciones.` : "";

  function partes(
    campo: keyof MargenDocumento,
  ): Array<{ titulo: string; req: string; diferencia: string }> | undefined {
    if (!abierto) return undefined;
    return orden.map((req) => {
      const margen = por_req.get(req.id);
      const monto = margen?.[campo] ?? 0;
      return {
        titulo: titulo_req(req, true),
        req: usd(monto),
        diferencia: req.cuenta_en_cierre ? firmado(-monto) : "No suma",
      };
    });
  }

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
        <div className={`${COLUMNAS} min-w-[52rem] bg-slate-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500`}>
          <span>Qué</span>
          <span className="text-right">ECC</span>
          <span className="text-right">OSI</span>
          <span className="text-right">
            {varias ? (
              <button
                type="button"
                onClick={() => setAbiertas((prev) => !prev)}
                className="font-semibold uppercase tracking-wide text-sky-800"
                aria-expanded={abiertas}
              >
                Requisición {abiertas ? "▴" : `▾ ${vivas.length}`}
              </button>
            ) : (
              "Requisición"
            )}
          </span>
          <span className="text-right">ECC − req</span>
          <span className="text-right">Ganancia</span>
          <span className="text-right">Cómo se lee</span>
        </div>
        <Fila
          nombre="Nivel"
          ecc={NIVEL_SALUD_LABEL[ecc.nivel]}
          osi={NIVEL_SALUD_LABEL[osi.nivel]}
          req={NIVEL_SALUD_LABEL[nivel_final]}
          diferencia="—"
          ganancia="—"
          lectura={
            osi.nivel === nivel_final
              ? lectura_final(nivel_final, de_utilidad)
              : `La OSI se guardó en ${NIVEL_SALUD_LABEL[osi.nivel]}. El pedido quedó en ${NIVEL_SALUD_LABEL[nivel_final]}.`
          }
          desglose={
            abierto
              ? orden.map((req) => ({
                  titulo: titulo_req(req, true),
                  req: NIVEL_SALUD_LABEL[req.nivel],
                  diferencia: "—",
                }))
              : undefined
          }
        />
        <Fila
          nombre="Costos directos"
          ecc={usd(ecc.costos_directos)}
          osi={usd(de_osi.directos)}
          req={usd(de_req.directos)}
          diferencia={firmado(queda_entre(ecc.costos_directos, de_osi.directos, de_req.directos))}
          ganancia={firmado(ganado.directos)}
          lectura={`ECC menos lo pedido en costos directos.${nota_suma}`}
          desglose={partes("directos")}
        />
        <Fila
          nombre="Impuestos"
          ecc={usd(ecc.impuestos)}
          osi={usd(de_osi.impuestos)}
          req={usd(de_req.impuestos)}
          diferencia={firmado(queda_entre(ecc.impuestos, de_osi.impuestos, de_req.impuestos))}
          ganancia="—"
          lectura="El impuesto no es ganancia"
          desglose={partes("impuestos")}
        />
        <Fila
          nombre="Utilidad"
          ecc={usd(ecc.utilidad)}
          osi={usd(de_osi.utilidad)}
          req={usd(de_req.utilidad)}
          diferencia={firmado(queda_entre(ecc.utilidad, de_osi.utilidad, de_req.utilidad))}
          ganancia={firmado(ganado.utilidad)}
          lectura={
            de_utilidad <= 0
              ? "No se usó utilidad. Queda disponible toda la de la ECC"
              : `Se usaron ${usd(de_utilidad)} de utilidad. Quedan ${usd(ganado.utilidad)}`
          }
          desglose={partes("utilidad")}
        />
        <Fila
          nombre="Gasto admin."
          ecc={usd(ecc.gadmin)}
          osi={usd(de_osi.gadmin)}
          req={usd(de_req.gadmin)}
          diferencia={firmado(queda_entre(ecc.gadmin, de_osi.gadmin, de_req.gadmin))}
          ganancia={firmado(ganado.gadmin)}
          lectura={
            de_gadmin <= 0
              ? "No se usó gasto admin. No suma ganancia"
              : `Se usaron ${usd(de_gadmin)}. Eso es pérdida y se resta de la ganancia`
          }
          desglose={partes("gadmin")}
        />
        <Fila
          nombre="Total"
          ecc={usd(total_ecc)}
          osi={usd(de_osi.total)}
          req={usd(de_req.total)}
          diferencia={firmado(queda_entre(total_ecc, de_osi.total, de_req.total))}
          ganancia={firmado(ganado.total)}
          lectura="Costos directos no pedidos, más la utilidad que quedó, menos el gasto admin que se usó"
          desglose={partes("total")}
        />
      </div>
      <p className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${tono_nivel(nivel_final)}`}>
        Así quedó: {NIVEL_SALUD_LABEL[nivel_final]}
      </p>
    </section>
  );
}
