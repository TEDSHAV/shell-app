"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Users, X } from "lucide-react";
import { AVATAR_COLORS } from "../lib/display";
import type { PlanParticipante } from "../lib/types";
import { cn } from "@/lib/utils";

type MesFiltro = {
  people: PlanParticipante[];
  selected: number[];
  set_people: (people: PlanParticipante[]) => void;
  choose: (id: number) => void;
  clear: () => void;
};

const MesFiltroContext = createContext<MesFiltro | null>(null);

export function MesFiltroProvider({ children }: { children: ReactNode }) {
  const [people, set_people] = useState<PlanParticipante[]>([]);
  const [selected, set_selected] = useState<number[]>([]);
  const choose = useCallback((id: number) => set_selected([id]), []);
  const clear = useCallback(() => set_selected([]), []);
  const value = useMemo(
    () => ({ people, selected, set_people, choose, clear }),
    [people, selected, choose, clear],
  );
  return (
    <MesFiltroContext.Provider value={value}>{children}</MesFiltroContext.Provider>
  );
}

export function useMesFiltro(): MesFiltro {
  const value = useContext(MesFiltroContext);
  if (!value) {
    throw new Error("useMesFiltro fuera del proveedor");
  }
  return value;
}

export function MesFiltroControl() {
  const { people, selected, choose, clear } = useMesFiltro();
  const [open, set_open] = useState(false);
  if (people.length === 0) return null;
  const id = selected[0];
  const person = id > 0 ? people.find((item) => item.usuario_id === id) : null;

  if (person || id === 0) {
    return (
      <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white py-0.5 pl-0.5 pr-1 ring-1 ring-violet-300">
        <span
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white",
            person
              ? AVATAR_COLORS[person.usuario_id % AVATAR_COLORS.length]
              : "bg-slate-400",
          )}
        >
          {person?.initials ?? "—"}
        </span>
        <span className="max-w-[10rem] truncate text-xs font-semibold text-slate-800">
          {person?.nombre ?? "Sin asignar"}
        </span>
        <button
          type="button"
          onClick={clear}
          className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Ver a todos"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => set_open((value) => !value)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200"
      >
        <Users className="h-4 w-4" />
        Persona
      </button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Cerrar"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => set_open(false)}
          />
          <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg">
            <Opcion
              nombre="Sin asignar"
              initials="—"
              color="bg-slate-400"
              onClick={() => {
                choose(0);
                set_open(false);
              }}
            />
            {people.map((item) => (
              <Opcion
                key={item.usuario_id}
                nombre={item.nombre}
                initials={item.initials}
                color={AVATAR_COLORS[item.usuario_id % AVATAR_COLORS.length]}
                onClick={() => {
                  choose(item.usuario_id);
                  set_open(false);
                }}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Opcion({
  nombre,
  initials,
  color,
  onClick,
}: {
  nombre: string;
  initials: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-slate-50"
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
          color,
        )}
      >
        {initials}
      </span>
      <span className="truncate">{nombre}</span>
    </button>
  );
}
