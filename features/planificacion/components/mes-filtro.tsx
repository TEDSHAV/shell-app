"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AVATAR_COLORS } from "../lib/display";
import type { PlanParticipante } from "../lib/types";
import { cn } from "@/lib/utils";

type MesFiltro = {
  people: PlanParticipante[];
  selected: number[];
  set_people: (people: PlanParticipante[]) => void;
  toggle: (id: number) => void;
  clear: () => void;
};

const MesFiltroContext = createContext<MesFiltro | null>(null);

export function MesFiltroProvider({ children }: { children: ReactNode }) {
  const [people, set_people] = useState<PlanParticipante[]>([]);
  const [selected, set_selected] = useState<number[]>([]);
  const toggle = useCallback((id: number) => {
    set_selected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);
  const clear = useCallback(() => set_selected([]), []);
  const value = useMemo(
    () => ({ people, selected, set_people, toggle, clear }),
    [people, selected, toggle, clear],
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

export function MesFiltroChips() {
  const { people, selected, toggle, clear } = useMesFiltro();
  if (people.length === 0) return null;
  const todos = selected.length === 0;

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={clear}
        className={cn(
          "h-8 rounded-full px-3 text-xs font-semibold",
          todos ? "bg-slate-900 text-white" : "bg-white text-slate-500 ring-1 ring-slate-200",
        )}
      >
        Todos
      </button>
      <PersonaChip
        active={selected.includes(0)}
        initials="—"
        nombre="Sin asignar"
        color="bg-slate-400"
        onClick={() => toggle(0)}
      />
      {people.map((person) => (
        <PersonaChip
          key={person.usuario_id}
          active={selected.includes(person.usuario_id)}
          initials={person.initials}
          nombre={person.nombre}
          color={AVATAR_COLORS[person.usuario_id % AVATAR_COLORS.length]}
          onClick={() => toggle(person.usuario_id)}
        />
      ))}
    </div>
  );
}

function PersonaChip({
  active,
  initials,
  nombre,
  color,
  onClick,
}: {
  active: boolean;
  initials: string;
  nombre: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 max-w-full items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-3 text-left",
        active
          ? "bg-violet-50 text-violet-950 ring-2 ring-violet-400"
          : "bg-white text-slate-700 ring-1 ring-slate-200",
      )}
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
          color,
        )}
      >
        {initials}
      </span>
      <span className="truncate text-xs font-semibold">{nombre}</span>
    </button>
  );
}
