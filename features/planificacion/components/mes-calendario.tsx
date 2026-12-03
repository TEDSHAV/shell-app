"use client";

import { celdas_del_mes, dia_de_tarea, filtrar_tareas } from "../lib/mes-board";
import { kanban_column_of_tarea } from "../lib/plan-kanban";
import type { PlanObjetivoCover, PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const PUNTO: Record<string, string> = {
  todo: "bg-slate-400",
  progress: "bg-amber-400",
  done: "bg-emerald-500",
};

export function MesCalendario({
  mes,
  objetivos,
  sueltas,
  assignee_ids,
  on_open,
}: {
  mes: string;
  objetivos: PlanObjetivoCover[];
  sueltas: PlanTarea[];
  assignee_ids: number[];
  on_open: (tarea: PlanTarea) => void;
}) {
  const tareas = filtrar_tareas(
    [...objetivos.flatMap((item) => item.tareas), ...sueltas],
    assignee_ids,
  );
  const por_dia = new Map<string, PlanTarea[]>();
  const sin_dia: PlanTarea[] = [];
  for (const tarea of tareas) {
    const dia = dia_de_tarea(tarea, mes);
    if (!dia) {
      sin_dia.push(tarea);
      continue;
    }
    const list = por_dia.get(dia) ?? [];
    list.push(tarea);
    por_dia.set(dia, list);
  }

  return (
    <div className="space-y-3">
      {sin_dia.length > 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Sin día en este mes
          </p>
          <div className="flex flex-wrap gap-2">
            {sin_dia.map((tarea) => (
              <Chip key={tarea.id} tarea={tarea} on_open={() => on_open(tarea)} />
            ))}
          </div>
        </section>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50">
          {DIAS.map((dia) => (
            <p
              key={dia}
              className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400"
            >
              {dia}
            </p>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {celdas_del_mes(mes).map((dia, index) => (
            <div
              key={dia ?? `vacio-${index}`}
              className="min-h-28 border-b border-r border-slate-100 p-1.5"
            >
              {dia ? (
                <>
                  <p className="mb-1 text-[11px] font-semibold text-slate-400">
                    {Number(dia.slice(8))}
                  </p>
                  <div className="space-y-1">
                    {(por_dia.get(dia) ?? []).map((tarea) => (
                      <Chip
                        key={tarea.id}
                        tarea={tarea}
                        on_open={() => on_open(tarea)}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Chip({ tarea, on_open }: { tarea: PlanTarea; on_open: () => void }) {
  return (
    <button
      type="button"
      onClick={on_open}
      className="flex w-full items-center gap-1.5 rounded-lg bg-slate-50 px-1.5 py-1 text-left hover:bg-violet-50"
    >
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          PUNTO[kanban_column_of_tarea(tarea)],
        )}
      />
      <span className="truncate text-[11px] font-medium text-slate-700">
        {tarea.titulo}
      </span>
    </button>
  );
}
