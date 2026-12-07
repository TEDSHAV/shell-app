"use client";

import { useState, Fragment } from "react";
import Link from "next/link";
import type { OSIListItem, OSIStatusOption, OSISession, OsiNota } from "@/types/osi";
import { OSI_STATUS_EJECUTADO_ID } from "@/types/osi";
import { formatOsiTableDate } from "@/lib/consulta-osi-dates";
import { formatTimeAmPmEsVe } from "@sha/osi-formato";
import { getOSISessions, checkAllSessionsFinal } from "@/actions/osi";
import SessionExecutionModal, {
  type SessionExecutionConfirmItem,
  type SessionExecutionPayload,
} from "./SessionExecutionModal";
import OSICommentsBadge from "./OSICommentsBadge";
import { CasillaOSI, CasillaTodasOSI, type SeleccionOSI } from "./OSICasillaSeleccion";
import OSINotasModal from "./OSINotasModal";
import OSIGuiaModal from "./OSIGuiaModal";
import { FileText, Loader2, ChevronDown, ChevronRight, MessageSquare, CheckCircle2, EyeOff, Eye as EyeShow, Pencil, StickyNote, Star, Truck, Award } from "lucide-react";
import { GenerateSurveyModal } from "@/features/satisfaccion-clientes/components/GenerateSurveyModal";

interface OSITableProps {
  osis: OSIListItem[];
  loading: boolean;
  fetching?: boolean;
  onCommentsClick: (osi: OSIListItem) => void;
  selectedOSI: OSIListItem | null;
  canChangeStatus: boolean;
  statuses: OSIStatusOption[];
  onStatusChange: (osi: OSIListItem, newStatusId: number) => Promise<{ success: boolean; error?: string }>;
  onSessionStatusChange?: (
    sessionId: number,
    newStatusId: number,
    execution?: SessionExecutionPayload,
  ) => Promise<{ success: boolean; error?: string }>;
  canHideForClient?: boolean;
  onToggleHidden?: (osi: OSIListItem, hidden: boolean) => Promise<{ success: boolean; error?: string }>;
  canAccessSatisfaccion?: boolean;
  onNotasUpdated?: (osiId: number, updatedNotas: OsiNota[]) => void;
  seleccion?: SeleccionOSI;
}

function getNotasTooltip(notas?: OsiNota[]): string {
  if (!notas || notas.length === 0) {
    return "Sin historial de estatus. Clic para ver.";
  }
  const lines = notas.slice(0, 3).map((n) => {
    const autor = n.autorNombre ? `[${n.autorNombre}] ` : "";
    return `• ${autor}${n.nota}`;
  });
  const more =
    notas.length > 3
      ? `\n(+${notas.length - 3} evento${notas.length - 3 === 1 ? "" : "s"} más...)`
      : "";
  return `${notas.length} evento${notas.length === 1 ? "" : "s"} de estatus:\n${lines.join("\n")}${more}\n\nClic para ver historial.`;
}

