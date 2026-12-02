import type { OsiTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import type { EccTraza, NivelSalud, ReqTraza } from "@/features/requisiciones/lib/req-trazabilidad";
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

function queda(tope: number | null, usado: number): string {
  if (tope == null) return "Sin dato en la ECC";
  const resto = Math.round((tope - usado) * 100) / 100;
  if (resto >= 0) return `Quedan ${usd(resto)}`;
  return `Se pasó ${usd(Math.abs(resto))}`;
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
  ecc: Pick<EccTraza, "nivel" | "total" | "costos_directos" | "utilidad" | "gadmin">;
  reqs: ReqTraza[];
}) {
  const pedido = suma(reqs, "cost_req");
  const de_utilidad = suma(reqs, "from_pool");
  const de_gadmin = suma(reqs, "from_gadmin");
  const de_ahorro = suma(reqs, "from_colchon");
  const extra = suma(reqs, "extra");
  const perdida = suma(reqs, "perdida");
  const nivel_final = peor(reqs);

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
        <Fila nombre="Total" ecc={usd(ecc.total)} osi="—" req="—" lectura="Lo cotizado en la ECC" />
        <Fila
          nombre="Costos directos"
          ecc={usd(ecc.costos_directos)}
          osi={usd(osi.costo)}
          req={usd(pedido)}
          lectura="Traslado, honorarios, impresión e informe"
        />
        <Fila
          nombre="Utilidad"
          ecc={usd(ecc.utilidad)}
          osi="—"
          req={usd(de_utilidad)}
          lectura={queda(ecc.utilidad, de_utilidad)}
        />
        <Fila
          nombre="Gasto admin."
          ecc={usd(ecc.gadmin)}
          osi="—"
          req={usd(de_gadmin)}
          lectura={queda(ecc.gadmin, de_gadmin)}
        />
        <Fila
          nombre="Ahorro ECC vs OSI"
          ecc="—"
          osi="—"
          req={usd(de_ahorro)}
          lectura="Lo que la requisición usó de ese ahorro"
        />
        <Fila
          nombre="Extra pedido"
          ecc="—"
          osi="—"
          req={usd(extra)}
          lectura={
            perdida > 0
              ? `Pérdida ${usd(perdida)}`
              : extra > 0
                ? "Hay un extra sobre la OSI"
                : "No hay extra: el pedido está dentro de la OSI"
          }
        />
      </div>
      <p className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${tono_nivel(nivel_final)}`}>
        Así quedó: {NIVEL_SALUD_LABEL[nivel_final]}
      </p>
    </section>
  );
}
