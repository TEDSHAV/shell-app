"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { MesTaskCard } from "./mes-task-card";
import type { MesColumna } from "../lib/mes-board";
import type { PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

const TONE: Record<MesColumna["tone"], string> = {
  objetivo: "border-slate-200 bg-[#f8f9fb]",
  plus: "border-violet-200 bg-violet-50/80",
  todo: "border-slate-200 bg-[#f8f9fb]",
  progress: "border-amber-100 bg-amber-50/50",
  done: "border-emerald-100 bg-emerald-50/40",
};

export function MesKanban({
  columns,
  plus,
  start,
  total,
  page_size,
  can_write,
  show_objetivo,
  on_prev,
  on_next,
  on_open,
  on_add,
  on_link,
  on_unlink,
}: {
  columns: MesColumna[];
  plus: MesColumna | null;
  start: number;
  total: number;
  page_size: number;
  can_write: boolean;
  show_objetivo: boolean;
  on_prev: () => void;
  on_next: () => void;
  on_open: (tarea: PlanTarea) => void;
  on_add?: (objetivo_id: number | null) => void;
  on_link?: (objetivo_id: number) => void;
  on_unlink: (tarea: PlanTarea) => void;
}) {
  const from = total === 0 ? 0 : start + 1;
  const to = Math.min(total, start + columns.length);
  const show_nav = plus != null && total > page_size;

  return (
    <div className="min-w-0 flex-1 space-y-3">
      {show_nav ? (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={on_prev}
            disabled={start === 0}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Anterior
          </button>
          <span className="text-xs font-medium tabular-nums text-slate-500">
            {from}–{to} de {total}
          </span>
          <button
            type="button"
            onClick={on_next}
            disabled={start + page_size >= total}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-40"
          >
            Siguiente
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
      <div
        className="grid items-start gap-3"
        style={{
          gridTemplateColumns: [
            columns.length > 0 ? `repeat(${columns.length}, minmax(0, 1fr))` : null,
            plus ? (columns.length > 0 ? "240px" : "minmax(0, 280px)") : null,
          ]
            .filter(Boolean)
            .join(" "),
        }}
      >
        {columns.map((column) => (
          <Column
            key={column.key}
            column={column}
            can_write={can_write}
            show_objetivo={show_objetivo}
            on_open={on_open}
            on_add={
              plus && on_add ? () => on_add(column.objetivo_id) : undefined
            }
            on_link={
              plus && on_link && column.objetivo_id
                ? () => on_link(column.objetivo_id as number)
                : undefined
            }
            on_unlink={on_unlink}
          />
        ))}
        {plus ? (
          <Column
            column={plus}
            can_write={can_write}
            show_objetivo={false}
            sticky
            on_open={on_open}
            on_add={on_add ? () => on_add(null) : undefined}
            on_unlink={on_unlink}
          />
        ) : null}
      </div>
    </div>
  );
}

function Column({
  column,
  can_write,
  show_objetivo,
  sticky = false,
  on_open,
  on_add,
  on_link,
  on_unlink,
}: {
  column: MesColumna;
  can_write: boolean;
  show_objetivo: boolean;
  sticky?: boolean;
  on_open: (tarea: PlanTarea) => void;
  on_add?: () => void;
  on_link?: () => void;
  on_unlink: (tarea: PlanTarea) => void;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border p-2",
        TONE[column.tone],
        sticky && "lg:sticky lg:top-24",
      )}
    >
      <header className="flex items-start gap-2 px-1.5 py-1.5">
        {column.numero != null ? (
          <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold text-violet-800 ring-1 ring-violet-100">
            {column.numero}
          </span>
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-slate-900">
            {column.title}
          </span>
          <span className="text-[11px] text-slate-400">
            {column.tareas.length}{" "}
            {column.tareas.length === 1 ? "tarea" : "tareas"}
          </span>
        </span>
        {can_write && on_add ? (
          <button
            type="button"
            onClick={on_add}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white"
            aria-label={`Agregar tarea en ${column.title}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </header>
      <div className="flex flex-col gap-2 px-0.5 pb-1">
        {column.tareas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-3 py-6 text-center text-xs text-slate-400">
            Sin tareas
          </p>
        ) : (
          column.tareas.map((tarea) => (
            <MesTaskCard
              key={tarea.id}
              tarea={tarea}
              show_objetivo={show_objetivo}
              on_open={() => on_open(tarea)}
              on_unlink={
                can_write && tarea.objetivo_id
                  ? () => on_unlink(tarea)
                  : undefined
              }
            />
          ))
        )}
      </div>
      {can_write && on_link ? (
        <button
          type="button"
          onClick={on_link}
          className="mx-1 mb-1 mt-1 rounded-lg py-1.5 text-xs font-semibold text-slate-500 hover:bg-white hover:text-slate-800"
        >
          Vincular existente
        </button>
      ) : null}
    </section>
  );
}