export default function OSITable({
  osis,
  loading,
  fetching = false,
  onCommentsClick,
  selectedOSI,
  canChangeStatus,
  statuses,
  onStatusChange,
  onSessionStatusChange,
  canHideForClient,
  onToggleHidden,
  canAccessSatisfaccion = false,
  onNotasUpdated,
  seleccion,
}: OSITableProps) {
  const [notasModalOSI, setNotasModalOSI] = useState<OSIListItem | null>(null);
  const [guiaModalOsi, setGuiaModalOsi] = useState<OSIListItem | null>(null);
  const [statusLoadingId, setStatusLoadingId] = useState<number | null>(null);
  const [expandedOSIId, setExpandedOSIId] = useState<number | null>(null);
  const [sessionsByOSI, setSessionsByOSI] = useState<Record<number, OSISession[]>>({});
  const [sessionsLoading, setSessionsLoading] = useState<number | null>(null);
  const [sessionStatusLoading, setSessionStatusLoading] = useState<number | null>(null);
  const [allFinalBanner, setAllFinalBanner] = useState<Record<number, boolean>>({});
  const [hideLoadingId, setHideLoadingId] = useState<number | null>(null);
  const [surveyModalOsi, setSurveyModalOsi] = useState<OSIListItem | null>(null);
  const [executionModalSessions, setExecutionModalSessions] = useState<OSISession[]>([]);
  const [executionModalOsi, setExecutionModalOsi] = useState<OSIListItem | null>(null);
  const [executionModalAlsoUpdateOsi, setExecutionModalAlsoUpdateOsi] =
    useState(false);
  const [executionModalMode, setExecutionModalMode] = useState<"execute" | "edit">(
    "execute",
  );
  const formatDate = (dateString: string | null | undefined) =>
    formatOsiTableDate(dateString);

  const renderDateRange = (
    start: string | null | undefined,
    end: string | null | undefined,
    toneClass = "text-gray-700",
  ) => {
    if (!start && !end) {
      return <span className="text-[11px] text-gray-400">-</span>;
    }
    const effectiveStart = start ?? end!;
    const effectiveEnd = end ?? start!;
    if (effectiveStart === effectiveEnd) {
      return (
        <span className={`text-[11px] leading-tight whitespace-nowrap ${toneClass}`}>
          {formatDate(effectiveStart)}
        </span>
      );
    }
    const startLabel = formatDate(effectiveStart);
    const endLabel = formatDate(effectiveEnd);
    return (
      <div
        className={`text-[11px] leading-tight whitespace-normal ${toneClass}`}
        title={`${startLabel} al ${endLabel}`}
      >
        <div className="whitespace-nowrap">{startLabel}</div>
        <div className="text-[10px] opacity-75 whitespace-nowrap">al {endLabel}</div>
      </div>
    );
  };
  const getStatusInfo = (statusId: number | null) => {
    if (!statusId) return { name: "Sin estado", color: "#9CA3AF" };
    const s = statuses.find((st) => st.id === statusId);
    return { name: s?.nombre_estado || "Desconocido", color: s?.color_hex || "#9CA3AF" };
  };

  const handleToggleExpand = async (osiId: number) => {
    if (expandedOSIId === osiId) {
      setExpandedOSIId(null);
      return;
    }
    setExpandedOSIId(osiId);
    if (!sessionsByOSI[osiId]) {
      setSessionsLoading(osiId);
      try {
        const sessions = await getOSISessions(osiId);
        setSessionsByOSI((prev) => ({ ...prev, [osiId]: sessions }));
      } catch (err) {
        console.error("Error loading sessions:", err);
        setSessionsByOSI((prev) => ({ ...prev, [osiId]: [] }));
      } finally {
        setSessionsLoading(null);
      }
    }
  };

  const formatSessionDateTime = (
    fecha: string | null | undefined,
    hora: string | null | undefined,
    emptyFallback = "—",
  ) => {
    if (!fecha) return emptyFallback;
    const day = formatDate(fecha);
    const time = formatTimeAmPmEsVe(hora);
    return `${day} ${time}`;
  };

  const formatExecutedDate = (session: OSISession) =>
    formatSessionDateTime(session.fecha_ejecutada, session.hora_ejecutada);

  const formatPlannedDate = (session: OSISession) =>
    formatSessionDateTime(session.fecha, session.hora_inicio, "-");

  const formatRescheduledDate = (session: OSISession) => {
    if (session.fecha_reagendada) {
      return formatSessionDateTime(
        session.fecha_reagendada,
        session.hora_reagendada ?? session.hora_inicio,
      );
    }
    if ((session.reagenda_count ?? 0) > 0 && !session.fecha_ejecutada) {
      return "Por confirmar";
    }
    return "—";
  };

  const openExecutionModal = (
    sessions: OSISession[],
    options?: {
      osi?: OSIListItem | null;
      alsoUpdateOsi?: boolean;
      mode?: "execute" | "edit";
    },
  ) => {
    if (sessions.length === 0) return;
    setExecutionModalSessions(sessions);
    setExecutionModalOsi(options?.osi ?? null);
    setExecutionModalAlsoUpdateOsi(Boolean(options?.alsoUpdateOsi));
    setExecutionModalMode(options?.mode ?? "execute");
  };

  const closeExecutionModal = () => {
    setExecutionModalSessions([]);
    setExecutionModalOsi(null);
    setExecutionModalAlsoUpdateOsi(false);
    setExecutionModalMode("execute");
  };

  const loadSessionsForOsi = async (osiId: number): Promise<OSISession[]> => {
    if (sessionsByOSI[osiId]) return sessionsByOSI[osiId];
    setSessionsLoading(osiId);
    try {
      const sessions = await getOSISessions(osiId);
      setSessionsByOSI((prev) => ({ ...prev, [osiId]: sessions }));
      return sessions;
    } catch (err) {
      console.error("Error loading sessions:", err);
      setSessionsByOSI((prev) => ({ ...prev, [osiId]: [] }));
      return [];
    } finally {
      setSessionsLoading(null);
    }
  };

  const applySessionStatusChange = async (
    session: OSISession,
    newStatusId: number,
    execution?: SessionExecutionPayload,
  ) => {
    setSessionStatusLoading(session.id);
    setSessionsByOSI((prev) => ({
      ...prev,
      [session.id_osi]: (prev[session.id_osi] || []).map((s) =>
        s.id === session.id
          ? {
              ...s,
              id_estatus: newStatusId,
              fecha_ejecutada:
                execution?.fecha_ejecutada ??
                (newStatusId === OSI_STATUS_EJECUTADO_ID
                  ? s.fecha_ejecutada
                  : null),
              hora_ejecutada:
                execution?.hora_ejecutada ??
                (newStatusId === OSI_STATUS_EJECUTADO_ID
                  ? s.hora_ejecutada
                  : null),
              ejecutada_en_fecha_planificada:
                execution?.ejecutada_en_fecha_planificada ??
                (newStatusId === OSI_STATUS_EJECUTADO_ID
                  ? s.ejecutada_en_fecha_planificada
                  : null),
            }
          : s,
      ),
    }));
    try {
      if (onSessionStatusChange) {
        const result = await onSessionStatusChange(
          session.id,
          newStatusId,
          execution,
        );
        if (result.success) {
          let updatedSessions: OSISession[] = [];
          setSessionsByOSI((prev) => {
            updatedSessions = (prev[session.id_osi] || []).map((s) =>
              s.id === session.id
                ? {
                    ...s,
                    id_estatus: newStatusId,
                    fecha_ejecutada: execution?.fecha_ejecutada ?? null,
                    hora_ejecutada: execution?.hora_ejecutada ?? null,
                    ejecutada_en_fecha_planificada:
                      execution?.ejecutada_en_fecha_planificada ?? null,
                  }
                : s,
            );
            return { ...prev, [session.id_osi]: updatedSessions };
          });
          const statusIds = updatedSessions
            .map((s) => s.id_estatus)
            .filter((id): id is number => id !== null);
          const check = await checkAllSessionsFinal(
            updatedSessions.length,
            statusIds,
          );
          setAllFinalBanner((prev) => ({
            ...prev,
            [session.id_osi]: check.allFinal,
          }));
          return result;
        }
        setSessionsByOSI((prev) => ({
          ...prev,
          [session.id_osi]: (prev[session.id_osi] || []).map((s) =>
            s.id === session.id ? session : s,
          ),
        }));
        console.error("Error changing session status:", result.error);
        return result;
      }
      return { success: false, error: "Sin handler de sesión" };
    } catch (err) {
      setSessionsByOSI((prev) => ({
        ...prev,
        [session.id_osi]: (prev[session.id_osi] || []).map((s) =>
          s.id === session.id ? session : s,
        ),
      }));
      console.error("Error changing session status:", err);
      return { success: false, error: "Error inesperado" };
    } finally {
      setSessionStatusLoading(null);
    }
  };

  const handleSessionStatusSelect = async (
    session: OSISession,
    newStatusId: number,
  ) => {
    if (session.id_estatus === newStatusId) return;
    if (newStatusId === OSI_STATUS_EJECUTADO_ID) {
      openExecutionModal([session]);
      return;
    }
    await applySessionStatusChange(session, newStatusId);
  };

  const handleStatusSelect = async (osi: OSIListItem, newStatusId: number) => {
    if (!osi.id_osi || osi.id_estatus === newStatusId) return;

    if (newStatusId === OSI_STATUS_EJECUTADO_ID) {
      const nro = String(osi.nro_osi ?? "").trim();
      if (/^PEN-\d+$/i.test(nro)) {
        alert(
          "No se puede marcar como Ejecutada: la OSI aún tiene correlativo pendiente (PEN-). Debe emitirse primero desde Negocios/Ingeniería.",
        );
        return;
      }
      setStatusLoadingId(osi.id_osi);
      try {
        const sessions = await loadSessionsForOsi(osi.id_osi);
        if (sessions.length >= 1) {
          setExpandedOSIId(osi.id_osi);
          openExecutionModal(sessions, { osi, alsoUpdateOsi: true });
          return;
        }
        await onStatusChange(osi, newStatusId);
      } finally {
        setStatusLoadingId(null);
      }
      return;
    }

    setStatusLoadingId(osi.id_osi);
    try {
      await onStatusChange(osi, newStatusId);
    } finally {
      setStatusLoadingId(null);
    }
  };

  const handleExecutionModalConfirm = async (
    items: SessionExecutionConfirmItem[],
  ) => {
    const byId = new Map(items.map((item) => [item.sessionId, item]));
    for (const session of executionModalSessions) {
      const payload = byId.get(session.id);
      if (!payload) continue;
      const result = await applySessionStatusChange(
        session,
        OSI_STATUS_EJECUTADO_ID,
        {
          fecha_ejecutada: payload.fecha_ejecutada,
          hora_ejecutada: payload.hora_ejecutada,
          ejecutada_en_fecha_planificada:
            payload.ejecutada_en_fecha_planificada,
        },
      );
      if (!result.success) {
        throw new Error(result.error || "Error al actualizar sesión");
      }
    }

    if (executionModalAlsoUpdateOsi && executionModalOsi) {
      const result = await onStatusChange(
        executionModalOsi,
        OSI_STATUS_EJECUTADO_ID,
      );
      if (!result.success) {
        throw new Error(result.error || "Error al actualizar la OSI");
      }
    }
  };

  const handleToggleHidden = async (osi: OSIListItem) => {
    if (!osi.id_osi || !onToggleHidden) return;
    setHideLoadingId(osi.id_osi);
    try {
      await onToggleHidden(osi, !osi.oculto_para_cliente);
    } finally {
      setHideLoadingId(null);
    }
  };

  if (loading && (!osis || osis.length === 0)) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8">
        <div className="flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-2 text-gray-500">Cargando OSIs...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!osis || osis.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 mb-4">
            <FileText className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No se encontraron OSIs
          </h3>
          <p className="text-gray-500 max-w-md mx-auto">
            Intenta ajustar los filtros de búsqueda para ver resultados.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto relative">
      {fetching && (
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-blue-100 overflow-hidden z-10">
          <div className="h-full bg-blue-600 animate-pulse" style={{ width: "40%" }} />
        </div>
      )}
      <table className="w-full min-w-[920px] table-fixed">
        <thead className="bg-gray-50 border-b border-gray-200">
          <tr>
            <th className="px-1 py-2 w-11"><CasillaTodasOSI seleccion={seleccion} ids={osis.map((o) => o.id_osi).filter((id): id is number => !!id)} /></th>
            <th className="px-1 py-2 w-[66px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap">
              OSI
            </th>
            <th className="px-1.5 py-2 text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide">
              Empresa
            </th>
            <th className="px-1.5 py-2 text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide">
              Servicio
            </th>
            <th className="px-1 py-2 w-[72px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap">
              Ciudad
            </th>
            <th className="px-1 py-2 w-[78px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap">
              Ejecutivo
            </th>
            <th className="px-1 py-2 w-[70px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap" title="Fecha de emisión de la OSI">
              F. Emisión
            </th>
            <th className="px-1 py-2 w-[70px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap" title="Fecha planificada">
              F. Planif.
            </th>
            <th className="px-1 py-2 w-[70px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap" title="Fecha reagendada">
              F. Reag.
            </th>
            <th className="px-1 py-2 w-[70px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap" title="Fecha ejecutada">
              F. Ejec.
            </th>
            <th className="px-0.5 py-2 w-[36px] text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap" title="Participantes">
              Part.
            </th>
            <th className="px-0.5 py-2 w-[32px] text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap" title="Sesiones">
              Ses.
            </th>
            <th className="px-1 py-2 w-[82px] text-left text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap">
              Estado
            </th>
            <th className="px-1 py-2 w-[78px] text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap">
              Acción
            </th>
          </tr>
        </thead>
        <tbody className={`divide-y divide-gray-100 transition-opacity ${fetching ? "opacity-60" : ""}`}>
          {osis.map((osi, index) => {
            const isSelected = selectedOSI?.id_osi === osi.id_osi && selectedOSI?.nro_osi === osi.nro_osi;
            const isExpanded = expandedOSIId === osi.id_osi;
            const isHidden = osi.oculto_para_cliente;
            return (
            <Fragment key={`${osi.id_osi}-${osi.nro_osi}-${index}`}>
            <tr
              className={`transition-colors border-l-2 ${
                isSelected
                  ? "bg-blue-50 border-l-blue-500"
                  : "hover:bg-blue-50 border-l-transparent"
              }`}
            >
              <td className="px-1 py-2 w-11 whitespace-nowrap">
                <div className="inline-flex items-center gap-0.5">
                  <CasillaOSI seleccion={seleccion} id={osi.id_osi} />
                  {osi.id_osi && osi.total_sesiones !== null && osi.total_sesiones >= 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleExpand(osi.id_osi!);
                      }}
                      className="p-0.5 rounded hover:bg-gray-200 transition-colors cursor-pointer"
                      title={isExpanded ? "Contraer sesiones" : "Expandir sesiones"}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 text-gray-500" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
                      )}
                    </button>
                  )}
                </div>
              </td>
              <td className="px-1 py-2 w-[66px]">
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs font-semibold text-gray-900 whitespace-nowrap">
                    {osi.nro_osi || "-"}
                  </span>
                  {isHidden && (
                    <span className="inline-flex items-center gap-0.5 px-1 py-px rounded text-[8px] font-bold uppercase tracking-wide bg-red-100 text-red-700 whitespace-nowrap leading-none">
                      <EyeOff className="h-2 w-2 shrink-0" />
                      Oculto
                    </span>
                  )}
                  {(osi.certificados_count ?? 0) > 0 && (
                    <span
                      title={osi.certificados_count === 1 ? "1 certificado listo" : `${osi.certificados_count} certificados listos`}
                      className="inline-flex items-center gap-0.5 px-1 py-px rounded text-[8px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 whitespace-nowrap leading-none"
                    >
                      <Award className="h-2 w-2 shrink-0" />
                      Cert.
                    </span>
                  )}
                  {osi.nro_guia_zoom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGuiaModalOsi(osi);
                      }}
                      title={`Guía de envío Zoom: ${osi.nro_guia_zoom} — Clic para ver detalles`}
                      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[8px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70 hover:bg-indigo-100 hover:border-indigo-300 transition-colors cursor-pointer max-w-full truncate"
                    >
                      <Truck className="h-2.5 w-2.5 text-indigo-600 shrink-0" />
                      <span className="font-mono truncate">{osi.nro_guia_zoom}</span>
                    </button>
                  )}
                </div>
              </td>
              <td className="px-1.5 py-2">
                <span className="text-xs text-gray-800 whitespace-normal break-words leading-tight block">
                  {osi.nombre_empresa || "-"}
                </span>
              </td>
              <td className="px-1.5 py-2">
                <div className="flex flex-col min-w-0">
                  <span
                    className="text-xs text-gray-900 whitespace-normal break-words leading-tight block"
                    title={osi.servicio || undefined}
                  >
                    {osi.servicio || "-"}
                  </span>
                  {osi.tipo_servicio && (
                    <span className="text-[10px] text-gray-500 truncate">
                      {osi.tipo_servicio}
                    </span>
                  )}
                </div>
              </td>
              <td className="px-1 py-2 w-[72px]">
                <span className="text-[11px] text-gray-700 whitespace-normal break-words leading-tight block">
                  {osi.ciudad_ejecucion || "-"}
                </span>
              </td>
              <td className="px-1 py-2 w-[78px]">
                <span className="text-[11px] text-gray-700 whitespace-normal break-words leading-tight block">
                  {osi.ejecutivo_negocios || "-"}
                </span>
              </td>
              <td className="px-1 py-2 w-[70px] whitespace-nowrap">
                <span className="text-[11px] text-gray-600">
                  {formatDate(osi.fecha_emision)}
                </span>
              </td>
              <td className="px-1 py-2 w-[70px]">
                {renderDateRange(
                  osi.fecha_planificada_inicio ?? osi.fecha_inicio_real,
                  osi.fecha_planificada_fin ?? osi.fecha_fin_real,
                  "text-gray-700",
                )}
              </td>
              <td className="px-1 py-2 w-[70px]">
                {osi.fecha_reagendada_inicio ? (
                  <div>
                    {renderDateRange(
                      osi.fecha_reagendada_inicio,
                      osi.fecha_reagendada_fin,
                      "text-violet-700 font-medium",
                    )}
                    {osi.reagendada_por_confirmar && (
                      <div className="text-[9.5px] text-violet-600 leading-tight">+ por conf.</div>
                    )}
                  </div>
                ) : osi.reagendada_por_confirmar ? (
                  <span className="inline-flex items-center px-1 py-0.5 rounded text-[9.5px] leading-tight text-center font-medium bg-violet-50 text-violet-700 border border-violet-200 whitespace-normal">
                    Por confirmar
                  </span>
                ) : (
                  <span className="text-[11px] text-gray-400">-</span>
                )}
              </td>
              <td className="px-1 py-2 w-[70px]">
                {osi.fecha_ejecutada_inicio ? (
                  <div>
                    {renderDateRange(
                      osi.fecha_ejecutada_inicio,
                      osi.fecha_ejecutada_fin,
                      "text-emerald-700 font-medium",
                    )}
                    {(osi.total_sesiones ?? 0) > 1 &&
                      (osi.sesiones_ejecutadas_count ?? 0) < (osi.total_sesiones ?? 0) && (
                        <div className="text-[9.5px] text-gray-500 leading-tight">
                          ({osi.sesiones_ejecutadas_count}/{osi.total_sesiones})
                        </div>
                      )}
                  </div>
                ) : (
                  <span className="text-[11px] text-gray-400">-</span>
                )}
              </td>
              <td className="px-0.5 py-2 w-[36px] text-center">
                <span className="text-xs text-gray-700">
                  {osi.participantes ?? "-"}
                </span>
              </td>
              <td className="px-0.5 py-2 w-[32px] text-center">
                <span className="text-xs text-gray-700">
                  {osi.total_sesiones ?? osi.sesiones_ejecucion ?? "-"}
                </span>
              </td>
              <td className="px-1 py-2 w-[82px]">
                {canChangeStatus && osi.id_osi ? (
                  <div className="relative inline-block max-w-full">
                    {statusLoadingId === osi.id_osi ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-gray-500">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        ...
                      </span>
                    ) : (
                      <div
                        className="relative inline-flex items-center rounded-full transition-opacity hover:opacity-80 max-w-full"
                        style={{
                          backgroundColor: `${osi.status_color}20`,
                          border: `1px solid ${osi.status_color}60`,
                        }}
                      >
                        <select
                          value={osi.id_estatus ?? undefined}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleStatusSelect(osi, parseInt(e.target.value));
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="text-[9.5px] font-bold uppercase rounded-full pl-1.5 pr-4 py-0.5 text-center border-0 cursor-pointer focus:ring-2 focus:ring-blue-400 focus:outline-none appearance-none bg-transparent max-w-full truncate"
                          style={{
                            color: osi.status_color,
                          }}
                          title={`${osi.status_name}${osi.notas && osi.notas.length > 0 ? ` — Última nota: ${osi.notas[0].nota}` : ""} — Click para cambiar`}
                        >
                        {statuses.map((status) => (
                          <option
                            key={status.id}
                            value={status.id}
                            style={{
                              backgroundColor: "white",
                              color: "#374151",
                              textTransform: "none",
                              fontWeight: "normal",
                              fontSize: "12px",
                            }}
                          >
                            {status.nombre_estado}
                          </option>
                        ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 h-3 w-3"
                          style={{ color: osi.status_color }}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <span
                    className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase whitespace-normal text-center leading-tight"
                    style={{
                      backgroundColor: `${osi.status_color}20`,
                      color: osi.status_color,
                    }}
                    title={
                      osi.notas && osi.notas.length > 0
                        ? `${osi.status_name} — Última nota: ${osi.notas[0].nota}`
                        : osi.status_name
                    }
                  >
                    {osi.status_name}
                  </span>
                )}
              </td>
              <td className="px-1 py-2 w-[78px] text-center">
                <div className="inline-flex flex-wrap items-center justify-center gap-1">
                  <Link
                    href={`/consulta-osi/preview/${osi.id_osi}`}
                    className="inline-flex items-center justify-center rounded border border-gray-200 p-1 text-blue-700 hover:bg-blue-50 transition-colors"
                    title="Ver formato OSI"
                  >
                    <FileText className="h-3 w-3" />
                  </Link>
                  {osi.id_osi && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setNotasModalOSI(osi);
                      }}
                      className={`relative inline-flex items-center justify-center rounded border p-1 transition-colors cursor-pointer ${
                        (osi.notas?.length ?? 0) > 0
                          ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                          : "border-gray-200 text-gray-500 hover:bg-gray-50"
                      }`}
                      title={getNotasTooltip(osi.notas)}
                    >
                      <StickyNote className="h-3 w-3" />
                      {(osi.notas?.length ?? 0) > 0 && (
                        <span className="ml-0.5 text-[9px] font-bold leading-none">
                          {osi.notas!.length}
                        </span>
                      )}
                    </button>
                  )}
                  {osi.nro_guia_zoom && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setGuiaModalOsi(osi);
                      }}
                      className="inline-flex items-center justify-center rounded border border-indigo-200 p-1 text-indigo-600 bg-indigo-50/60 hover:bg-indigo-100 hover:text-indigo-800 transition-colors cursor-pointer"
                      title={`Guía Zoom: ${osi.nro_guia_zoom} — Clic para ver detalles`}
                    >
                      <Truck className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      onCommentsClick(osi);
                    }}
                    className="relative inline-flex items-center justify-center rounded border border-gray-200 p-1 text-green-700 hover:bg-green-50 transition-colors"
                    title={osi.comentarios_count ? `Comentarios (${osi.comentarios_count})` : "Comentarios"}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <OSICommentsBadge count={osi.comentarios_count} />
                  </button>
                  {canAccessSatisfaccion && (
                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        setSurveyModalOsi(osi);
                      }}
                      className="inline-flex items-center justify-center rounded border border-gray-200 p-1 text-amber-600 hover:bg-amber-50 transition-colors"
                      title="Encuesta de Satisfacción del Cliente"
                    >
                      <Star className="h-3 w-3" />
                    </button>
                  )}
                  {canHideForClient && osi.id_osi && onToggleHidden && (
                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        handleToggleHidden(osi);
                      }}
                      disabled={hideLoadingId === osi.id_osi}
                      className={`inline-flex items-center justify-center rounded border p-1 transition-colors disabled:opacity-50 ${
                        isHidden
                           ? "border-amber-300 text-amber-700 hover:bg-amber-50"
                          : "border-red-200 text-red-700 hover:bg-red-50"
                      }`}
                      title={isHidden ? "Mostrar para cliente" : "Ocultar para cliente"}
                    >
                      {hideLoadingId === osi.id_osi ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isHidden ? (
                        <EyeShow className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>
              </td>
            </tr>
            {isExpanded && osi.id_osi && (
              sessionsLoading === osi.id_osi ? (
                <tr className="bg-gray-50/50">
                  <td colSpan={14} className="px-2 py-2">
                    <div className="flex items-center gap-2 text-xs text-gray-500 pl-10">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Cargando sesiones...
                    </div>
                  </td>
                </tr>
              ) : (sessionsByOSI[osi.id_osi] || []).length === 0 ? (
                <tr className="bg-gray-50/50">
                  <td colSpan={14} className="px-2 py-2">
                    <p className="text-xs text-gray-500 italic pl-10">Esta OSI no tiene sesiones registradas.</p>
                  </td>
                </tr>
              ) : (
                <>
                  {/* Session header row — aligned with outer table columns */}
                  <tr className="bg-gray-100 border-y border-gray-200">
                    <td className="px-1 py-1.5 w-11"></td>
                    <td className="px-1 py-1.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Sesión</td>
                    <td className="px-1.5 py-1.5"></td>
                    <td className="px-1.5 py-1.5"></td>
                    <td className="px-1 py-1.5"></td>
                    <td className="px-1 py-1.5"></td>
                    <td className="px-1 py-1.5"></td>
                    <td className="px-1 py-1.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider">F. Planif.</td>
                    <td className="px-1 py-1.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider">F. Reag.</td>
                    <td className="px-1 py-1.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider">F. Ejec.</td>
                    <td className="px-0.5 py-1.5"></td>
                    <td className="px-0.5 py-1.5"></td>
                    <td className="px-1 py-1.5 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Estado</td>
                    <td className="px-1 py-1.5"></td>
                  </tr>
                  {/* Session data rows */}
                  {(sessionsByOSI[osi.id_osi] || []).map((session) => {
                    const sessionNote = osi.notas?.find((n) => {
                      const text = n.nota.toLowerCase();
                      return (
                        text.includes(`sesión ${session.nro_sesion}`) ||
                        text.includes(`sesion ${session.nro_sesion}`) ||
                        text.includes(`sesión #${session.nro_sesion}`) ||
                        text.includes(`sesion #${session.nro_sesion}`)
                      );
                    });
                    const sessionNoteTooltip = sessionNote
                      ? `Nota de sesión: ${sessionNote.autorNombre ? `[${sessionNote.autorNombre}] ` : ""}${sessionNote.nota}`
                      : undefined;
                    const reschedText = formatRescheduledDate(session);

                    return (
                    <tr key={session.id} className="bg-gray-50/50 border-b border-gray-100">
                      <td className="px-1 py-1.5 w-11"></td>
                      <td className="px-1 py-1.5 text-xs font-medium text-gray-700 whitespace-normal break-words leading-tight" title={session.salon ?? undefined}>#{session.nro_sesion}{session.salon ? <span className="ml-1 font-normal text-gray-500">· {session.salon}</span> : null}</td>
                      <td className="px-1.5 py-1.5"></td>
                      <td className="px-1.5 py-1.5"></td>
                      <td className="px-1 py-1.5"></td>
                      <td className="px-1 py-1.5"></td>
                      <td className="px-1 py-1.5"></td>
                      <td className="px-1 py-1.5 text-[11px] text-gray-600 whitespace-normal leading-tight">{formatPlannedDate(session)}</td>
                      <td className="px-1 py-1.5 text-[11px] whitespace-normal leading-tight">
                        {reschedText === "Por confirmar" ? (
                          <span className="inline-flex items-center px-1 py-0.5 rounded text-[9.5px] font-medium bg-violet-50 text-violet-700 border border-violet-200 text-center">
                            Por confirmar
                          </span>
                        ) : reschedText === "—" ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          <span className="text-violet-700 font-medium">{reschedText}</span>
                        )}
                      </td>
                      <td className="px-1 py-1.5 text-[11px] text-gray-600 whitespace-normal leading-tight">
                        <div className="inline-flex items-center gap-1 flex-wrap">
                          <span>{formatExecutedDate(session)}</span>
                          {canChangeStatus && onSessionStatusChange && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openExecutionModal([session], { mode: "edit" });
                              }}
                              className="inline-flex items-center justify-center rounded p-0.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              title="Editar fecha ejecutada"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-0.5 py-1.5"></td>
                      <td className="px-0.5 py-1.5"></td>
                      <td className="px-2 py-1.5">
                        <div className="inline-flex items-center gap-1">
                          {canChangeStatus && onSessionStatusChange ? (
                            <div className="relative inline-block">
                              {sessionStatusLoading === session.id ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] text-gray-500">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  ...
                                </span>
                              ) : (
                                <div
                                  className="relative inline-flex items-center rounded-full transition-opacity hover:opacity-80"
                                  style={{
                                    backgroundColor: `${getStatusInfo(session.id_estatus).color}20`,
                                    border: `1px solid ${getStatusInfo(session.id_estatus).color}60`,
                                  }}
                                >
                                  <select
                                    value={session.id_estatus ?? ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val) handleSessionStatusSelect(session, parseInt(val));
                                    }}
                                    className="text-[10px] font-bold uppercase rounded-full pl-2 pr-5 py-0.5 text-center border-0 cursor-pointer focus:ring-2 focus:ring-blue-400 focus:outline-none appearance-none bg-transparent min-w-[55px]"
                                    style={{ color: getStatusInfo(session.id_estatus).color }}
                                    title={`${getStatusInfo(session.id_estatus).name}${sessionNote ? ` — ${sessionNote.nota}` : ""} — Click para cambiar`}
                                  >
                                    <option value="" style={{ backgroundColor: "white", color: "#374151", textTransform: "none", fontWeight: "normal", fontSize: "12px" }}>
                                      Sin estado
                                    </option>
                                    {statuses.map((status) => (
                                      <option
                                        key={status.id}
                                        value={status.id}
                                        style={{ backgroundColor: "white", color: "#374151", textTransform: "none", fontWeight: "normal", fontSize: "12px" }}
                                      >
                                        {status.nombre_estado}
                                      </option>
                                    ))}
                                  </select>
                                  <ChevronDown
                                    className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 h-3 w-3"
                                    style={{ color: getStatusInfo(session.id_estatus).color }}
                                  />
                                </div>
                              )}
                            </div>
                          ) : (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap"
                              style={{
                                backgroundColor: `${getStatusInfo(session.id_estatus).color}20`,
                                color: getStatusInfo(session.id_estatus).color,
                              }}
                              title={`${getStatusInfo(session.id_estatus).name}${sessionNote ? ` — ${sessionNote.nota}` : ""}`}
                            >
                              {getStatusInfo(session.id_estatus).name}
                            </span>
                          )}
                          {sessionNoteTooltip && (
                            <span
                              className="inline-flex items-center text-amber-600 hover:text-amber-700 cursor-help"
                              title={sessionNoteTooltip}
                            >
                              <StickyNote className="h-3 w-3 shrink-0" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5"></td>
                    </tr>
                    );
                  })}
                  {allFinalBanner[osi.id_osi] && (
                    <tr className="bg-gray-50/50">
                      <td colSpan={14} className="px-2 py-2">
                        <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-300 rounded text-xs text-amber-800">
                          <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                          <span>Todas las sesiones están en estado final.</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const finalStatus = statuses.find((s) => s.es_estado_final);
                              if (finalStatus && osi.id_osi) {
                                handleStatusSelect(osi, finalStatus.id);
                              }
                            }}
                            className="ml-auto px-2 py-0.5 text-[10px] font-bold uppercase rounded border border-amber-400 text-amber-800 hover:bg-amber-100 transition-colors"
                          >
                            Actualizar OSI
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              )
            )}
            </Fragment>
            );
          })}
        </tbody>
      </table>
      <SessionExecutionModal
        open={executionModalSessions.length > 0}
        sessions={executionModalSessions}
        osiLabel={executionModalOsi?.nro_osi}
        mode={executionModalMode}
        onClose={closeExecutionModal}
        onConfirm={handleExecutionModalConfirm}
      />
      <OSINotasModal
        osi={notasModalOSI}
        open={Boolean(notasModalOSI)}
        onClose={() => setNotasModalOSI(null)}
        onNotasUpdated={(osiId, updatedNotas) => {
          onNotasUpdated?.(osiId, updatedNotas);
          setNotasModalOSI((prev) =>
            prev && prev.id_osi === osiId ? { ...prev, notas: updatedNotas } : prev,
          );
        }}
      />
      {Boolean(surveyModalOsi) && (
        <GenerateSurveyModal
          isOpen={true}
          onClose={() => setSurveyModalOsi(null)}
          initialOsi={
            surveyModalOsi
              ? {
                  id_osi: surveyModalOsi.id_osi,
                  nro_osi: surveyModalOsi.nro_osi,
                  nombre_empresa: surveyModalOsi.nombre_empresa,
                  servicio: surveyModalOsi.servicio,
                  tipo_servicio: surveyModalOsi.tipo_servicio,
                  ejecutivo_negocios: surveyModalOsi.ejecutivo_negocios,
                  ciudad_ejecucion: surveyModalOsi.ciudad_ejecucion,
                  fecha_servicio: surveyModalOsi.fecha_inicio_real,
                }
              : undefined
          }
        />
      )}
      <OSIGuiaModal
        osi={guiaModalOsi}
        open={Boolean(guiaModalOsi)}
        onClose={() => setGuiaModalOsi(null)}
      />
    </div>
  );
}
