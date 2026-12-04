"use client";

import { MesTaskCard } from "./mes-task-card";
import type { PlanTarea } from "../lib/types";

export function MesPendientes({
  tareas,
  on_open,
}: {
  tareas: PlanTarea[];
  on_open: (tarea: PlanTarea) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        El plan de este mes todavía no está emitido. Aquí puedes ver las
        tareas pendientes, también las que nacieron de un ticket.
      </p>
      {tareas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-400">
          No hay tareas pendientes en este mes.
        </p>
      ) : (
        <ul className="space-y-2">
          {tareas.map((tarea) => (
            <li key={tarea.id}>
              <MesTaskCard
                tarea={tarea}
                show_objetivo
                on_open={() => on_open(tarea)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
