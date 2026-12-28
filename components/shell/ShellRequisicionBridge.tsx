"use client";

import { useEffect } from "react";
import {
  approveRequisicionByCoordinador,
  approveRequisicionByLider,
  markAllItemsVerificadas,
  rejectRequisicionByCoordinador,
  rejectRequisicionByLider,
  setRequisicionEstatus,
} from "@/actions/requisiciones";
import { apps } from "@/config/apps";

type RequisicionBridgeAction =
  | "aprobar_coordinador"
  | "rechazar_coordinador"
  | "aprobar_lider"
  | "rechazar_lider"
  | "procesar"
  | "rechazar_admin";

interface RequisicionBridgeMessage {
  type: "SHELL_REQUISICION_ACTION";
  requestId: string;
  action: RequisicionBridgeAction;
  requisicionIds: number[];
  motivo?: string;
}

function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  if (typeof window !== "undefined") origins.add(window.location.origin);
  for (const app of apps) {
    if (!app.upstreamUrl) continue;
    try {
      origins.add(new URL(app.upstreamUrl).origin);
    } catch {
      // ignore invalid upstreamUrl
    }
  }
  return origins;
}

export function ShellRequisicionBridge() {
  useEffect(() => {
    const allowedOrigins = getAllowedOrigins();

    const handleMessage = async (event: MessageEvent) => {
      if (!allowedOrigins.has(event.origin)) return;
      const data = event.data as Partial<RequisicionBridgeMessage> | null;
      if (!data || data.type !== "SHELL_REQUISICION_ACTION") return;

      const source = event.source as Window | null;
      const requestId = String(data.requestId ?? "");
      const ids = Array.isArray(data.requisicionIds)
        ? data.requisicionIds
            .map((x) => Number(x))
            .filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const motivo = String(data.motivo ?? "").trim();

      const reply = (payload: {
        ok: boolean;
        okCount?: number;
        failCount?: number;
        error?: string;
      }) => {
        try {
          source?.postMessage(
            {
              type: "SHELL_REQUISICION_ACTION_RESULT",
              requestId,
              ...payload,
            },
            event.origin,
          );
        } catch {
          // ignore cross-origin postMessage errors
        }
      };

      if (!data.action || ids.length === 0) {
        reply({ ok: false, error: "Solicitud de acción inválida." });
        return;
      }

      let okCount = 0;
      let failCount = 0;
      let firstError: string | undefined;

      for (const id of ids) {
        try {
          if (data.action === "aprobar_coordinador") {
            await approveRequisicionByCoordinador(id);
          } else if (data.action === "rechazar_coordinador") {
            await rejectRequisicionByCoordinador(id, motivo || "Rechazada en cierre anual 2026");
          } else if (data.action === "aprobar_lider") {
            await approveRequisicionByLider(id);
          } else if (data.action === "rechazar_lider") {
            await rejectRequisicionByLider(id, motivo || "Rechazada en cierre anual 2026");
          } else if (data.action === "procesar") {
            try {
              await markAllItemsVerificadas(id);
            } catch {
              // Puede ser interna con entrega de depósito; setRequisicionEstatus validará.
            }
            await setRequisicionEstatus(id, "procesada");
          } else if (data.action === "rechazar_admin") {
            await setRequisicionEstatus(
              id,
              "rechazada",
              motivo || "Rechazada en cierre anual 2026",
            );
          }
          okCount += 1;
        } catch (err) {
          failCount += 1;
          if (!firstError) {
            firstError =
              err instanceof Error ? err.message : "No se pudo ejecutar la acción.";
          }
        }
      }

      if (okCount === 0 && firstError) {
        reply({ ok: false, okCount, failCount, error: firstError });
      } else {
        reply({ ok: true, okCount, failCount, error: firstError });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return null;
}
