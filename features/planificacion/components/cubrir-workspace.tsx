"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlanMonthPicker } from "./plan-month-picker";
import { OrigenBadge } from "./origen-badge";
import { PlanAssigneeStack } from "./plan-assignee-chip";
import { TareaFormDialog } from "./tarea-form-dialog";
import { VincularTareaDialog } from "./vincular-tarea-dialog";
import { PlanMesBadge } from "./plan-mes-badge";
import { ObjetivoDescripcion } from "./objetivo-descripcion";
import { ObjetivoParaMiToggle } from "./objetivo-para-mi-toggle";
import { people_on_tarea } from "../lib/people";
import { tarea_avance } from "../lib/task-progress";
import { vincular_tarea_objetivo } from "../actions/objetivo-actions";
import { objetivo_numero, objetivos_en_scope } from "../lib/objetivo-orden";
import type { CubrirWorkspace } from "../lib/types";
import type { PlanModulo, PlanTarea } from "../lib/types";

export function CubrirWorkspace({
  data,
  can_write = true,
  embedded = false,
}: {
  data: CubrirWorkspace;
  can_write?: boolean;
  embedded?: boolean;
}) {
  const router = useRouter();
  const {
    mes,
    plan_mes,
    unpublished_hidden,
    objetivos,
    sueltas,
    plan_apps,
    usuarios,
    current_user_id,
  } = data;
  const [new_for, set_new_for] = useState<number | null>(null);
  const [link_for, set_link_for] = useState<number | null>(null);
  const [editing, set_editing] = useState<PlanTarea | null>(null);
  const [solo_mios, set_solo_mios] = useState(false);
  const visibles = useMemo(() => {
    if (solo_mios && current_user_id) {
      return objetivos_en_scope(objetivos, current_user_id);
    }
    return objetivos_en_scope(objetivos, "todos");
  }, [current_user_id, objetivos, solo_mios]);

  const all_modulos = useMemo(() => {
    const seen = new Set<number>();
    const out: PlanModulo[] = [];
    for (const app of plan_apps) {
      for (const modulo of app.modulos) {
        if (seen.has(modulo.id)) continue;
        seen.add(modulo.id);
        out.push(modulo);
      }
    }
    return out;
  }, [plan_apps]);

  function refresh() {
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {embedded ? null : (
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[28px] font-semibold tracking-tight text-slate-900">
              Cubrir
            </h1>
            <PlanMesBadge plan={plan_mes} />
          </div>
          <p className="mt-0.5 text-sm text-slate-400">
            Cómo se construye la respuesta al plan de este mes
          </p>
        </div>
        <PlanMonthPicker mes={mes} />
      </div>
      )}
      {embedded || unpublished_hidden ? null : objetivos.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => set_solo_mios(false)}
            className={
              !solo_mios
                ? "rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
                : "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600"
            }
          >
            Todos ({objetivos.length})
          </button>
          <button
            type="button"
            onClick={() => set_solo_mios(true)}
            className={
              solo_mios
                ? "rounded-full bg-emerald-700 px-3 py-1 text-xs font-semibold text-white"
                : "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600"
            }
          >
            Para mí ({objetivos.filter((item) => item.para_mi).length})
          </button>
        </div>
      ) : null}

      {unpublished_hidden ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          El plan de este mes todavía no está emitido. Abajo quedan las tareas
          pendientes.
        </p>
      ) : visibles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-400">
          {solo_mios
            ? "Aún no te asignaste ningún objetivo de este mes."
            : "Primero plantea objetivos del mes. Luego cuelga aquí el trabajo."}
        </p>
      ) : (
        <div className="space-y-4">
          {visibles.map((objetivo) => (
            <section
              key={objetivo.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <h2 className="flex items-start gap-2 text-base font-semibold text-slate-900">
                    <span className="mt-0.5 inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 px-1.5 text-xs font-bold tabular-nums text-violet-800">
                      {objetivo_numero(
                        objetivo,
                        solo_mios && current_user_id
                          ? current_user_id
                          : "todos",
                      )}
                    </span>
                    <span className="min-w-0 break-words">{objetivo.titulo}</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {objetivo.tarea_count} tareas · {objetivo.avance}%
                    {objetivo.app_nombre ? ` · ${objetivo.app_nombre}` : ""}
                    {objetivo.solicitado_por
                      ? ` · Lo pidió ${objetivo.solicitado_por.nombre}`
                      : ""}
                    {objetivo.creado_por &&
                    objetivo.solicitado_por &&
                    objetivo.creado_por.usuario_id !==
                      objetivo.solicitado_por.usuario_id
                      ? ` · Lo registró ${objetivo.creado_por.nombre}`
                      : ""}
                  </p>
                  {objetivo.descripcion ? (
                    <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
                      <ObjetivoDescripcion text={objetivo.descripcion} />
                    </div>
                  ) : null}
                </div>
                {can_write ? (
                  <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                    <ObjetivoParaMiToggle
                      objetivo_id={objetivo.id}
                      para_mi={objetivo.para_mi}
                      responsables={objetivo.responsables}
                      onChanged={refresh}
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-8 shrink-0 rounded-full"
                        onClick={() => set_link_for(objetivo.id)}
                      >
                        Vincular
                      </Button>
                      <Button
                        type="button"
                        className="h-8 shrink-0 rounded-full bg-slate-900 text-white hover:bg-slate-800"
                        onClick={() => set_new_for(objetivo.id)}
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Nueva tarea
                      </Button>
                    </div>
                  </div>
                ) : objetivo.responsables.length > 0 ? (
                  <div className="shrink-0">
                    <PlanAssigneeStack people={objetivo.responsables} max={4} />
                  </div>
                ) : null}
              </div>
              {objetivo.tareas.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
                  Aún no hay trabajo colgado de este objetivo.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {objetivo.tareas.map((tarea) => (
                    <CoverTaskRow
                      key={tarea.id}
                      tarea={tarea}
                      on_open={() => set_editing(tarea)}
                      on_unlink={
                        can_write
                          ? () => {
                              void (async () => {
                                await vincular_tarea_objetivo(tarea.id, null);
                                refresh();
                              })();
                            }
                          : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      <section className="rounded-2xl border border-dashed border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Sin objetivo
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Trabajo suelto de este mes que aún no cuelga de un compromiso.
        </p>
        {sueltas.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">Nada suelto este mes.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {sueltas.map((tarea) => (
              <CoverTaskRow
                key={tarea.id}
                tarea={tarea}
                on_open={() => set_editing(tarea)}
              />
            ))}
          </ul>
        )}
      </section>

      {new_for && can_write ? (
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
          preset_objetivo_id={new_for}
          tarea={null}
          usuarios={usuarios}
          onClose={() => set_new_for(null)}
          onSaved={() => {
            set_new_for(null);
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
          preset_app_id={
            all_modulos.find((modulo) => modulo.id === editing.modulo_id)
              ?.app_id ?? null
          }
          preset_modulo_id={editing.modulo_id}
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

function CoverTaskRow({
  tarea,
  on_open,
  on_unlink,
}: {
  tarea: PlanTarea;
  on_open: () => void;
  on_unlink?: () => void;
}) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={on_open}
      >
        <p className="text-sm font-medium text-slate-800">{tarea.titulo}</p>
        {tarea.objetivo_titulo ? (
          <p className="text-xs text-violet-700">{tarea.objetivo_titulo}</p>
        ) : null}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <OrigenBadge origen={tarea.origen} />
          <span className="text-[11px] font-semibold tabular-nums text-slate-500">
            {tarea_avance(tarea)}%
          </span>
          <PlanAssigneeStack people={people_on_tarea(tarea)} />
        </div>
      </button>
      {on_unlink ? (
        <button
          type="button"
          className="shrink-0 rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
          onClick={on_unlink}
          aria-label="Descolgar"
        >
          <Unlink className="h-4 w-4" />
        </button>
      ) : null}
    </li>
  );
}
