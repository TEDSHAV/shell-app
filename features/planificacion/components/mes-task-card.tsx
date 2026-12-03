"use client";

import { PlanAssigneeStack } from "./plan-assignee-chip";
import { OrigenBadge } from "./origen-badge";
import { etiqueta_fecha } from "../lib/mes-board";
import { people_on_tarea } from "../lib/people";
import { kanban_column_of_tarea } from "../lib/plan-kanban";
import type { PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

const ESTADO: Record<
  string,
  { punto: string; titulo: string; etiqueta: string }
> = {
  todo: {
    punto: "bg-slate-300",
    titulo: "text-slate-900",
    etiqueta: "Planificado",
  },
  progress: {
    punto: "bg-amber-400",
    titulo: "text-slate-900",
    etiqueta: "En proceso",
  },
  done: {
    punto: "bg-emerald-500",
    titulo: "text-slate-400 line-through",
    etiqueta: "Completado",
  },
};

export function MesTaskCard({
  tarea,
  show_objetivo = false,
  on_open,
  on_unlink,
}: {
  tarea: PlanTarea;
  show_objetivo?: boolean;
  on_open: () => void;
  on_unlink?: () => void;
}) {
  const estado = ESTADO[kanban_column_of_tarea(tarea)] ?? ESTADO.todo;
  const people = people_on_tarea(tarea);

  return (
    <article className="rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <button type="button" onClick={on_open} className="w-full p-3 text-left">
        <div className="flex items-start gap-2">
          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", estado.punto)} />
          <span className="min-w-0 flex-1">
            {show_objetivo && tarea.objetivo_titulo ? (
              <span className="mb-0.5 block truncate text-[11px] font-semibold text-violet-700">
                {tarea.objetivo_titulo}
              </span>
            ) : null}
            <span className={cn("block text-sm font-semibold leading-snug", estado.titulo)}>
              {tarea.titulo}
            </span>
          </span>
        </div>
        <span className="mt-2 flex items-center justify-between gap-2 pl-4">
          <span className="flex min-w-0 items-center gap-1.5">
            <OrigenBadge origen={tarea.origen} />
            <span className="truncate text-[11px] text-slate-400">
              {etiqueta_fecha(tarea)}
            </span>
          </span>
          {people.length > 0 ? (
            <PlanAssigneeStack people={people} max={3} />
          ) : (
            <span className="text-[11px] text-slate-300">Sin asignar</span>
          )}
        </span>
      </button>
      {on_unlink ? (
        <button
          type="button"
          onClick={on_unlink}
          className="px-3 pb-2 text-[11px] font-semibold text-slate-400 hover:text-violet-700"
        >
          Pasar a Plus
        </button>
      ) : null}
    </article>
  );
}
