"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlanMonthPicker } from "./plan-month-picker";
import { PlanMesBadge } from "./plan-mes-badge";
import { TareaFormDialog } from "./tarea-form-dialog";
import { VincularTareaDialog } from "./vincular-tarea-dialog";
import { OrigenBadge } from "./origen-badge";
import { people_on_tarea } from "../lib/people";
import { kanban_column_of_tarea, PLAN_KANBAN_COLUMNS } from "../lib/plan-kanban";
import { objetivo_numero } from "../lib/objetivo-orden";
import { vincular_tarea_objetivo } from "../actions/objetivo-actions";
import type { CubrirWorkspace, PlanModulo, PlanTarea } from "../lib/types";

type Lens = "objetivo" | "estado";

export function MesWorkspace({
  data,
  can_write = true,
  open_tarea_id = null,
}: {
  data: CubrirWorkspace;
  can_write?: boolean;
  open_tarea_id?: number | null;
}) {
  const router = useRouter();
  const { mes, plan_mes, unpublished_hidden, objetivos, sueltas, plan_apps, usuarios } =
    data;
  const [lens, set_lens] = useState<Lens>("objetivo");
  const [new_for, set_new_for] = useState<number | null | "plus" | undefined>(
    undefined,
  );
  const [link_for, set_link_for] = useState<number | null>(null);
  const [editing, set_editing] = useState<PlanTarea | null>(() =>
    find_tarea(objetivos, sueltas, open_tarea_id),
  );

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

  const columns = useMemo(() => {
    if (lens === "estado") {
      const all = [
        ...objetivos.flatMap((item) => item.tareas),
        ...sueltas,
      ];
      return PLAN_KANBAN_COLUMNS.map((column) => ({
        key: column.id,
        title: column.label,
        objetivo_id: null as number | null,
        tareas: all.filter((tarea) => kanban_column_of_tarea(tarea) === column.id),
      }));
    }
    return [
      ...objetivos.map((item) => ({
        key: `obj-${item.id}`,
        title: `${objetivo_numero(item, "todos")} · ${item.titulo}`,
        objetivo_id: item.id,
        tareas: item.tareas,
      })),
      {
        key: "plus",
        title: "Plus",
        objetivo_id: null,
        tareas: sueltas,
      },
    ];
  }, [lens, objetivos, sueltas]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[28px] font-semibold tracking-tight text-slate-900">
              Mes
            </h1>
            <PlanMesBadge plan={plan_mes} />
          </div>
          <p className="mt-0.5 text-sm text-slate-400">
            Objetivos emitidos y las tareas que los cubren
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-slate-100 p-0.5">
            <LensButton active={lens === "objetivo"} onClick={() => set_lens("objetivo")}>
              Por objetivo
            </LensButton>
            <LensButton active={lens === "estado"} onClick={() => set_lens("estado")}>
              Por estado
            </LensButton>
          </div>
          {can_write ? (
            <Button
              type="button"
              className="h-8 rounded-full bg-slate-900 text-white hover:bg-slate-800"
              onClick={() => set_new_for("plus")}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Nueva tarea
            </Button>
          ) : null}
          <PlanMonthPicker mes={mes} />
        </div>
      </div>

      {unpublished_hidden ? (
        <p className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/60 px-6 py-12 text-center text-sm text-amber-800">
          Gerencia aún no emitió el plan de este mes.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
          <aside className="space-y-2">
            {objetivos.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-3"
              >
                <h2 className="text-sm font-semibold text-slate-900">
                  {objetivo_numero(item, "todos")} · {item.titulo}
                </h2>
                {item.descripcion ? (
                  <p className="mt-1 line-clamp-4 text-xs text-slate-500">
                    {item.descripcion}
                  </p>
                ) : null}
                <p className="mt-1 text-[11px] text-slate-400">
                  {item.tarea_count} tareas · {item.avance}%
                </p>
              </article>
            ))}
          </aside>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {columns.map((column) => (
              <section
                key={column.key}
                className="flex w-64 shrink-0 flex-col rounded-2xl border border-slate-200 bg-slate-50 p-2"
              >
                <header className="flex items-center justify-between gap-2 px-1 py-1">
                  <h3 className="min-w-0 truncate text-xs font-semibold text-slate-700">
                    {column.title}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {column.tareas.length}
                  </span>
                </header>
                <div className="flex flex-1 flex-col gap-2">
                  {column.tareas.map((tarea) => (
                    <article
                      key={tarea.id}
                      className="rounded-xl border border-slate-200 bg-white p-2"
                    >
                      <button
                        type="button"
                        onClick={() => set_editing(tarea)}
                        className="w-full text-left"
                      >
                        <p className="text-sm font-medium text-slate-800">
                          {lens === "estado" && tarea.objetivo_titulo
                            ? `${tarea.objetivo_titulo} · ${tarea.titulo}`
                            : tarea.titulo}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <OrigenBadge origen={tarea.origen} />
                          <span className="text-[11px] text-slate-500">
                            {tarea.fecha_fin?.slice(0, 10) ||
                              tarea.fecha_inicio?.slice(0, 10) ||
                              tarea.trimestre ||
                              "Sin fecha"}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {people_on_tarea(tarea)[0]?.nombre ?? ""}
                          </span>
                        </div>
                      </button>
                      {can_write && tarea.objetivo_id ? (
                        <button
                          type="button"
                          className="mt-1 text-[11px] font-semibold text-slate-400"
                          onClick={() => {
                            void vincular_tarea_objetivo(tarea.id, null).then(
                              refresh,
                            );
                          }}
                        >
                          Descolgar
                        </button>
                      ) : null}
                    </article>
                  ))}
                </div>
                {can_write && lens === "objetivo" ? (
                  <div className="mt-2 flex flex-col gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 rounded-full"
                      onClick={() =>
                        set_new_for(column.objetivo_id ?? "plus")
                      }
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Nueva tarea
                    </Button>
                    {column.objetivo_id ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-8 rounded-full"
                        onClick={() => set_link_for(column.objetivo_id)}
                      >
                        Vincular
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ))}
          </div>
        </div>
      )}

      {new_for !== undefined && can_write ? (
        <TareaFormDialog
          open
          apps={plan_apps}
          all_modulos={all_modulos}
          preset_app_id={
            objetivos.find((item) => item.id === new_for)?.app_id ??
            plan_apps[0]?.id ??
            null
          }
          preset_modulo_id={null}
          preset_objetivo_id={new_for === "plus" ? null : new_for}
          objetivo_choices={choices}
          tarea={null}
          usuarios={usuarios}
          onClose={() => set_new_for(undefined)}
          onSaved={() => {
            set_new_for(undefined);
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

function LensButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-900 shadow-sm"
          : "rounded-full px-3 py-1 text-xs font-semibold text-slate-500"
      }
    >
      {children}
    </button>
  );
}

function modulos_of(apps: CubrirWorkspace["plan_apps"]): PlanModulo[] {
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
  objetivos: CubrirWorkspace["objetivos"],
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
