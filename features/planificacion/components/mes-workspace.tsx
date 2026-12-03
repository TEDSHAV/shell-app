"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, LayoutList, Plus, SquareKanban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CubrirWorkspace } from "./cubrir-workspace";
import { MesCalendario } from "./mes-calendario";
import { MesKanban } from "./mes-kanban";
import { MesObjetivosRail } from "./mes-objetivos-rail";
import { useMesFiltro } from "./mes-filtro";
import { PlanMesBadge } from "./plan-mes-badge";
import { TareaFormDialog } from "./tarea-form-dialog";
import { VincularTareaDialog } from "./vincular-tarea-dialog";
import {
  columna_plus,
  columnas_estado,
  columnas_objetivo,
  filtrar_tareas,
  inicio_vecino,
  reubicar_tareas,
  objetivos_de_personas,
  personas_del_mes,
} from "../lib/mes-board";
import { objetivo_numero } from "../lib/objetivo-orden";
import { vincular_tarea_objetivo } from "../actions/objetivo-actions";
import type { CubrirWorkspace as CubrirData, PlanModulo, PlanTarea } from "../lib/types";
import { cn } from "@/lib/utils";

type Vista = "kanban" | "lista" | "calendario";
type Lens = "objetivo" | "estado";
type Nueva = { objetivo_id: number | null; locked: boolean; defer: boolean };
type Colgar = { id: number; titulo: string };

