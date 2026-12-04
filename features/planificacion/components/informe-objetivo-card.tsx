"use client";

import { OrigenBadge } from "./origen-badge";
import { ObjetivoDescripcion } from "./objetivo-descripcion";
import { ObjetivoVersionBadge } from "./objetivo-version-badge";
import { PlanAssigneeStack } from "./plan-assignee-chip";
import { format_month_label } from "../lib/plan-month";
import { parse_descripcion } from "../lib/tarea-descripcion";
import type { PlanObjetivoCover, PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

export function InformeObjetivoCard({
  objetivo,
  on_open,
}: {
  objetivo: PlanObjetivoCover;
  on_open: (tarea: PlanTarea) => void;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-sm">
      <header className="border-b border-violet-100 bg-violet-50/80 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">
              Objetivo
            </p>
            <h3 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">
              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-violet-600 px-1.5 text-xs font-bold tabular-nums text-white">
                {objetivo.orden}
              </span>
              {objetivo.titulo}
              <ObjetivoVersionBadge objetivo={objetivo} />
            </h3>
            <p className="mt-1 text-xs text-violet-700/70">
              {format_month_label(objetivo.fecha_inicio.slice(0, 7))}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="text-2xl font-bold tabular-nums text-violet-950">
              {objetivo.avance}%
            </span>
            <PlanAssigneeStack people={objetivo.responsables} max={4} />
          </div>
        </div>
        {objetivo.descripcion ? (
          <div className="mt-3 rounded-xl border border-violet-100 bg-white/80 px-4 py-3">
            <ObjetivoDescripcion text={objetivo.descripcion} />
          </div>
        ) : null}
      </header>
      <div className="bg-slate-50/80 px-4 py-4">
        <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Tareas
        </p>
        {objetivo.tareas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-400">
            Sin tareas colgadas.
          </p>
        ) : (
          <ul className="space-y-2">
            {objetivo.tareas.map((tarea) => (
              <li
                key={tarea.id}
                className="rounded-xl border border-slate-200 border-l-4 border-l-slate-300 bg-white px-3 py-2.5"
              >
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                  onClick={() => on_open(tarea)}
                >
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Tarea
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-medium text-slate-800">
                    {tarea.titulo}
                  </span>
                  <OrigenBadge origen={tarea.origen} />
                  <span className="text-xs font-semibold tabular-nums text-slate-500">
                    {tarea.avance}%
                  </span>
                </button>
                <TareaDetalle text={tarea.descripcion} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function TareaDetalle({ text }: { text: string | null }) {
  if (!text?.trim()) return null;
  const blocks = parse_descripcion(text);
  return (
    <div className="space-y-1.5 px-1 pb-1 pt-1 text-[13px] leading-relaxed text-slate-500">
      {blocks.map((block, index) =>
        block.kind === "text" ? (
          block.text.trim() ? (
            <p key={`t-${index}`} className="whitespace-pre-wrap break-words">
              {block.text}
            </p>
          ) : null
        ) : (
          <p
            key={`c-${index}`}
            className={cn(
              "flex gap-2 whitespace-pre-wrap break-words",
              block.done && "text-slate-400 line-through",
            )}
          >
            <span className="mt-0.5 shrink-0 text-[11px]">
              {block.done ? "✓" : "○"}
            </span>
            <span>{block.texto}</span>
          </p>
        ),
      )}
    </div>
  );
}
