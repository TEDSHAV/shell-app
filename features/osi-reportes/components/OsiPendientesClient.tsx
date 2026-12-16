"use client";

import "./osi-reportes-styles.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { CategoriaPendiente, PendientesControlPayload } from "../types";

const CATEGORIAS: Array<{
  id: CategoriaPendiente;
  label: string;
  desc: string;
  border: string;
  ring: string;
  badge: string;
  spot: string;
}> = [
  {
    id: "pen",
    label: "Borradores PEN-",
    desc: "Sin oficializar",
    border: "border-l-slate-400",
    ring: "border-slate-500 ring-slate-300",
    badge: "bg-slate-200 text-slate-700",
    spot: "osi-spot-sha",
  },
  {
    id: "vencida",
    label: "Vencidas sin ejecutar",
    desc: "Fecha pasada sin cierre",
    border: "border-l-rose-500",
    ring: "border-rose-500 ring-rose-200",
    badge: "bg-rose-100 text-rose-800",
    spot: "osi-spot-sha",
  },
  {
    id: "firma",
    label: "Firmas pendientes",
    desc: "Admin / Dirección / Calidad",
    border: "border-l-amber-500",
    ring: "border-amber-500 ring-amber-200",
    badge: "bg-amber-100 text-amber-900",
    spot: "osi-spot-sha",
  },
  {
    id: "ecc",
    label: "Impacto ECC pendiente",
    desc: "Diferencia por resolver",
    border: "border-l-violet-500",
    ring: "border-violet-500 ring-violet-200",
    badge: "bg-violet-100 text-violet-800",
    spot: "osi-spot-cap",
  },
  {
    id: "sin_tipo",
    label: "Sin tipo de servicio",
    desc: "Requiere clasificación",
    border: "border-l-sky-500",
    ring: "border-sky-500 ring-sky-200",
    badge: "bg-sky-100 text-sky-800",
    spot: "osi-spot-st",
  },
];

export function OsiPendientesClient({ data }: { data: PendientesControlPayload }) {
  const [filter, setFilter] = useState<CategoriaPendiente | "">("");

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const card = (e.target as HTMLElement | null)?.closest(".osi-spotlight") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  const filtered = filter ? data.items.filter((p) => p.categoria === filter) : data.items;
  const activeCat = CATEGORIAS.find((c) => c.id === filter);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Pendientes y Control Administrativo
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Haz clic en cualquier KPI para filtrar la tabla por ese tipo de alerta
          </p>
        </div>
        <Link
          href="/consulta-osi/reportes"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a Métricas
        </Link>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {CATEGORIAS.map((cat) => {
          const active = filter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(active ? "" : cat.id)}
              className={`osi-spotlight ${cat.spot} cursor-pointer rounded-2xl border border-l-4 bg-white p-4 text-left shadow-sm transition ${cat.border} ${
                active ? `${cat.ring} ring-2` : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-medium text-slate-600">{cat.label}</p>
                {active && (
                  <span className="text-[10px] font-bold uppercase text-sky-700">Activo</span>
                )}
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                {data.conteo[cat.id]}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{cat.desc}</p>
            </button>
          );
        })}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-xs">
          <span className="font-semibold text-slate-700">
            {activeCat
              ? `Filtrado por: ${activeCat.label} (${filtered.length})`
              : `Mostrando todas las alertas (${filtered.length})`}
          </span>
          {filter && (
            <button
              type="button"
              onClick={() => setFilter("")}
              className="font-semibold text-sky-700 hover:underline"
            >
              Ver todas
            </button>
          )}
        </div>

        <div className="max-h-[600px] overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">OSI</th>
                <th className="px-3 py-2.5 text-left">Tipo</th>
                <th className="px-3 py-2.5 text-left">Servicio / Empresa</th>
                <th className="px-3 py-2.5 text-left">Alerta</th>
                <th className="px-3 py-2.5 text-left">Fecha</th>
                <th className="px-4 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    Sin alertas pendientes para este criterio.
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => {
                  const badge =
                    CATEGORIAS.find((c) => c.id === item.categoria)?.badge ??
                    "bg-slate-100 text-slate-700";
                  return (
                    <tr key={`${item.id_osi}-${item.categoria}-${idx}`} className="osi-row-lift">
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-900">
                        {item.nro_osi}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-semibold ${
                            item.tipo === "CAP"
                              ? "bg-violet-50 text-violet-800"
                              : item.tipo === "ST"
                                ? "bg-sky-50 text-sky-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.tipo}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">{item.servicio}</p>
                        <p className="text-xs text-slate-500">
                          {item.empresa} · {item.ejecutivo}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge}`}>
                          {item.alerta}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-500 tabular-nums">
                        {item.fecha ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          href={`/consulta-osi?search=${encodeURIComponent(item.nro_osi)}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ver OSI
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
