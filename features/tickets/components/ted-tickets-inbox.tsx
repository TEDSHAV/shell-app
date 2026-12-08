"use client";

import { useMemo, useState, useTransition } from "react";
import { CalendarClock } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TareaFormDialog } from "@/features/planificacion/components/tarea-form-dialog";
import type {
  PlanApp,
  PlanObjetivo,
  PlanUsuarioOption,
} from "@/features/planificacion/lib/types";
import {
  reply_ticket,
  update_ticket_requested_at,
} from "../actions/ticket-actions";
import { ESTADO_LABEL, PRIORIDAD_LABEL } from "../lib/labels";
import { ticket_people_meta } from "../lib/ticket-display";
import type { TicketEstado, TicketPrioridad, TicketRow } from "../lib/types";
import { TicketListCard } from "./ticket-list-card";
import { TicketOnBehalfBadge } from "./ticket-on-behalf-badge";
import { TimeFilterControl } from "@/components/time-filter-control";
import { SortControl } from "@/components/sort-control";
import {
  compare_time,
  format_ve_datetime,
  to_ve_datetime_local,
  ve_datetime_local_to_iso,
  type TimeOrder,
} from "@/lib/date-range";
import {
  DEFAULT_TIME_FILTER,
  stamp_for_date_field,
  stamp_in_time_filter,
  type DateField,
  type SortDir,
  type TimeFilterValue,
} from "@/lib/list-time-period";

const ANSWERED = new Set<TicketEstado>(["cerrado", "no_procede", "planificado"]);
const FINISHED = new Set<TicketEstado>(["cerrado", "no_procede"]);

function is_answered(ticket: TicketRow): boolean {
  return ticket.source === "plan" || ANSWERED.has(ticket.estado);
}

function is_finished(ticket: TicketRow): boolean {
  return FINISHED.has(ticket.estado);
}

