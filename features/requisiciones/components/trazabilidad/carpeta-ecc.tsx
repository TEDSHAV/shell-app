"use client";

import { useEffect, useState } from "react";
import { Folder, FolderOpen } from "lucide-react";

import type { EccTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import type { CarpetaTrazabilidad } from "@/features/requisiciones/lib/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

import { CadenaTraza } from "./cadena-traza";
import { ComparativaOsi } from "./comparativa-osi";
import { tono_nivel, usd } from "./formato";

/** Una carpeta del reporte. El contenido son las OSI de ese grupo. */
export function CarpetaTraza({
  carpeta,
  abierta,
}: {
  carpeta: CarpetaTrazabilidad<EccTrazaVista>;
  abierta: boolean;
}) {
  const [abierta_local, set_abierta] = useState(abierta);
  useEffect(() => {
    set_abierta(abierta);
  }, [abierta]);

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
            <span className="font-mono text-sm font-bold text-amber-950">{carpeta.titulo}</span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${tono_nivel(carpeta.nivel)}`}>
              {NIVEL_SALUD_LABEL[carpeta.nivel]}
            </span>
            <span className="text-xs text-amber-900/70">
              {carpeta.piezas.length} comparación{carpeta.piezas.length === 1 ? "" : "es"}
            </span>
          </span>
          <span className="mt-1 block truncate text-sm text-slate-700">{carpeta.detalle}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-amber-900/70">
            {carpeta.rotulo_total}
          </span>
          <span className="block text-lg font-bold tabular-nums text-amber-950">{usd(carpeta.total)}</span>
        </span>
      </summary>

      <div className="space-y-3 border-t border-amber-200/80 px-4 py-4">
        {carpeta.piezas.map((pieza) => (
          <ComparativaOsi
            key={`${pieza.osi.id_osi}-${pieza.reqs.map((req) => req.id).join("-")}`}
            osi={pieza.osi}
            ecc={pieza.ecc}
            reqs={pieza.reqs}
          />
        ))}
        <CadenaTraza piezas={carpeta.piezas} />
      </div>
    </details>
  );
}
