"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { ObjetivoDescripcion } from "./objetivo-descripcion";
import type { PlanObjetivoCover } from "../lib/types";
import { cn } from "@/lib/utils";

export function MesObjetivosRail({
  objetivos,
  start,
  size,
  open,
  on_toggle,
  on_focus,
}: {
  objetivos: PlanObjetivoCover[];
  start: number;
  size: number;
  open: boolean;
  on_toggle: () => void;
  on_focus: (index: number) => void;
}) {
  if (!open) {
    return (
      <button
        type="button"
        onClick={on_toggle}
        className="flex h-10 items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm"
      >
        <PanelLeftOpen className="h-4 w-4" />
        Objetivos
      </button>
    );
  }

  return (
    <aside className="flex max-h-[42%] min-h-0 w-full shrink-0 flex-col lg:h-full lg:max-h-none lg:w-[300px]">
      <div className="flex shrink-0 items-center justify-between px-1 pb-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Objetivos del mes
        </p>
        <button
          type="button"
          onClick={on_toggle}
          className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
          aria-label="Ocultar objetivos"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
      {objetivos.map((item, index) => {
        const visible = index >= start && index < start + size;
        return (
          <article
            key={item.id}
            className={cn(
              "rounded-2xl border p-3 text-left shadow-sm",
              item.avance >= 100 ? "border-emerald-200 bg-emerald-50/80" : "bg-white",
              visible
                ? "border-violet-300 ring-2 ring-violet-100"
                : item.avance >= 100
                  ? "border-emerald-200"
                  : "border-slate-200",
            )}
          >
            <button
              type="button"
              onClick={() => on_focus(index)}
              className="flex w-full items-start gap-2 text-left"
            >
              <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 px-1.5 text-xs font-bold text-violet-800">
                {item.orden}
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-slate-900">
                {item.titulo}
              </span>
            </button>
            <span className="mt-2 flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className={cn(
                    "block h-full rounded-full",
                    item.avance >= 100 ? "bg-emerald-500" : "bg-violet-500",
                  )}
                  style={{ width: `${Math.min(100, item.avance)}%` }}
                />
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-slate-500">
                {item.avance}%
              </span>
            </span>
            {item.descripcion ? (
              <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-left">
                <ObjetivoDescripcion
                  text={item.descripcion}
                  className="text-[13px]"
                />
              </div>
            ) : null}
          </article>
        );
      })}
      </div>
    </aside>
  );
}