export function TedTicketsInbox({
  tickets,
  usuarios,
  plan_apps = [],
  objetivos = [],
}: {
  tickets: TicketRow[];
  usuarios: PlanUsuarioOption[];
  plan_apps?: PlanApp[];
  objetivos?: PlanObjetivo[];
}) {
  const router = useRouter();
  const [origen, set_origen] = useState<"Todos" | "nativo" | "plan">("Todos");
  const [estado, set_estado] = useState<TicketEstado | "Todos">("Todos");
  const [prio, set_prio] = useState<TicketPrioridad | "Todos">("Todos");
  const [time, set_time] = useState<TimeFilterValue>(DEFAULT_TIME_FILTER);
  const [date_field, set_date_field] = useState<DateField>("created");
  const [sort_dir, set_sort_dir] = useState<SortDir>("desc");
  const [open, set_open] = useState<TicketRow | null>(null);
  const [placing, set_placing] = useState<TicketRow | null>(null);
  const [respuesta, set_respuesta] = useState("");
  const [decision, set_decision] = useState<"cerrado" | "no_procede" | null>(null);
  const [editing_time, set_editing_time] = useState(false);
  const [requested_at_input, set_requested_at_input] = useState("");
  const [error, set_error] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const filtered = useMemo(() => {
    const order: TimeOrder = sort_dir === "asc" ? "oldest" : "newest";
    const rows = tickets.filter((t) => {
      if (origen !== "Todos" && (t.source ?? "nativo") !== origen) {
        return false;
      }
      if (estado !== "Todos" && t.estado !== estado) return false;
      if (prio !== "Todos" && t.prioridad !== prio) return false;
      const stamp = stamp_for_date_field(date_field, t);
      if (!stamp_in_time_filter(stamp, time)) return false;
      return true;
    });
    return [...rows].sort((a, b) =>
      compare_time(
        stamp_for_date_field(date_field, a),
        stamp_for_date_field(date_field, b),
        order,
      ),
    );
  }, [tickets, estado, prio, origen, time, date_field, sort_dir]);

  function refresh() {
    router.refresh();
  }

  function abrir(ticket: TicketRow) {
    set_open(ticket);
    set_respuesta(ticket.respuesta ?? "");
    set_decision(null);
    set_editing_time(false);
    set_requested_at_input(to_ve_datetime_local(ticket.created_at));
    set_error(null);
  }

  function save_requested_at() {
    if (!open) return;
    const iso = ve_datetime_local_to_iso(requested_at_input);
    if (!iso) {
      set_error("Indica una fecha y hora válidas.");
      return;
    }
    const target = open;
    start(async () => {
      set_error(null);
      const result = await update_ticket_requested_at({
        ticket_id: target.id,
        source: target.source ?? "nativo",
        created_at: iso,
      });
      if (!result.ok) {
        set_error(result.error);
        return;
      }
      set_open((current) =>
        current && current.id === target.id && (current.source ?? "nativo") === (target.source ?? "nativo")
          ? { ...current, created_at: result.created_at }
          : current,
      );
      set_requested_at_input(to_ve_datetime_local(result.created_at));
      set_editing_time(false);
      refresh();
    });
  }

  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    start(async () => {
      set_error(null);
      const result = await fn();
      if (!result.ok) {
        set_error(result.error);
        return;
      }
      set_open(null);
      refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <select
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600"
          value={origen}
          onChange={(e) =>
            set_origen(e.target.value as "Todos" | "nativo" | "plan")
          }
        >
          <option value="Todos">Todos</option>
          <option value="nativo">Nativos</option>
          <option value="plan">Del plan</option>
        </select>
        <select
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600"
          value={estado}
          onChange={(e) => set_estado(e.target.value as TicketEstado | "Todos")}
        >
          <option value="Todos">Estado</option>
          {Object.entries(ESTADO_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600"
          value={prio}
          onChange={(e) => set_prio(e.target.value as TicketPrioridad | "Todos")}
        >
          <option value="Todos">Prioridad</option>
          {Object.entries(PRIORIDAD_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <TimeFilterControl value={time} on_change={set_time} />
          <SortControl
            field={date_field}
            dir={sort_dir}
            on_field={set_date_field}
            on_dir={set_sort_dir}
            fields={["created", "updated"]}
          />
        </div>
      </div>
      <div className="space-y-2.5">
        {filtered.filter((ticket) => !is_answered(ticket)).map((ticket) => (
          <TicketListCard
            key={`${ticket.source ?? "nativo"}-${ticket.id}`}
            ticket={ticket}
            viewer="inbox"
            as="button"
            onClick={() => abrir(ticket)}
          />
        ))}
        {filtered.some(is_answered) ? (
          <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Respondidos
          </p>
        ) : null}
        {filtered.filter(is_answered).map((ticket) => (
          <TicketListCard
            key={`${ticket.source ?? "nativo"}-${ticket.id}`}
            ticket={ticket}
            viewer="inbox"
            struck={is_finished(ticket)}
            as="button"
            onClick={() => abrir(ticket)}
          />
        ))}
        {filtered.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400">
            No hay tickets en este filtro.
          </p>
        ) : null}
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            aria-label="Cerrar"
            onClick={() => set_open(null)}
          />
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <TicketOnBehalfBadge ticket={open} viewer="inbox" />
            </div>
            <h2 className="mt-2 text-lg font-semibold text-slate-900">{open.titulo}</h2>
            <p className="text-[15px] font-semibold text-slate-800">
              {open.app_nombre}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span>
                {ticket_people_meta(open, "inbox")}
                {open.created_at ? ` · ${format_ve_datetime(open.created_at)}` : ""}
              </span>
              {!editing_time ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    set_requested_at_input(to_ve_datetime_local(open.created_at));
                    set_editing_time(true);
                    set_error(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-violet-700 transition hover:bg-violet-50 disabled:opacity-50"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Editar fecha/hora
                </button>
              ) : null}
            </div>
            {editing_time ? (
              <div className="mt-2.5 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
                <Label
                  htmlFor="ticket-requested-at"
                  className="text-xs font-semibold text-slate-700"
                >
                  Fecha y hora de solicitud (hora VE)
                </Label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input
                    id="ticket-requested-at"
                    type="datetime-local"
                    value={requested_at_input}
                    onChange={(event) => set_requested_at_input(event.target.value)}
                    disabled={pending}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-sm focus:border-violet-400 focus:outline-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={pending || !requested_at_input}
                    onClick={save_requested_at}
                    className="h-9 bg-violet-600 text-xs text-white hover:bg-violet-500"
                  >
                    {pending ? "Guardando…" : "Guardar"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      set_editing_time(false);
                      set_error(null);
                    }}
                    className="h-9 text-xs"
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : null}
            <p className="text-xs font-semibold text-violet-700">
              {open.modulo_nombre}
            </p>
            {open.source === "plan" ? (
              <p className="mt-3 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-800">
                Tarea ya cargada en el plan con origen TICKET
                {typeof open.avance === "number" ? ` · ${open.avance}%` : ""}.
              </p>
            ) : (
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">
                {open.descripcion}
              </p>
            )}
            {open.source !== "plan" && !is_answered(open) ? (
              decision ? (
                <div className="mt-4 space-y-2">
                  <Label>
                    {decision === "cerrado"
                      ? "Qué le decimos al solicitante al cerrarlo"
                      : "Qué le decimos al solicitante: no procede"}
                  </Label>
                  <Textarea
                    value={respuesta}
                    onChange={(event) => set_respuesta(event.target.value)}
                    rows={4}
                    autoFocus
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      onClick={() => set_decision(null)}
                    >
                      Volver
                    </Button>
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        run(() =>
                          reply_ticket({
                            ticket_id: open.id,
                            estado: decision,
                            respuesta,
                          }),
                        )
                      }
                    >
                      {decision === "cerrado" ? "Cerrar y avisar" : "Marcar no procede"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button type="button" disabled={pending} onClick={() => set_decision("cerrado")}>
                    Cerrar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => set_decision("no_procede")}
                  >
                    No procede
                  </Button>
                  <Button
                    type="button"
                    className="bg-violet-600 text-white hover:bg-violet-500"
                    disabled={pending || plan_apps.length === 0}
                    onClick={() => {
                      set_placing(open);
                      set_open(null);
                    }}
                  >
                    Al mes
                  </Button>
                </div>
              )
            ) : null}
            {open.eventos.length > 0 ? (
              <ul className="mt-4 space-y-1 border-t pt-3 text-xs text-slate-500">
                {open.eventos.map((evento) => (
                  <li key={evento.id}>
                    {new Date(evento.created_at).toLocaleString("es-VE")} ·{" "}
                    {evento.estado ?? "nota"} · {evento.nota}
                  </li>
                ))}
              </ul>
            ) : null}
            {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
          </div>
        </div>
      ) : null}
      {placing ? (
        <TareaFormDialog
          open
          apps={plan_apps}
          all_modulos={plan_apps.flatMap((app) => app.modulos)}
          preset_app_id={placing.app_id}
          preset_modulo_id={placing.modulo_id}
          preset_titulo={placing.titulo}
          preset_descripcion={placing.descripcion ?? ""}
          preset_origen="TICKET"
          preset_asignado_id={placing.asignado_id}
          preset_ticket_id={placing.id}
          objetivo_choices={[
            { id: null, label: "Plus" },
            ...objetivos.map((item) => ({
              id: item.id,
              label: item.titulo,
            })),
          ]}
          tarea={null}
          usuarios={usuarios}
          onClose={() => set_placing(null)}
          onSaved={() => {
            set_placing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
