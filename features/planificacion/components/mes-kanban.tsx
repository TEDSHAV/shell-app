"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { MesTaskCard } from "./mes-task-card";
import { MesColgarTarjeta } from "./mes-colgar-tarjeta";
import { partir_carril, type MesColumna } from "../lib/mes-board";
import { PLAN_TAREA_DRAG_MIME } from "../lib/plan-kanban";
import type { PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

const TONE: Record<MesColumna["tone"] | "cumplido", string> = {
  objetivo: "border-violet-100 border-t-violet-400 bg-white shadow-sm",
  cumplido: "border-emerald-200 border-t-emerald-500 bg-emerald-50/80 shadow-sm",
  plus: "border-fuchsia-200 border-t-fuchsia-500 bg-gradient-to-b from-fuchsia-50 to-white shadow-sm",
  todo: "border-sky-100 border-t-sky-400 bg-white shadow-sm",
  progress: "border-amber-200 border-t-amber-400 bg-amber-50/70 shadow-sm",
  done: "border-emerald-200 border-t-emerald-500 bg-emerald-50/70 shadow-sm",
};

export function MesKanban({
  columns,
  plus,
  start,
  total,
  page_size,
  can_write,
  show_objetivo,
  slide = "next",
  on_prev,
  on_next,
  on_open,
  on_open_objetivo,
  on_add,
  on_link,
  on_unlink,
  colgar = null,
  on_colgar,
  on_move,
}: {
  columns: MesColumna[];
  plus: MesColumna | null;
  start: number;
  total: number;
  page_size: number;
  can_write: boolean;
  show_objetivo: boolean;
  slide?: "next" | "prev";
  on_prev: () => void;
  on_next: () => void;
  on_open: (tarea: PlanTarea) => void;
  on_open_objetivo?: (objetivo_id: number) => void;
  on_add?: (objetivo_id: number | null) => void;
  on_link?: (objetivo_id: number) => void;
  on_unlink: (tarea: PlanTarea) => void;
  colgar?: { id: number; titulo: string } | null;
  on_colgar?: (objetivo_id: number | null) => void;
  on_move?: (tarea_id: number, objetivo_id: number | null) => void;
}) {
  const [over_key, set_over_key] = useState<string | null>(null);
  const [dragging_id, set_dragging_id] = useState<number | null>(null);
  const from = total === 0 ? 0 : start + 1;
  const to = Math.min(total, start + columns.length);
  const show_nav = plus != null && total > page_size;

  function place(column: MesColumna, tarea_id: number) {
    if (column.tone !== "objetivo" && column.tone !== "plus") return;
    if (colgar && tarea_id === colgar.id) {
      on_colgar?.(column.objetivo_id);
      return;
    }
    on_move?.(tarea_id, column.objetivo_id);
  }

  return (
    <div
      className="grid h-full min-h-0 w-full items-stretch gap-2"
      style={{
        gridTemplateColumns: plus
          ? show_nav
            ? "2rem minmax(0,1fr) 2.75rem 15rem"
            : "minmax(0,1fr) 15rem"
          : "minmax(0,1fr)",
      }}
    >
      {show_nav ? (
        <LaneArrow
          label="Objetivos anteriores"
          disabled={start === 0}
          onClick={on_prev}
        >
          <ChevronLeft className="h-5 w-5" />
        </LaneArrow>
      ) : null}
      <div
        key={columns.map((column) => column.key).join("-")}
        className={cn(
          "grid h-full min-h-0 min-w-0 gap-3 animate-in fade-in duration-300",
          slide === "next" ? "slide-in-from-right-6" : "slide-in-from-left-6",
        )}
        style={{
          gridTemplateColumns:
            columns.length > 0
              ? `repeat(${columns.length}, minmax(0, 1fr))`
              : "minmax(0, 1fr)",
        }}
      >
        {columns.map((column) => (
          <Column
            key={column.key}
            column={column}
            can_write={can_write}
            show_objetivo={show_objetivo}
            over={over_key === column.key}
            dragging_id={dragging_id}
            colgar={colgar}
            on_over={set_over_key}
            on_place={place}
            on_drag_card={set_dragging_id}
            on_open={on_open}
            on_open_objetivo={
              on_open_objetivo && column.objetivo_id
                ? () => on_open_objetivo(column.objetivo_id as number)
                : undefined
            }
            on_add={plus && on_add ? () => on_add(column.objetivo_id) : undefined}
            on_link={
              plus && on_link && column.objetivo_id
                ? () => on_link(column.objetivo_id as number)
                : undefined
            }
            on_unlink={on_unlink}
          />
        ))}
      </div>
      {show_nav ? (
        <div className="flex h-full flex-col items-center justify-center gap-2">
          <LaneArrow
            label="Objetivos siguientes"
            disabled={start + page_size >= total}
            onClick={on_next}
          >
            <ChevronRight className="h-5 w-5" />
          </LaneArrow>
          <span className="text-center text-[10px] leading-tight tabular-nums text-slate-400">
            {from}–{to}
            <br />
            de {total}
          </span>
        </div>
      ) : null}
      {plus ? (
        <Column
          column={plus}
          can_write={can_write}
          show_objetivo={false}
          over={over_key === plus.key}
          dragging_id={dragging_id}
          colgar={colgar}
          on_over={set_over_key}
          on_place={place}
          on_drag_card={set_dragging_id}
          on_open={on_open}
          on_add={on_add ? () => on_add(null) : undefined}
          on_unlink={on_unlink}
        />
      ) : null}
      {colgar ? (
        <MesColgarTarjeta
          titulo={colgar.titulo}
          tarea_id={colgar.id}
          on_drag_start={() => set_dragging_id(colgar.id)}
          on_drag_end={() => set_dragging_id(null)}
        />
      ) : null}
    </div>
  );
}

function LaneArrow({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 w-8 shrink-0 items-center justify-center self-center rounded-full bg-white text-violet-700 shadow-sm ring-1 ring-violet-100 transition hover:bg-violet-600 hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-violet-700"
    >
      {children}
    </button>
  );
}

function Column({
  column,
  can_write,
  show_objetivo,
  over,
  dragging_id,
  colgar,
  on_over,
  on_place,
  on_drag_card,
  on_open,
  on_open_objetivo,
  on_add,
  on_link,
  on_unlink,
}: {
  column: MesColumna;
  can_write: boolean;
  show_objetivo: boolean;
  over: boolean;
  dragging_id: number | null;
  colgar: { id: number; titulo: string } | null;
  on_over: (key: string | null) => void;
  on_place: (column: MesColumna, tarea_id: number) => void;
  on_drag_card: (id: number | null) => void;
  on_open: (tarea: PlanTarea) => void;
  on_open_objetivo?: () => void;
  on_add?: () => void;
  on_link?: () => void;
  on_unlink: (tarea: PlanTarea) => void;
}) {
  const por_fecha = column.tone === "objetivo" || column.tone === "plus";
  const grupos = partir_carril(column.tareas);
  const vacio =
    (!por_fecha && column.tareas.length === 0) ||
    (por_fecha && grupos.pendientes.length === 0 && grupos.hechas.length === 0);
  return (
    <section
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        on_over(column.key);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && event.currentTarget.contains(next)) return;
        on_over(null);
      }}
      onDrop={(event) => {
        event.preventDefault();
        on_over(null);
        const raw =
          event.dataTransfer.getData(PLAN_TAREA_DRAG_MIME) ||
          event.dataTransfer.getData("text/plain");
        const tarea_id = Number(raw) || dragging_id || 0;
        if (!Number.isInteger(tarea_id) || tarea_id <= 0) return;
        on_place(column, tarea_id);
      }}
      className={cn(
        "flex h-full min-h-0 min-w-0 w-full flex-col rounded-2xl border border-t-4 p-2 transition-shadow",
        column.cumplido ? TONE.cumplido : TONE[column.tone],
        over && "ring-2 ring-violet-400",
      )}
    >
      <header className="flex shrink-0 items-start gap-2 px-1.5 py-1.5">
        {on_open_objetivo ? (
          <button
            type="button"
            onClick={on_open_objetivo}
            className="group flex min-w-0 flex-1 items-start gap-2 rounded-xl text-left transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <ColumnHeaderBody column={column} clickable />
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <ColumnHeaderBody column={column} clickable={false} />
          </div>
        )}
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
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-0.5 pb-1">
        {colgar && (column.tone === "objetivo" || column.tone === "plus") ? (
          <button
            type="button"
            onClick={() => on_place(column, colgar.id)}
            className="rounded-xl border border-dashed border-violet-300 bg-white/80 px-3 py-2 text-center text-xs font-semibold text-violet-700"
          >
            Colgar aquí
          </button>
        ) : null}
        {vacio ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-3 py-4 text-center text-xs text-slate-400">
            {colgar ? "O suéltala en este carril" : "Sin tareas"}
          </p>
        ) : (
          <>
            <CarrilGrupo
              tareas={grupos.pendientes}
              hechas={false}
              show_objetivo={show_objetivo}
              can_write={can_write}
              dragging_id={dragging_id}
              on_drag_card={on_drag_card}
              on_open={on_open}
              on_unlink={on_unlink}
            />
            <CarrilGrupo
              titulo="Completadas"
              tareas={grupos.hechas}
              hechas
              show_objetivo={show_objetivo}
              can_write={can_write}
              dragging_id={dragging_id}
              on_drag_card={on_drag_card}
              on_open={on_open}
              on_unlink={on_unlink}
            />
          </>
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

function ColumnHeaderBody({
  column,
  clickable,
}: {
  column: MesColumna;
  clickable: boolean;
}) {
  return (
    <>
      {column.numero != null ? (
        <span
          className={cn(
            "inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold ring-1",
            column.cumplido
              ? "text-emerald-800 ring-emerald-200"
              : "text-violet-800 ring-violet-100",
          )}
        >
          {column.numero}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm font-semibold leading-snug text-slate-900",
            clickable && "group-hover:text-violet-700",
          )}
        >
          {column.title}
        </span>
        {column.tone === "objetivo" && typeof column.avance === "number" ? (
          <span className="mt-1.5 flex items-center gap-2">
            <span
              className={cn(
                "h-1.5 flex-1 overflow-hidden rounded-full",
                column.cumplido ? "bg-emerald-200/70" : "bg-slate-100",
              )}
            >
              <span
                className={cn(
                  "block h-full rounded-full transition-all",
                  column.cumplido ? "bg-emerald-500" : "bg-violet-500",
                )}
                style={{ width: `${Math.min(100, column.avance)}%` }}
              />
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-slate-500">
              {column.avance}%
            </span>
          </span>
        ) : null}
        <span className="mt-0.5 block text-[11px] text-slate-400">
          {column.tareas.length}{" "}
          {column.tareas.length === 1 ? "tarea" : "tareas"}
        </span>
      </span>
    </>
  );
}

function CarrilGrupo({
  titulo,
  tareas,
  hechas,
  show_objetivo,
  can_write,
  dragging_id,
  on_drag_card,
  on_open,
  on_unlink,
}: {
  titulo?: string;
  tareas: PlanTarea[];
  hechas: boolean;
  show_objetivo: boolean;
  can_write: boolean;
  dragging_id: number | null;
  on_drag_card: (id: number | null) => void;
  on_open: (tarea: PlanTarea) => void;
  on_unlink: (tarea: PlanTarea) => void;
}) {
  if (tareas.length === 0) return null;
  return (
    <div className={cn("flex flex-col gap-2", hechas && "rounded-xl bg-emerald-50/80 p-1.5")}>
      {titulo ? (
        <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
          {titulo}
        </p>
      ) : null}
      {tareas.map((tarea) => (
        <MesTaskCard
          key={tarea.id}
          tarea={tarea}
          show_objetivo={show_objetivo}
          dragging={dragging_id === tarea.id}
          on_drag_start={can_write ? () => on_drag_card(tarea.id) : undefined}
          on_drag_end={() => on_drag_card(null)}
          on_open={() => on_open(tarea)}
          on_unlink={
            can_write && tarea.objetivo_id ? () => on_unlink(tarea) : undefined
          }
        />
      ))}
    </div>
  );
}
