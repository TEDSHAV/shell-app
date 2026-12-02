"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlanMonthPicker } from "./plan-month-picker";
import { TareaFormDialog } from "./tarea-form-dialog";
import { format_month_label } from "../lib/plan-month";
import { objetivo_numero } from "../lib/objetivo-orden";
import type {
  CubrirWorkspace,
  PlanApp,
  PlanModulo,
  PlanTarea,
  PlanUsuarioOption,
} from "../lib/types";

type Pending = {
  tarea: PlanTarea;
  app: PlanApp;
  modulo: PlanModulo;
};

export function EstructuraWorkspace({
  apps,
  usuarios,
  cubrir,
}: {
  apps: PlanApp[];
  usuarios: PlanUsuarioOption[];
  cubrir: CubrirWorkspace;
}) {
  const router = useRouter();
  const [editing, set_editing] = useState<Pending | null>(null);
  const in_month = useMemo(() => {
    const ids = new Set<number>();
    for (const item of cubrir.objetivos) {
      for (const tarea of item.tareas) ids.add(tarea.id);
    }
    for (const tarea of cubrir.sueltas) ids.add(tarea.id);
    return ids;
  }, [cubrir]);

  const pending = useMemo(() => {
    const rows: Pending[] = [];
    for (const app of apps) {
      for (const modulo of app.modulos) {
        for (const tarea of modulo.tareas) {
          if (tarea.completada || tarea.no_solicitada) continue;
          if (in_month.has(tarea.id)) continue;
          rows.push({ tarea, app, modulo });
        }
      }
    }
    return rows;
  }, [apps, in_month]);

  const choices = [
    { id: null, label: "Plus" },
    ...cubrir.objetivos.map((item) => ({
      id: item.id,
      label: `${objetivo_numero(item, "todos")} · ${item.titulo}`,
    })),
  ];
  const all_modulos = apps.flatMap((app) => app.modulos);
  const label = format_month_label(cubrir.mes);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-slate-900">
            Apps y pendientes
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Lo que sigue abierto en Prisma y no está en {label}
          </p>
        </div>
        <PlanMonthPicker mes={cubrir.mes} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {apps
          .filter((app) => app.section !== "utilidades")
          .map((app) => (
            <article
              key={app.id}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{app.nombre}</h2>
                <span className="text-sm tabular-nums text-slate-600">
                  {app.progress}%
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {app.left_count} abiertas · {app.salud}
              </p>
            </article>
          ))}
      </div>

      <div className="space-y-2">
        {pending.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
            No hay pendientes fuera de {label}.
          </p>
        ) : (
          pending.map((row) => (
            <article
              key={row.tarea.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {row.tarea.titulo}
                </h3>
                <p className="text-xs text-slate-400">
                  {row.app.nombre} · {row.modulo.nombre} ·{" "}
                  {row.tarea.trimestre ||
                    `${row.modulo.trimestre_entrega} ${row.modulo.anio}`}
                </p>
              </div>
              <button
                type="button"
                className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
                onClick={() => set_editing(row)}
              >
                Llevar a {label}
              </button>
            </article>
          ))
        )}
      </div>

      <p className="text-sm text-slate-500">
        {in_month.size} ya están en {label}.{" "}
        <Link
          href={`/ted/planificacion/mes?mes=${cubrir.mes}`}
          className="font-semibold text-violet-700 hover:underline"
        >
          Abrir el mes
        </Link>
        {" · "}
        <Link
          href="/ted/planificacion"
          className="font-semibold text-violet-700 hover:underline"
        >
          Ver el catálogo
        </Link>
      </p>

      {editing ? (
        <TareaFormDialog
          key={editing.tarea.id}
          open
          apps={apps}
          all_modulos={all_modulos}
          preset_app_id={editing.app.id}
          preset_modulo_id={editing.modulo.id}
          objetivo_choices={choices}
          start_editing
          tarea={editing.tarea}
          usuarios={usuarios}
          onClose={() => set_editing(null)}
          onSaved={() => {
            set_editing(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
