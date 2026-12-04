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
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-violet-100 px-1.5 text-xs font-bold tabular-nums text-violet-800">
              {objetivo.orden}
            </span>
            {objetivo.titulo}
            <ObjetivoVersionBadge objetivo={objetivo} />
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {format_month_label(objetivo.fecha_inicio.slice(0, 7))}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className="text-2xl font-bold tabular-nums">
            {objetivo.avance}%
          </span>
          <PlanAssigneeStack people={objetivo.responsables} max={4} />
        </div>
      </div>
      {objetivo.descripcion ? (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
          <ObjetivoDescripcion text={objetivo.descripcion} />
        </div>
      ) : null}
      {objetivo.tareas.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Sin tareas colgadas.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {objetivo.tareas.map((tarea) => (
            <li key={tarea.id} className="rounded-xl bg-slate-50/80 px-2 py-1.5">
              <button
                type="button"
                className="flex w-full flex-wrap items-center gap-2 rounded-lg px-1 py-1 text-left text-sm text-slate-700 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
                onClick={() => on_open(tarea)}
              >
                <span className="min-w-0 flex-1 font-medium">{tarea.titulo}</span>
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
