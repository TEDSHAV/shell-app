"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import {
  getEventoOsiParaModal,
  type EventoModalPayload,
} from "@/features/osi-calendario/actions/calendario-actions";
import EventoDetalle, {
  type PasoAccion,
} from "@/features/osi-calendario/components/EventoDetalle";
import type { AccionSesion } from "@/features/osi-calendario/lib/types";
import { getActiveFrameWindow } from "@/lib/active-frame-window";

const VALID_ACCIONES = new Set<AccionSesion>(["ejecutar", "reagendar", "no_ejecutar"]);

/**
 * Puente en Shell que permite a cualquier app embebida (como SGestion / Cierre Anual)
 * abrir el modal nativo EventoDetalle del Calendario de Servicios sobrepuesto encima de la vista actual,
 * preseleccionando opcionalmente la acción (ejecutar, reagendar, no_ejecutar).
 */
export function ShellOsiModalBridge() {
  const [loading, set_loading] = useState(false);
  const [payload, set_payload] = useState<EventoModalPayload | null>(null);
  const [paso_inicial, set_paso_inicial] = useState<PasoAccion | null>(null);
  const [toast_msg, set_toast_msg] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  useEffect(() => {
    if (!toast_msg) return;
    const t = setTimeout(() => set_toast_msg(null), 4000);
    return () => clearTimeout(t);
  }, [toast_msg]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "SHELL_OPEN_OSI_EVENT_MODAL") return;
      const osiId = Number(event.data.osiId ?? 0);
      if (!Number.isInteger(osiId) || osiId <= 0) return;

      const sesionRaw = Number(event.data.sesionId ?? 0);
      const sesionId = Number.isInteger(sesionRaw) && sesionRaw > 0 ? sesionRaw : null;
      const accionRaw = typeof event.data.accion === "string" ? event.data.accion : null;
      const paso: PasoAccion | null =
        accionRaw && VALID_ACCIONES.has(accionRaw as AccionSesion)
          ? { accion: accionRaw as AccionSesion }
          : null;

      set_loading(true);
      set_paso_inicial(paso);
      void getEventoOsiParaModal(osiId, sesionId).then((res) => {
        set_loading(false);
        if (!res.ok) {
          set_toast_msg({ text: res.error, tone: "err" });
          const win = getActiveFrameWindow();
          if (win) {
            win.postMessage({ type: "SHELL_OSI_EVENT_MODAL_ERROR", error: res.error }, "*");
          }
          return;
        }
        set_payload(res.data);
      });
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const notifyIframe = (updated: boolean) => {
    const win = getActiveFrameWindow();
    if (win) {
      win.postMessage(
        { type: "SHELL_OSI_EVENT_MODAL_DONE", updated, osiId: payload?.evento.id_osi ?? null },
        "*",
      );
    }
  };

  return (
    <>
      {loading ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-700 shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin text-[#0C3F69]" />
            Cargando servicio…
          </div>
        </div>
      ) : null}

      <EventoDetalle
        evento={payload?.evento ?? null}
        mes={payload?.mes ?? ""}
        hoy={payload?.hoy ?? ""}
        permisos={payload?.permisos ?? { ejecutar: false, reagendar: false, cancelar: false }}
        pasoInicial={paso_inicial}
        onClose={() => {
          set_payload(null);
          set_paso_inicial(null);
        }}
        onDone={(mensaje) => {
          notifyIframe(true);
          set_payload(null);
          set_paso_inicial(null);
          set_toast_msg({ text: mensaje, tone: "ok" });
        }}
        onComments={() => {
          /* Los comentarios se consultan desde la ficha de la OSI */
        }}
      />

      {toast_msg ? (
        <div
          className={`fixed bottom-4 right-4 z-50 max-w-md rounded-xl border px-4 py-3 text-xs font-medium shadow-xl ${
            toast_msg.tone === "err"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {toast_msg.text}
        </div>
      ) : null}
    </>
  );
}
