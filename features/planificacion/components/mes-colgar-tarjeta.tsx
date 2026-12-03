"use client";

import { PLAN_TAREA_DRAG_MIME } from "../lib/plan-kanban";

export function MesColgarTarjeta({
  titulo,
  tarea_id,
  on_drag_start,
  on_drag_end,
}: {
  titulo: string;
  tarea_id: number;
  on_drag_start: () => void;
  on_drag_end: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-6">
      <article
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(PLAN_TAREA_DRAG_MIME, String(tarea_id));
          event.dataTransfer.setData("text/plain", String(tarea_id));
          event.dataTransfer.effectAllowed = "move";
          on_drag_start();
        }}
        onDragEnd={on_drag_end}
        className="pointer-events-auto w-full max-w-sm cursor-grab rounded-2xl border border-violet-200 bg-white p-3 shadow-xl active:cursor-grabbing"
      >
        <p className="text-xs font-semibold text-violet-700">
          Arrástrala a un objetivo o a Plus
        </p>
        <p className="mt-1 text-sm font-semibold leading-snug text-slate-900">
          {titulo}
        </p>
      </article>
    </div>
  );
}
