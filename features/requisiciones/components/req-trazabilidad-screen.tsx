"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import type { EccTrazaVista, TrazabilidadVista } from "@/features/requisiciones/actions/req-trazabilidad";
import {
  carpetas_trazabilidad,
  type ModoCarpeta,
  type NivelSalud,
} from "@/features/requisiciones/lib/req-trazabilidad";

import { CarpetaTraza } from "./trazabilidad/carpeta-ecc";
import { nombre_nivel, tono_nivel, usd } from "./trazabilidad/formato";

const NIVELES: NivelSalud[] = [3, 2, 1, 0];
const MODOS: Array<{ id: ModoCarpeta; label: string }> = [
  { id: "trato", label: "Trato" },
  { id: "presupuesto", label: "Presupuesto" },
  { id: "ecc", label: "ECC" },
  { id: "osi", label: "OSI" },
  { id: "requisicion", label: "Requisición" },
];

function texto(tarjeta: EccTrazaVista): string {
  return [
    tarjeta.nro_ecc,
    tarjeta.nro_presupuesto,
    ...tarjeta.osis.flatMap((osi) => [
      osi.nro_osi,
      osi.servicio,
      osi.empresa,
      String(tarjeta.id_trato ?? ""),
      ...osi.reqs.map((req) => `${req.id} ${req.solicitante}`),
    ]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function ReqTrazabilidadScreen({
  data,
  initialModo = "ecc",
}: {
  data: TrazabilidadVista;
  initialModo?: ModoCarpeta;
}) {
  const [busca, setBusca] = useState("");
  const [solo_ultimo, setSoloUltimo] = useState(false);
  const [modo, setModo] = useState<ModoCarpeta>(initialModo);
  const q = busca.trim().toLowerCase();

  const tarjetas = useMemo(() => {
    return data.tarjetas.filter((tarjeta) => {
      if (solo_ultimo && !tarjeta.tiene_ultimo_nivel) return false;
      if (q && !texto(tarjeta).includes(q)) return false;
      return true;
    });
  }, [data.tarjetas, q, solo_ultimo]);

  const carpetas = useMemo(() => carpetas_trazabilidad(tarjetas, modo), [tarjetas, modo]);
  const total = data.tarjetas.reduce((sum, tarjeta) => sum + Number(tarjeta.total ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {NIVELES.map((nivel) => (
          <span key={nivel} className={`rounded-full border px-3 py-1 text-xs font-semibold ${tono_nivel(nivel)}`}>
            {nombre_nivel(nivel)}: {data.conteo[nivel]}
          </span>
        ))}
      </div>
      <p className="max-w-3xl text-sm text-slate-600">
        N3 es utilidad sana. El nivel baja cuando la requisición se come ese margen. N0 es el último: ya no queda utilidad.
      </p>

      <div className="grid gap-2 sm:grid-cols-3">
        <Resumen etiqueta="Carpetas" valor={String(carpetas.length)} />
        <Resumen etiqueta="Total de las ECC" valor={usd(total)} />
        <Resumen etiqueta="Requisiciones en N0" valor={String(data.conteo[0])} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Agrupar carpetas">
          {MODOS.map((opcion) => (
            <button
              key={opcion.id}
              type="button"
              onClick={() => setModo(opcion.id)}
              className={`h-10 rounded-lg px-3 text-sm font-semibold ${
                modo === opcion.id
                  ? "bg-amber-800 text-white"
                  : "bg-white text-slate-700 ring-1 ring-slate-200"
              }`}
            >
              {opcion.label}
            </button>
          ))}
        </div>
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="ECC, presupuesto, OSI, empresa o quien pidió"
            aria-label="Buscar carpeta"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-sm outline-none focus:border-slate-500"
          />
        </label>
        <button
          type="button"
          onClick={() => setSoloUltimo((prev) => !prev)}
          className={`h-10 rounded-lg px-3 text-sm font-semibold ${
            solo_ultimo ? "bg-rose-700 text-white" : "bg-white text-rose-800 ring-1 ring-rose-200"
          }`}
        >
          {solo_ultimo ? "Viendo solo N0" : "Solo último nivel"}
        </button>
      </div>

      {data.error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{data.error}</p>
      ) : null}

      {carpetas.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600">
          No hay carpetas para esta búsqueda.
        </p>
      ) : (
        <div className="space-y-3">
          {carpetas.map((carpeta, index) => (
            <CarpetaTraza key={carpeta.clave} carpeta={carpeta} abierta={!q && index === 0} />
          ))}
        </div>
      )}
    </div>
  );
}

function Resumen({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{etiqueta}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{valor}</p>
    </div>
  );
}
