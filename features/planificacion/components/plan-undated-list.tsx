"use client";

import { OrigenBadge } from "./origen-badge";
import { is_tarea_unplaced } from "../lib/task-dates";
import { is_tarea_pending } from "../lib/task-progress";
import type { FlatPlanTask } from "../lib/flatten-plan-tasks";

export function pending_without_date(items: FlatPlanTask[]): FlatPlanTask[] {
  return items.filter(
    (item) => is_tarea_pending(item.tarea) && is_tarea_unplaced(item.tarea),
  );
}

export function PlanUndatedList({
  items,
  on_open,
}: {
  items: FlatPlanTask[];
  on_open: (item: FlatPlanTask) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400">
        No hay pendientes sin fecha ni trimestre.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.tarea.id}>
          <button
            type="button"
            onClick={() => on_open(item)}
            className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-slate-800">
                {item.tarea.titulo}
              </span>
              <span className="text-xs text-slate-400">
                {item.app_nombre} · {item.modulo_nombre} · Sin fecha
              </span>
            </span>
            <OrigenBadge origen={item.tarea.origen} />
          </button>
        </li>
      ))}
    </ul>
  );
}
