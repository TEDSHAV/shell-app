"use client";

import { useState } from "react";
import { OrigenBadge } from "./origen-badge";
import { celdas_del_mes, dia_de_tarea, filtrar_tareas } from "../lib/mes-board";
import { people_on_tarea } from "../lib/people";
import { kanban_column_of_tarea } from "../lib/plan-kanban";
import type { PlanObjetivoCover, PlanTarea } from "../lib/types";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const VISIBLES = 3;

const TONO: Record<
  string,
  { suave: string; barra: string; texto: string; pill: string; etiqueta: string }
> = {
  todo: {
    suave: "bg-slate-50 hover:bg-slate-100",
    barra: "border-l-slate-400",
    texto: "text-slate-800",
    pill: "bg-slate-200 text-slate-700",
    etiqueta: "Planificado",
  },
  progress: {
    suave: "bg-amber-50 hover:bg-amber-100/70",
    barra: "border-l-amber-500",
    texto: "text-amber-950",
    pill: "bg-amber-100 text-amber-900",
    etiqueta: "En proceso",
  },
  done: {
    suave: "bg-emerald-50 hover:bg-emerald-100/70",
    barra: "border-l-emerald-500",
    texto: "text-emerald-900",
    pill: "bg-emerald-100 text-emerald-800",
    etiqueta: "Completado",
  },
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
  const [abiertos, set_abiertos] = useState<Set<string>>(new Set());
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
  const celdas = celdas_del_mes(mes);
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas" }).format(new Date());

  function alternar(fecha: string) {
    set_abiertos((prev) => {
      const next = new Set(prev);
      if (next.has(fecha)) next.delete(fecha);
      else next.add(fecha);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      {sin_dia.length > 0 ? (
        <section className="rounded-xl border border-dashed border-slate-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Sin día en este mes
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
            {sin_dia.map((tarea) => (
              <TareaChip key={tarea.id} tarea={tarea} on_open={() => on_open(tarea)} />
            ))}
          </div>
        </section>
      ) : null}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-7 border-b border-slate-200">
          {DIAS.map((dia) => (
            <div key={dia} className="px-2.5 py-2.5 text-sm font-medium text-slate-500">
              {dia}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {celdas.map((fecha, index) => {
            const eventos = fecha ? por_dia.get(fecha) ?? [] : [];
            const abierto = fecha ? abiertos.has(fecha) : false;
            const visibles = abierto ? eventos : eventos.slice(0, VISIBLES);
            const ocultos = eventos.length - visibles.length;
            const en_mes = Boolean(fecha);
            return (
              <div
                key={fecha ?? `vacio-${index}`}
                className={`flex min-h-[9rem] flex-col gap-1.5 border-slate-200 p-2 ${
                  en_mes ? "bg-white" : "bg-slate-50/80"
                } ${index % 7 !== 6 ? "border-r" : ""} ${
                  index < celdas.length - 7 ? "border-b" : ""
                }`}
              >
                <div className="flex justify-end">
                  {fecha ? (
                    <span
                      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-sm font-medium ${
                        fecha === hoy ? "bg-slate-900 text-white" : "text-slate-700"
                      }`}
                    >
                      {Number(fecha.slice(8))}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  {visibles.map((tarea) => (
                    <TareaChip
                      key={tarea.id}
                      tarea={tarea}
                      on_open={() => on_open(tarea)}
                    />
                  ))}
                </div>
                {fecha && (ocultos > 0 || abierto) ? (
                  <button
                    type="button"
                    onClick={() => alternar(fecha)}
                    className="mt-auto self-start rounded px-1.5 py-0.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    {abierto ? "Ver menos" : `+${ocultos} más`}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TareaChip({ tarea, on_open }: { tarea: PlanTarea; on_open: () => void }) {
  const tono = TONO[kanban_column_of_tarea(tarea)] ?? TONO.todo;
  const personas = people_on_tarea(tarea);
  const quien =
    personas.length === 0
      ? "Sin asignar"
      : personas.length === 1
        ? personas[0].nombre
        : `${personas[0].nombre} y ${personas.length - 1} más`;

  return (
    <button
      type="button"
      onClick={on_open}
      className={`flex w-full flex-col gap-0.5 rounded-md border-l-[3px] py-1.5 pl-2 pr-1.5 text-left ${tono.suave} ${tono.barra}`}
    >
      <span className={`line-clamp-2 text-[11.7px] font-semibold leading-[1.15rem] ${tono.texto}`}>
        {tarea.titulo}
      </span>
      <span className="break-words text-[10.8px] font-medium leading-[0.95rem] text-slate-700">
        {tarea.objetivo_titulo ?? "Plus"}
      </span>
      <span className="mt-0.5 flex min-h-5 flex-wrap items-center gap-1">
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${tono.pill}`}>
          {tono.etiqueta}
        </span>
        <OrigenBadge origen={tarea.origen} />
      </span>
      <span className="truncate text-[10.8px] leading-4 text-slate-500">{quien}</span>
    </button>
  );
}
