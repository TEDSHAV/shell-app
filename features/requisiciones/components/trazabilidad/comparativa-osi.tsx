import Link from "next/link";

import type { OsiTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import type { NivelSalud } from "@/features/requisiciones/lib/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

import { ArchivoDoc, Flecha, Marco } from "./archivo-doc";
import { tono_nivel, usd } from "./formato";

const NIVELES: NivelSalud[] = [3, 2, 1, 0];

function Fila({
  nombre,
  ecc,
  usado,
  lectura,
}: {
  nombre: string;
  ecc: string;
  usado: string;
  lectura: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(5rem,0.8fr)_minmax(5rem,0.8fr)_minmax(0,1.1fr)] items-center gap-x-2 border-t border-slate-100 px-3 py-2.5">
      <span className="text-sm font-medium text-slate-800">{nombre}</span>
      <span className="text-right text-xs tabular-nums text-slate-700">{ecc}</span>
      <span className="text-right text-xs tabular-nums text-slate-900">{usado}</span>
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

/** Una OSI dentro de la carpeta: nivel, tabla ECC vs lo pedido, y las requisiciones. */
export function ComparativaOsi({
  osi,
  total_ecc,
  costos_ecc,
  utilidad_ecc,
  gadmin_ecc,
}: {
  osi: OsiTrazaVista;
  total_ecc: number | null;
  costos_ecc: number | null;
  utilidad_ecc: number | null;
  gadmin_ecc: number | null;
}) {
  const cierre = osi.cierre;
  return (
    <section className="rounded-xl border border-sky-200 bg-gradient-to-r from-sky-50/80 to-white p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-sky-950">
            OSI {osi.nro_osi}
            {osi.servicio ? <span className="font-normal text-slate-600"> · {osi.servicio}</span> : null}
          </p>
          <p className="text-xs text-slate-500">
            {osi.empresa || "Sin empresa"} · nivel de esta OSI: {NIVEL_SALUD_LABEL[osi.nivel]}
          </p>
        </div>
        <div className="flex gap-1">
          {NIVELES.map((nivel) => (
            <span
              key={nivel}
              className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                nivel === osi.nivel ? `${tono_nivel(nivel)} ring-2 ring-offset-1 ring-slate-400` : "border-slate-200 bg-white text-slate-400"
              }`}
            >
              N{nivel}
            </span>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(5rem,0.8fr)_minmax(5rem,0.8fr)_minmax(0,1.1fr)] gap-x-2 bg-slate-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          <span>Qué</span>
          <span className="text-right">En la ECC</span>
          <span className="text-right">Requisiciones</span>
          <span className="text-right">Cómo se lee</span>
        </div>
        <Fila nombre="Total" ecc={usd(total_ecc)} usado="—" lectura="Lo cotizado en la ECC" />
        <Fila nombre="Costos directos" ecc={usd(costos_ecc)} usado="—" lectura="Sin utilidad ni gasto admin." />
        <Fila
          nombre="Utilidad"
          ecc={usd(utilidad_ecc)}
          usado={usd(cierre.desde_utilidad)}
          lectura={queda(utilidad_ecc, cierre.desde_utilidad)}
        />
        <Fila
          nombre="Gasto admin."
          ecc={usd(gadmin_ecc)}
          usado={usd(cierre.desde_gadmin)}
          lectura={queda(gadmin_ecc, cierre.desde_gadmin)}
        />
        <Fila
          nombre="Ahorro ECC vs OSI"
          ecc="—"
          usado={usd(cierre.desde_diferencial)}
          lectura="Lo que se usó de ese ahorro"
        />
        <Fila
          nombre="Extra pedido"
          ecc="—"
          usado={usd(cierre.extra)}
          lectura={cierre.perdida > 0 ? `Pérdida ${usd(cierre.perdida)}` : "Todavía cabe en el margen"}
        />
      </div>

      <p className="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Requisiciones</p>
      <Marco>
        {osi.reqs.map((req, index) => (
          <div key={req.id} className="flex items-center">
            {index > 0 ? <Flecha /> : null}
            <ArchivoDoc
              tipo="Requisición"
              codigo={`#${req.id}`}
              monto={req.extra > 0 ? `Extra ${usd(req.extra)}` : usd(req.cost_req)}
              linea={`${req.solicitante} · ${NIVEL_SALUD_LABEL[req.nivel]}`}
              href={`/requisiciones/view/${req.id}`}
              tono={req.nivel === 0 ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white"}
            />
          </div>
        ))}
      </Marco>
      <ul className="mt-2 space-y-1">
        {osi.reqs.map((req) => (
          <li key={req.id} className="text-xs text-slate-600">
            <Link href={`/requisiciones/view/${req.id}`} className="font-semibold text-sky-800 underline">
              Req {req.id}
            </Link>
            {req.cuenta_en_cierre ? "" : " · rechazada, no suma"}
            {" · "}
            de la utilidad {usd(req.from_pool)}
            {" · "}del ahorro ECC vs OSI {usd(req.from_colchon)}
            {" · "}del gasto admin. {usd(req.from_gadmin)}
            {req.perdida > 0 ? ` · pérdida ${usd(req.perdida)}` : ""}
            {req.justificacion ? ` · ${req.justificacion}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
