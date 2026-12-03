"use client";

import { MesTaskCard } from "./mes-task-card";
import { filtrar_tareas } from "../lib/mes-board";
import type { PlanObjetivoCover, PlanTarea } from "../lib/types";

export function MesLista({
  objetivos,
  sueltas,
  assignee_ids,
  can_write,
  on_open,
  on_unlink,
}: {
  objetivos: PlanObjetivoCover[];
  sueltas: PlanTarea[];
  assignee_ids: number[];
  can_write: boolean;
  on_open: (tarea: PlanTarea) => void;
  on_unlink: (tarea: PlanTarea) => void;
}) {
  const groups = [
    ...objetivos.map((item) => ({
      key: `obj-${item.id}`,
      title: `${item.orden} · ${item.titulo}`,
      tareas: filtrar_tareas(item.tareas, assignee_ids),
    })),
    {
      key: "plus",
      title: "Plus",
      tareas: filtrar_tareas(sueltas, assignee_ids),
    },
  ].filter((group) => group.tareas.length > 0);

  if (groups.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-400">
        Nada coincide con el filtro.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.key} className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-slate-800">{group.title}</h2>
          <div className="grid gap-2">
            {group.tareas.map((tarea) => (
              <MesTaskCard
                key={tarea.id}
                tarea={tarea}
                on_open={() => on_open(tarea)}
                on_unlink={
                  can_write && tarea.objetivo_id
                    ? () => on_unlink(tarea)
                    : undefined
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
