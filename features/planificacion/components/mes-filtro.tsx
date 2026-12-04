"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ChevronDown, Search, X } from "lucide-react";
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

export function useMesFiltroOptional(): MesFiltro | null {
  return useContext(MesFiltroContext);
}

export function MesFiltroControl() {
  const { people, selected, choose, clear } = useMesFiltro();
  const [open, set_open] = useState(false);
  const [query, set_query] = useState("");
  if (people.length === 0) return null;
  const id = selected[0];
  const person = id > 0 ? people.find((item) => item.usuario_id === id) : null;
  const needle = query.trim().toLocaleLowerCase("es");
  const visibles = needle
    ? people.filter((item) => item.nombre.toLocaleLowerCase("es").includes(needle))
    : people;

  function close() {
    set_open(false);
    set_query("");
  }

  return (
    <div className="relative">
      {person || id === 0 ? (
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white py-0.5 pl-0.5 pr-1 ring-1 ring-violet-300">
          <Avatar
            initials={person?.initials ?? "—"}
            color={
              person
                ? AVATAR_COLORS[person.usuario_id % AVATAR_COLORS.length]
                : "bg-slate-400"
            }
          />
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
      ) : (
        <button
          type="button"
          onClick={() => set_open((value) => !value)}
          className="inline-flex h-9 items-center gap-2 rounded-full bg-white py-0.5 pl-1 pr-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200"
        >
          <span className="flex -space-x-1.5">
            {people.slice(0, 3).map((item) => (
              <Avatar
                key={item.usuario_id}
                initials={item.initials}
                color={AVATAR_COLORS[item.usuario_id % AVATAR_COLORS.length]}
                className="ring-2 ring-white"
              />
            ))}
          </span>
          Todos
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      )}
      {open && !(person || id === 0) ? (
        <>
          <button
            type="button"
            aria-label="Cerrar"
            className="fixed inset-0 z-20 cursor-default"
            onClick={close}
          />
          <div className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
            <p className="px-2 pb-1 text-xs font-semibold text-slate-400">
              Ver el trabajo de
            </p>
            <label className="mb-1 flex items-center gap-2 rounded-xl bg-slate-50 px-2.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                autoFocus
                value={query}
                onChange={(event) => set_query(event.target.value)}
                placeholder="Buscar por nombre"
                className="h-8 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </label>
            <div className="max-h-64 overflow-y-auto">
              {visibles.length === 0 ? (
                <p className="px-2 py-3 text-sm text-slate-400">Nadie con ese nombre.</p>
              ) : (
                visibles.map((item) => (
                  <Opcion
                    key={item.usuario_id}
                    nombre={item.nombre}
                    initials={item.initials}
                    color={AVATAR_COLORS[item.usuario_id % AVATAR_COLORS.length]}
                    onClick={() => {
                      choose(item.usuario_id);
                      close();
                    }}
                  />
                ))
              )}
              {!needle ? (
                <Opcion
                  nombre="Sin asignar"
                  initials="—"
                  color="bg-slate-400"
                  onClick={() => {
                    choose(0);
                    close();
                  }}
                />
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Avatar({
  initials,
  color,
  className,
}: {
  initials: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
        color,
        className,
      )}
    >
      {initials}
    </span>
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
