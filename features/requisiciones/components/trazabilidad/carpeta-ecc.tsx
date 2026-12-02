import { useEffect, useState } from "react";
import { Folder, FolderOpen } from "lucide-react";

import type { EccTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

import { ArchivoDoc, Flecha, Marco } from "./archivo-doc";
import { ComparativaOsi } from "./comparativa-osi";
import { tono_nivel, usd } from "./formato";

/** Carpeta de una ECC: total arriba, documentos en fila y cada OSI adentro. */
export function CarpetaEcc({ tarjeta, abierta }: { tarjeta: EccTrazaVista; abierta: boolean }) {
  const [abierta_local, set_abierta] = useState(abierta);
  useEffect(() => {
    set_abierta(abierta);
  }, [abierta]);
  const empresas = [...new Set(tarjeta.osis.map((osi) => osi.empresa).filter(Boolean))];
  const servicios = [...new Set(tarjeta.osis.map((osi) => osi.servicio).filter(Boolean))];
  const quien = empresas[0] || servicios[0] || "Sin empresa";

  return (
    <details
      open={abierta_local}
      onToggle={(event) => set_abierta(event.currentTarget.open)}
      className="group overflow-hidden rounded-xl border border-amber-300 bg-gradient-to-br from-amber-100/80 via-amber-50/50 to-white shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-200/70">
          <Folder className="h-6 w-6 text-amber-800 group-open:hidden" aria-hidden />
          <FolderOpen className="hidden h-6 w-6 text-amber-800 group-open:block" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-amber-950">ECC {tarjeta.nro_ecc}</span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${tono_nivel(tarjeta.nivel)}`}>
              {NIVEL_SALUD_LABEL[tarjeta.nivel]}
            </span>
            <span className="text-xs text-amber-900/70">
              {tarjeta.osis.length} OSI{tarjeta.osis.length === 1 ? "" : "s"}
            </span>
          </span>
          <span className="mt-1 block truncate text-sm text-slate-700">{quien}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-amber-900/70">Total ECC</span>
          <span className="block text-lg font-bold tabular-nums text-amber-950">{usd(tarjeta.total)}</span>
        </span>
      </summary>

      <div className="space-y-3 border-t border-amber-200/80 px-4 py-4">
        <Marco>
          <ArchivoDoc
            tipo="Presupuesto"
            codigo={tarjeta.nro_presupuesto ? `#${tarjeta.nro_presupuesto}` : "Sin nro."}
            monto={null}
            linea="De aquí sale la ECC"
            href={tarjeta.href_presupuesto}
            tono="border-violet-200 bg-violet-50"
          />
          <Flecha />
          <ArchivoDoc
            tipo="ECC"
            codigo={`#${tarjeta.nro_ecc}`}
            monto={usd(tarjeta.total)}
            linea={`Utilidad ${usd(tarjeta.utilidad)} · Gasto admin. ${usd(tarjeta.gadmin)}`}
            href={tarjeta.href_ecc}
            tono="border-amber-300 bg-amber-50"
          />
          <Flecha />
          <ArchivoDoc
            tipo="OSI"
            codigo={tarjeta.osis.length === 1 ? tarjeta.osis[0].nro_osi : `${tarjeta.osis.length} OSI`}
            monto={null}
            linea={servicios[0] || "Servicios de esta ECC"}
            href={tarjeta.osis.length === 1 ? tarjeta.osis[0].href_osi : null}
            tono="border-sky-200 bg-sky-50"
          />
        </Marco>

        <div className="grid gap-2 sm:grid-cols-4">
          <Dato etiqueta="Total" valor={usd(tarjeta.total)} />
          <Dato etiqueta="Costos directos" valor={usd(tarjeta.costos_directos)} />
          <Dato etiqueta="Utilidad" valor={usd(tarjeta.utilidad)} />
          <Dato etiqueta="Gasto admin." valor={usd(tarjeta.gadmin)} />
        </div>

        {tarjeta.osis.map((osi) => (
          <ComparativaOsi
            key={osi.id_osi}
            osi={osi}
            total_ecc={tarjeta.total}
            costos_ecc={tarjeta.costos_directos}
            utilidad_ecc={tarjeta.utilidad}
            gadmin_ecc={tarjeta.gadmin}
          />
        ))}
      </div>
    </details>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-lg border border-amber-200/80 bg-white px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{etiqueta}</p>
      <p className="text-sm font-bold tabular-nums text-slate-900">{valor}</p>
    </div>
  );
}