export function MesWorkspace({
  data,
  can_write = true,
  open_tarea_id = null,
}: {
  data: CubrirData;
  can_write?: boolean;
  open_tarea_id?: number | null;
}) {
  const router = useRouter();
  const { mes, plan_mes, unpublished_hidden, objetivos, sueltas, plan_apps, usuarios } =
    data;
  const [vista, set_vista_now] = useState<Vista>("kanban");
  const [vista_pending, start_vista] = useTransition();
  const [slide, set_slide] = useState<"next" | "prev">("next");
  const [lens, set_lens] = useState<Lens>("objetivo");
  const [panel, set_panel] = useState(true);
  const [page_size, set_page_size] = useState(3);
  const [start_state, set_start] = useState(0);
  const { selected: assignees, set_people } = useMesFiltro();
  const [nueva, set_nueva] = useState<Nueva | null>(null);
  const [colgar, set_colgar] = useState<Colgar | null>(null);
  const [puestos, set_puestos] = useState<Record<number, number | null>>({});
  const [aviso, set_aviso] = useState<string | null>(null);
  const [link_for, set_link_for] = useState<number | null>(null);
  const [editing, set_editing] = useState<PlanTarea | null>(() =>
    find_tarea(objetivos, sueltas, open_tarea_id),
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1100px)");
    const apply = () => set_page_size(media.matches ? 1 : 3);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  const people = useMemo(
    () => personas_del_mes(objetivos, sueltas),
    [objetivos, sueltas],
  );
  useEffect(() => {
    set_people(people);
    return () => set_people([]);
  }, [people, set_people]);
  useEffect(() => {
    set_puestos((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [key, destino] of Object.entries(prev)) {
        const id = Number(key);
        const objetivo = objetivos.find((item) =>
          item.tareas.some((tarea) => tarea.id === id),
        );
        const en_suelta = sueltas.some((tarea) => tarea.id === id);
        const actual = objetivo ? objetivo.id : en_suelta ? null : undefined;
        if (actual === undefined || actual !== destino) continue;
        delete next[id];
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [objetivos, sueltas]);
  const objetivos_visibles = useMemo(
    () => objetivos_de_personas(objetivos, assignees),
    [objetivos, assignees],
  );
  const sueltas_visibles = useMemo(
    () => filtrar_tareas(sueltas, assignees),
    [sueltas, assignees],
  );
  const tablero = useMemo(() => {
    const ubicadas = reubicar_tareas(objetivos_visibles, sueltas_visibles, puestos);
    if (!colgar) return ubicadas;
    return {
      objetivos: ubicadas.objetivos.map((item) => ({
        ...item,
        tareas: item.tareas.filter((tarea) => tarea.id !== colgar.id),
      })),
      sueltas: ubicadas.sueltas.filter((tarea) => tarea.id !== colgar.id),
    };
  }, [colgar, objetivos_visibles, puestos, sueltas_visibles]);
  const objetivos_board = tablero.objetivos;
  const sueltas_board = tablero.sueltas;
  const max_start = Math.max(0, objetivos_visibles.length - page_size);
  const start = Math.min(start_state, max_start);
  const all_modulos = useMemo(() => modulos_of(plan_apps), [plan_apps]);
  const choices = useMemo(
    () => [
      { id: null, label: "Plus" },
      ...objetivos.map((item) => ({
        id: item.id,
        label: `${objetivo_numero(item, "todos")} · ${item.titulo}`,
      })),
    ],
    [objetivos],
  );

  function refresh() {
    router.refresh();
  }

  function set_vista(next: Vista) {
    start_vista(() => set_vista_now(next));
  }

  function pasar_pagina(direction: 1 | -1) {
    set_slide(direction === 1 ? "next" : "prev");
    set_start(
      inicio_vecino(objetivos_visibles.length, page_size, start, direction),
    );
  }

  function anunciar(texto: string) {
    set_aviso(texto);
    window.setTimeout(() => {
      set_aviso((actual) => (actual === texto ? null : actual));
    }, 3200);
  }

  function guardar_puesto(tarea_id: number, objetivo_id: number | null, titulo: string) {
    set_puestos((prev) => ({ ...prev, [tarea_id]: objetivo_id }));
    set_colgar((actual) => (actual?.id === tarea_id ? null : actual));
    anunciar(
      objetivo_id == null
        ? `«${titulo}» quedó en Plus`
        : `«${titulo}» quedó en su objetivo`,
    );
    void vincular_tarea_objetivo(tarea_id, objetivo_id).then((result) => {
      if (!result.ok) {
        set_puestos((prev) => {
          const next = { ...prev };
          delete next[tarea_id];
          return next;
        });
        anunciar(result.error);
        return;
      }
      refresh();
    });
  }

  function titulo_de(tarea_id: number): string {
    if (colgar?.id === tarea_id) return colgar.titulo;
    for (const item of objetivos) {
      const found = item.tareas.find((tarea) => tarea.id === tarea_id);
      if (found) return found.titulo;
    }
    return sueltas.find((tarea) => tarea.id === tarea_id)?.titulo ?? "La tarea";
  }

  function mover_tarea(tarea_id: number, objetivo_id: number | null) {
    guardar_puesto(tarea_id, objetivo_id, titulo_de(tarea_id));
  }

  function colocar_tarea(objetivo_id: number | null) {
    if (!colgar) return;
    guardar_puesto(colgar.id, objetivo_id, colgar.titulo);
  }

  function focus_objetivo(index: number) {
    set_start(Math.min(index, max_start));
    set_lens("objetivo");
    set_vista("kanban");
  }

  return (
    <div
      className={cn(
        "px-6 pt-2",
        vista === "kanban"
          ? "flex h-full min-h-0 flex-col gap-3 overflow-hidden pb-3"
          : "space-y-4 pb-8",
      )}
    >
      <div className="flex shrink-0 items-center gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">
            Trabajo del mes
          </h1>
          <PlanMesBadge plan={plan_mes} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div className="inline-flex items-center rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-200">
            <VistaSwitch value={vista} on_change={set_vista} />
            {vista === "kanban" ? (
              <>
                <span className="mx-1 h-5 w-px bg-slate-200" />
                <LensSwitch value={lens} on_change={set_lens} />
              </>
            ) : null}
          </div>
          {can_write && vista !== "lista" ? (
            <Button
              type="button"
              className="h-9 rounded-xl bg-slate-900 text-white hover:bg-slate-800"
              onClick={() =>
                set_nueva({ objetivo_id: null, locked: false, defer: true })
              }
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Nueva tarea
            </Button>
          ) : null}
        </div>
      </div>

      {unpublished_hidden ? (
        <p className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/60 px-6 py-12 text-center text-sm text-amber-800">
          Gerencia aún no emitió el plan de este mes.
        </p>
      ) : (
        <div
          className={cn(
            vista === "kanban" && "flex min-h-0 flex-1 flex-col gap-4",
            vista === "kanban" && panel && "lg:flex-row",
          )}
        >
          {vista === "kanban" ? (
            <MesObjetivosRail
              objetivos={objetivos_visibles}
              start={lens === "objetivo" ? start : -1}
              size={page_size}
              open={panel}
              on_toggle={() => set_panel((value) => !value)}
              on_focus={focus_objetivo}
            />
          ) : null}
          <div
            className={cn(
              vista === "kanban" && "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
              vista_pending && "pointer-events-none opacity-60",
            )}
          >
            {vista === "lista" ? (
              <CubrirWorkspace
                embedded
                can_write={can_write}
                data={{
                  ...data,
                  objetivos: objetivos_visibles,
                  sueltas: sueltas_visibles,
                }}
              />
            ) : vista === "calendario" ? (
              <MesCalendario
                mes={mes}
                objetivos={objetivos_visibles}
                sueltas={sueltas_visibles}
                assignee_ids={[]}
                on_open={set_editing}
              />
            ) : lens === "estado" ? (
              <MesKanban
                columns={columnas_estado(objetivos_board, sueltas_board, [])}
                plus={null}
                start={0}
                total={3}
                page_size={3}
                can_write={can_write}
                show_objetivo
                on_prev={() => undefined}
                on_next={() => undefined}
                on_open={set_editing}
                on_unlink={(tarea) => {
                  void vincular_tarea_objetivo(tarea.id, null).then(refresh);
                }}
              />
            ) : (
              <MesKanban
                columns={columnas_objetivo(objetivos_board, [], start, page_size)}
                plus={columna_plus(sueltas_board, [])}
                start={start}
                total={objetivos_visibles.length}
                page_size={page_size}
                can_write={can_write}
                show_objetivo={false}
                slide={slide}
                on_prev={() => pasar_pagina(-1)}
                on_next={() => pasar_pagina(1)}
                on_open={set_editing}
                on_add={(objetivo_id) =>
                  set_nueva({ objetivo_id, locked: true, defer: false })
                }
                colgar={colgar}
                on_colgar={colocar_tarea}
                on_move={mover_tarea}
                on_link={set_link_for}
                on_unlink={(tarea) => {
                  void vincular_tarea_objetivo(tarea.id, null).then(refresh);
                }}
              />
            )}
          </div>
        </div>
      )}

      {nueva && can_write ? (
        <TareaFormDialog
          open
          apps={plan_apps}
          all_modulos={all_modulos}
          preset_app_id={
            objetivos.find((item) => item.id === nueva.objetivo_id)?.app_id ??
            plan_apps[0]?.id ??
            null
          }
          preset_modulo_id={null}
          preset_objetivo_id={nueva.objetivo_id}
          objetivo_choices={nueva.defer ? [] : choices}
          objetivo_locked={nueva.locked}
          defer_objetivo={nueva.defer}
          tarea={null}
          usuarios={usuarios}
          onClose={() => set_nueva(null)}
          onCreated={(tarea) => {
            set_colgar(tarea);
            set_vista("kanban");
            set_lens("objetivo");
          }}
          onSaved={() => {
            set_nueva(null);
            refresh();
          }}
        />
      ) : null}

      {editing ? (
        <TareaFormDialog
          key={editing.id}
          open
          apps={plan_apps}
          all_modulos={all_modulos}
          preset_app_id={null}
          preset_modulo_id={editing.modulo_id}
          objetivo_choices={can_write ? choices : []}
          start_editing={false}
          tarea={editing}
          usuarios={usuarios}
          view_only={!can_write}
          onClose={() => set_editing(null)}
          onSaved={() => {
            set_editing(null);
            refresh();
          }}
        />
      ) : null}

      {aviso ? (
        <p className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-fuchsia-700 px-4 py-2 text-sm font-semibold text-white shadow-lg">
          {aviso}
        </p>
      ) : null}

      {link_for && can_write ? (
        <VincularTareaDialog
          open
          objetivo_id={link_for}
          onClose={() => set_link_for(null)}
          onSaved={refresh}
        />
      ) : null}
    </div>
  );
}

function VistaSwitch({
  value,
  on_change,
}: {
  value: Vista;
  on_change: (value: Vista) => void;
}) {
  const options: Array<{ id: Vista; label: string; icon: typeof SquareKanban }> = [
    { id: "kanban", label: "Tablero", icon: SquareKanban },
    { id: "lista", label: "Lista", icon: LayoutList },
    { id: "calendario", label: "Calendario", icon: CalendarDays },
  ];
  return (
    <div className="inline-flex">
      {options.map((option) => {
        const Icon = option.icon;
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => on_change(option.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold",
              active ? "bg-slate-900 text-white shadow-sm" : "text-slate-500",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function LensSwitch({
  value,
  on_change,
}: {
  value: Lens;
  on_change: (value: Lens) => void;
}) {
  return (
    <div className="inline-flex">
      {(
        [
          ["objetivo", "Por objetivo"],
          ["estado", "Por estado"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => on_change(id)}
          className={cn(
            "h-8 rounded-xl px-3 text-xs font-semibold",
            value === id ? "bg-slate-900 text-white" : "text-slate-500",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function modulos_of(apps: CubrirData["plan_apps"]): PlanModulo[] {
  const seen = new Set<number>();
  const out: PlanModulo[] = [];
  for (const app of apps) {
    for (const modulo of app.modulos) {
      if (seen.has(modulo.id)) continue;
      seen.add(modulo.id);
      out.push(modulo);
    }
  }
  return out;
}

function find_tarea(
  objetivos: CubrirData["objetivos"],
  sueltas: PlanTarea[],
  id: number | null,
): PlanTarea | null {
  if (!id) return null;
  for (const item of objetivos) {
    const found = item.tareas.find((tarea) => tarea.id === id);
    if (found) return found;
  }
  return sueltas.find((tarea) => tarea.id === id) ?? null;
}
