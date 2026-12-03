"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import type { PlanParticipante } from "../lib/types";
import { cn } from "@/lib/utils";

export function MesAssigneeFilter({
  people,
  selected,
  on_change,
}: {
  people: PlanParticipante[];
  selected: number[];
  on_change: (ids: number[]) => void;
}) {
  const [open, set_open] = useState(false);
  const label =
    selected.length === 0 ? "Asignados" : `Asignados · ${selected.length}`;

  function toggle(id: number) {
    on_change(
      selected.includes(id)
        ? selected.filter((item) => item !== id)
        : [...selected, id],
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => set_open((value) => !value)}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-xl border bg-white px-3 text-sm font-semibold shadow-sm",
          selected.length > 0
            ? "border-violet-300 text-violet-800"
            : "border-slate-200 text-slate-700",
        )}
      >
        <Users className="h-4 w-4" />
        {label}
      </button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Cerrar filtro"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => set_open(false)}
          />
          <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
          <button
            type="button"
            className="mb-1 w-full rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-slate-500 hover:bg-slate-50"
            onClick={() => on_change([])}
          >
            Todos
          </button>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
            <input
              type="checkbox"
              checked={selected.includes(0)}
              onChange={() => toggle(0)}
            />
            Sin asignar
          </label>
          <div className="max-h-64 overflow-y-auto">
            {people.map((person) => (
              <label
                key={person.usuario_id}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(person.usuario_id)}
                  onChange={() => toggle(person.usuario_id)}
                />
                <span className="truncate">{person.nombre}</span>
              </label>
            ))}
          </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
