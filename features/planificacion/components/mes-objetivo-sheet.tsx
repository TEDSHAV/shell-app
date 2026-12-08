"use client";

import { CalendarDays } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ObjetivoDescripcion } from "./objetivo-descripcion";
import { AVATAR_COLORS } from "../lib/display";
import type { PlanObjetivoCover } from "../lib/types";
import { cn } from "@/lib/utils";

function format_range(inicio: string | null, fin: string | null): string | null {
  const start = inicio?.slice(0, 10) ?? "";
  const end = fin?.slice(0, 10) ?? "";
  if (start && end) return `${start} → ${end}`;
  return start || end || null;
}

export function MesObjetivoSheet({
  objetivo,
  onClose,
}: {
  objetivo: PlanObjetivoCover | null;
  onClose: () => void;
}) {
  const cumplido = (objetivo?.avance ?? 0) >= 100;
  const rango = objetivo ? format_range(objetivo.fecha_inicio, objetivo.fecha_fin) : null;

  return (
    <Sheet open={Boolean(objetivo)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto bg-white sm:max-w-lg"
      >
        {objetivo ? (
          <>
            <SheetHeader className="border-b border-slate-100 pb-4 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-bold ring-1",
                    cumplido
                      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                      : "bg-violet-50 text-violet-800 ring-violet-100",
                  )}
                >
                  #{objetivo.orden}
                </span>
                {objetivo.app_nombre ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {objetivo.app_nombre}
                  </span>
                ) : null}
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    cumplido
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-violet-50 text-violet-700",
                  )}
                >
                  {objetivo.avance}% completado
                </span>
              </div>
              <SheetTitle className="mt-1 text-lg leading-snug text-slate-900">
                {objetivo.titulo}
              </SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>
                  {objetivo.tareas.length}{" "}
                  {objetivo.tareas.length === 1 ? "tarea" : "tareas"}
                </span>
                {rango ? (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                    {rango}
                  </span>
                ) : null}
              </SheetDescription>
              <div className="mt-2 flex items-center gap-2">
                <div
                  className={cn(
                    "h-2 flex-1 overflow-hidden rounded-full",
                    cumplido ? "bg-emerald-100" : "bg-slate-100",
                  )}
                >
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      cumplido ? "bg-emerald-500" : "bg-violet-500",
                    )}
                    style={{ width: `${Math.min(100, objetivo.avance)}%` }}
                  />
                </div>
                <span className="text-xs font-semibold tabular-nums text-slate-600">
                  {objetivo.avance}%
                </span>
              </div>
            </SheetHeader>

            <div className="space-y-5 px-4 pb-6">
              {objetivo.responsables.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Responsables
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {objetivo.responsables.map((person) => (
                      <span
                        key={person.usuario_id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2.5 text-xs font-medium text-slate-700"
                      >
                        <span
                          className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white",
                            AVATAR_COLORS[person.usuario_id % AVATAR_COLORS.length],
                          )}
                        >
                          {person.initials}
                        </span>
                        {person.nombre}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Descripción
                </p>
                {objetivo.descripcion?.trim() ? (
                  <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                    <ObjetivoDescripcion
                      text={objetivo.descripcion}
                      className="text-sm text-slate-700"
                    />
                  </div>
                ) : (
                  <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
                    Este objetivo no tiene descripción.
                  </p>
                )}
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
