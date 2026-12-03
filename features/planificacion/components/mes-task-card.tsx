"use client";

import { useRef } from "react";
import { etiqueta_fecha } from "../lib/mes-board";
import { people_on_tarea } from "../lib/people";
import { kanban_column_of_tarea, PLAN_TAREA_DRAG_MIME } from "../lib/plan-kanban";
import { AVATAR_COLORS } from "../lib/display";
import type { PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

const ESTADO: Record<string, { punto: string; titulo: string; etiqueta: string; pill: string }> = {
  todo: {
    punto: "bg-slate-300",
    titulo: "text-slate-900",
    etiqueta: "Planificado",
    pill: "bg-slate-100 text-slate-600",
  },
  progress: {
    punto: "bg-amber-400",
    titulo: "text-slate-900",
    etiqueta: "En proceso",
    pill: "bg-amber-50 text-amber-800",
  },
  done: {
    punto: "bg-emerald-500",
    titulo: "text-slate-400 line-through",
    etiqueta: "Completado",
    pill: "bg-emerald-50 text-emerald-800",
  },
};

export function MesTaskCard({
  tarea,
  show_objetivo = false,
  dragging = false,
  on_open,
  on_unlink,
  on_drag_start,
  on_drag_end,
}: {
  tarea: PlanTarea;
  show_objetivo?: boolean;
  dragging?: boolean;
  on_open: () => void;
  on_unlink?: () => void;
  on_drag_start?: () => void;
  on_drag_end?: () => void;
}) {
  const estado = ESTADO[kanban_column_of_tarea(tarea)] ?? ESTADO.todo;
  const people = people_on_tarea(tarea);
  const resumen = resumen_tarea(tarea.descripcion);
  const moved = useRef(false);

  return (
    <article
      draggable={Boolean(on_drag_start)}
      onDragStart={(event) => {
        if (!on_drag_start) return;
        moved.current = false;
        event.dataTransfer.setData(PLAN_TAREA_DRAG_MIME, String(tarea.id));
        event.dataTransfer.setData("text/plain", String(tarea.id));
        event.dataTransfer.effectAllowed = "move";
        on_drag_start();
      }}
      onDrag={(event) => {
        if (event.clientX !== 0 || event.clientY !== 0) moved.current = true;
      }}
      onDragEnd={() => {
        on_drag_end?.();
        window.setTimeout(() => {
          moved.current = false;
        }, 0);
      }}
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md",
        on_drag_start && "cursor-grab active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      <button
        type="button"
        onClick={() => {
          if (moved.current) return;
          on_open();
        }}
        className="flex w-full flex-col gap-2.5 p-3.5 text-left"
      >
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold", estado.pill)}>
            <span className={cn("h-1.5 w-1.5 rounded-full", estado.punto)} />
            {estado.etiqueta}
          </span>
          <span className="text-xs text-slate-400">{etiqueta_fecha(tarea)}</span>
        </span>
        {show_objetivo && tarea.objetivo_titulo ? (
          <span className="text-xs font-semibold text-violet-700">{tarea.objetivo_titulo}</span>
        ) : null}
        <span className={cn("text-[15px] font-semibold leading-snug", estado.titulo)}>
          {tarea.titulo}
        </span>
        {resumen ? (
          <span className="line-clamp-3 text-xs leading-relaxed text-slate-500">{resumen}</span>
        ) : null}
        {people.length > 0 ? (
          <span className="flex flex-col gap-1">
            {people.map((person) => (
              <span key={person.usuario_id} className="inline-flex items-center gap-1.5">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
                    AVATAR_COLORS[person.usuario_id % AVATAR_COLORS.length],
                  )}
                >
                  {person.initials}
                </span>
                <span className="text-xs font-medium text-slate-700">{person.nombre}</span>
              </span>
            ))}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Sin asignar</span>
        )}
      </button>
      {on_unlink ? (
        <button
          type="button"
          onClick={on_unlink}
          className="px-3.5 pb-3 text-xs font-semibold text-slate-400 hover:text-violet-700"
        >
          Pasar a Plus
        </button>
      ) : null}
    </article>
  );
}

function resumen_tarea(descripcion: string | null): string {
  if (!descripcion) return "";
  return descripcion
    .replace(/^\s*[-*]\s+\[[ xX]\]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
