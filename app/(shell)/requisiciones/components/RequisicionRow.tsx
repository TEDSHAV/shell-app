"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { deleteRequisicionRecord, setRequisicionEstatus, acknowledgeRequisicionReceipt, approveRequisicionByCoordinador, rejectRequisicionByCoordinador, approveRequisicionByLider, rejectRequisicionByLider } from "@/actions/requisiciones";
import { Eye, Edit, Trash2, Lock, CheckCircle2, Undo2, XCircle, CalendarClock, AlertTriangle, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { mapGerenciaSolicitante, getRequisicionDisplayDate, deptInList, isLiderGatePending, skipsCoordinadorGate, admin_tramite_blocked_reason } from "@/lib/requisiciones-gerencia";
import { es_req_interna } from "@/features/requisiciones/lib/req-destino";
import { SaltarCoordinadorButton } from "@/features/requisiciones/components/req-saltar-coordinador-button";
import MotivoModal from "./MotivoModal";
import type { RequisicionItem } from "@/types/requisiciones";
import { format_entregado_ratio } from "@/lib/requisiciones-entrega";

export default function RequisicionRow({
  record,
  isAdminView = false,
  osiLookup,
  isCoordinador = false,
  coordinadorDepts = [],
  isLider = false,
  liderDepts = [],
  canSaltarCoordinador = false,
}: {
  record: any;
  isAdminView?: boolean;
  osiLookup?: Map<number, string>;
  isCoordinador?: boolean;
  /** Departments covered by the viewer's authprisma coordinador role. */
  coordinadorDepts?: string[];
  isLider?: boolean;
  /** All departments inside the gerencia(s) the current user leads. */
  liderDepts?: string[];
  canSaltarCoordinador?: boolean;
}) {
  const router = useRouter();
  const [isUpdating, setIsUpdating] = useState(false);
  const [localEstatus, setLocalEstatus] = useState<string>(record.estatus_admin || "pendiente");
  const [localItems, setLocalItems] = useState<any[]>(record.additional_items || []);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [coordinadorRejectOpen, setCoordinadorRejectOpen] = useState(false);
  const [liderRejectOpen, setLiderRejectOpen] = useState(false);

  const estatus = localEstatus;
  const isProcesada = estatus === "procesada";
  const isRechazada = estatus === "rechazada";
  const isPendiente = estatus === "pendiente" || estatus === "parcial";
  const canAdminAct = isAdminView && isPendiente && !admin_tramite_blocked_reason(record);
  const isResolved = isProcesada || isRechazada;
  const isAcuseRecibido = record.acuse_recibido === true;
  const canAcknowledge = isProcesada && !isAcuseRecibido && !isAdminView;
  const isInterna = es_req_interna(record);
  const locked = isResolved && !isAdminView;

  // --- Lider approval: internas pending lider approval. ---
  // The lider can approve/reject internas whose departamento belongs to one of the
  // gerencias they lead. Legacy records without departamento fall back to allowing
  // any lider; the server action re-checks ownership either way.
  const liderEstatus = record.lider_estatus as string | null | undefined;
  const coordinadorEstatus = record.coordinador_estatus as string | null | undefined;
  const isLiderPendiente = isInterna && isLiderGatePending(record);
  const liderDeptMatches = isLider && deptInList(record.departamento, liderDepts);
  const canLiderAct = isLiderPendiente && liderDeptMatches && !isAdminView && !record.suspendida_at;

  const handleLiderApprove = async () => {
    setIsUpdating(true);
    try {
      await approveRequisicionByLider(record.id);
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al aprobar");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleLiderRejectConfirm = async (motivo: string) => {
    setIsUpdating(true);
    try {
      await rejectRequisicionByLider(record.id, motivo);
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al rechazar");
    } finally {
      setIsUpdating(false);
    }
  };

  // --- Coordinador approval: internas pending coordinador approval. ---
  const isCoordinadorPendiente = isInterna && coordinadorEstatus === "pendiente";
  const coordinadorDeptMatches = isCoordinador && deptInList(record.departamento, coordinadorDepts);
  const canCoordinadorAct =
    isCoordinadorPendiente &&
    coordinadorDeptMatches &&
    !record._isOwn &&
    !skipsCoordinadorGate(record) &&
    !record.suspendida_at;

  const handleCoordinadorApprove = async () => {
    setIsUpdating(true);
    try {
      await approveRequisicionByCoordinador(record.id);
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al aprobar");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCoordinadorRejectConfirm = async (motivo: string) => {
    setIsUpdating(true);
    try {
      await rejectRequisicionByCoordinador(record.id, motivo);
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al rechazar");
    } finally {
      setIsUpdating(false);
    }
  };

  const additionalItems = localItems;
  const osiFixedItems: any[] = record.osi_fixed_items || [];
  const fixedVerifiedCount = osiFixedItems.reduce((sum: number, fi: any) =>
    sum +
    (fi.verificacion_traslado === "listo" ? 1 : 0) +
    (fi.verificacion_impresion === "listo" ? 1 : 0) +
    (fi.verificacion_honorarios === "listo" ? 1 : 0) +
    (fi.verificacion_informe_final === "listo" ? 1 : 0), 0);
  const fixedTotalCount = osiFixedItems.length * 4;
  const additionalVerifiedCount = additionalItems.filter((item: any) => item.verificacion === "listo").length;
  const verifiedCount = fixedVerifiedCount + additionalVerifiedCount;
  const totalCount = fixedTotalCount + additionalItems.length;

  // Execution date badge. Uses the OSI's fecha_inicio_real from the
  // lightweight v_osi_lista view (the heavy desglose_recursos_sesiones
  // column is no longer fetched for the list view to avoid the LATERAL cost).
  const executionDate = record.v_osi_lista?.fecha_inicio_real;
  let executionBadge: { text: string; color: string } | null = null;
  if (executionDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exec = new Date(executionDate + "T00:00:00");
    const diffDays = Math.round((exec.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
      executionBadge = { text: diffDays === 0 ? "Hoy" : `Vencida ${Math.abs(diffDays)}d`, color: "red" };
    } else if (diffDays <= 7) {
      executionBadge = { text: `Faltan ${diffDays}d`, color: "amber" };
    } else {
      executionBadge = { text: `Faltan ${diffDays}d`, color: "blue" };
    }
  }

  const handleRowClick = () => {
    router.push(`/requisiciones/view/${record.id}`);
  };

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleSetEstatus = async (e: React.MouseEvent, target: "pendiente" | "procesada" | "rechazada") => {
    e.stopPropagation();
    // Rejection opens the MotivoModal (requires a reason).
    if (target === "rechazada") {
      setRejectModalOpen(true);
      return;
    }
    if (target === "procesada") {
      if (!confirm("¿Marcar esta requisición como Procesada? Si tiene varios ítems y no están todos marcados, quedará parcial.")) return;
      const prevEstatus = localEstatus;
      setLocalEstatus("procesada");
      setIsUpdating(true);
      try {
        const result = await setRequisicionEstatus(record.id, "procesada");
        setLocalEstatus(result.estatus);
      } catch (error) {
        console.error("Error updating estatus:", error);
        setLocalEstatus(prevEstatus);
        alert(error instanceof Error ? error.message : "Error al actualizar el estatus");
      } finally {
        setIsUpdating(false);
      }
      return;
    }
    const messages: Record<string, string> = {
      pendiente: "¿Revertir esta requisición a Pendiente?",
    };
    if (!confirm(messages[target] || "¿Continuar?")) return;
    const prevEstatus = localEstatus;
    // Optimistic update
    setLocalEstatus(target);
    setIsUpdating(true);
    try {
      await setRequisicionEstatus(record.id, target);
    } catch (error) {
      console.error("Error updating estatus:", error);
      // Rollback
      setLocalEstatus(prevEstatus);
      alert("Error al actualizar el estatus");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAcknowledge = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("¿Confirmar la recepción de esta requisición procesada?")) return;
    setIsUpdating(true);
    try {
      await acknowledgeRequisicionReceipt(record.id);
      router.refresh();
    } catch (error) {
      console.error("Error acknowledging receipt:", error);
      alert(error instanceof Error ? error.message : "Error al confirmar la recepción");
    } finally {
      setIsUpdating(false);
    }
  };

  // Admin reject with a required reason (captured by MotivoModal).
  const handleRejectWithMotivo = async (motivo: string) => {
    const prevEstatus = localEstatus;
    setLocalEstatus("rechazada");
    setIsUpdating(true);
    try {
      await setRequisicionEstatus(record.id, "rechazada", motivo);
      router.refresh();
    } catch (error) {
      console.error("Error rejecting requisicion:", error);
      setLocalEstatus(prevEstatus);
      alert(error instanceof Error ? error.message : "Error al rechazar la requisición");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <>
    <tr
      onClick={handleRowClick}
      className="hover:bg-gray-50 cursor-pointer transition-colors"
    >
      <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
        {isInterna ? (
          <span className="text-gray-400 italic">N/A</span>
        ) : record.requisiciones_osis?.length > 0 ? (
          <span className="font-medium text-blue-700">
            {record.requisiciones_osis
              .map((ro: any) => osiLookup?.get(ro.id_osi) || ro.id_osi)
              .join(", ")}
          </span>
        ) : (
          record.v_osi_lista?.nro_osi || "-"
        )}
        {!isInterna && (record.id_osi || record.requisiciones_osis?.length) ? (
          <span className={`block text-[10px] font-medium ${record._nro_sesion ? "text-slate-500" : "text-amber-700"}`}>
            {record._nro_sesion
              ? `Sesión ${record._nro_sesion}${record._fecha_sesion ? ` · ${String(record._fecha_sesion).slice(0, 10)}` : ""}`
              : "Sin sesión"}
          </span>
        ) : null}
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
        {record.solicitante || "-"}
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500 uppercase">
        {record.departamento || mapGerenciaSolicitante(record.gerencia_solicitante) || "-"}
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
        <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
          isInterna ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'
        }`}>
          {isInterna ? "Interna" : "Externa"}
        </span>
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
        <div className="flex items-center gap-2">
          {(() => {
            const displayDate = getRequisicionDisplayDate(record);
            return displayDate
              ? formatDate(new Date(displayDate + "T00:00:00"))
              : "-";
          })()}
          {executionBadge && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
              executionBadge.color === "red" ? "bg-red-100 text-red-700" :
              executionBadge.color === "amber" ? "bg-amber-100 text-amber-700" :
              "bg-blue-100 text-blue-700"
            }`}>
              {executionBadge.color === "red" ? <AlertTriangle className="h-3 w-3" /> : <CalendarClock className="h-3 w-3" />}
              {executionBadge.text}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm">
        <span title={record.suspendida_at ? "Su OSI está suspendida: se reactiva reactivando la OSI" : undefined} className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
          record.suspendida_at ? 'bg-rose-100 text-rose-800'
            : isProcesada ? 'bg-emerald-100 text-emerald-800'
            : isRechazada ? 'bg-red-100 text-red-800'
            : estatus === "parcial" ? 'bg-sky-100 text-sky-800'
            : 'bg-amber-100 text-amber-800'
        }`}>
          {record.suspendida_at ? "Suspendida" : isProcesada ? "Procesada" : isRechazada ? "Rechazada" : estatus === "parcial" ? "Parcial" : "Pendiente"}
        </span>
        {isInterna ? (
          (() => {
            const qty = additionalItems
              .map((item: RequisicionItem) => {
                const ratio = format_entregado_ratio(item);
                if (!ratio) return null;
                const label = (item.descripcion || "ítem").trim();
                return `${label}: ${ratio}`;
              })
              .filter((text): text is string => Boolean(text));
            if (qty.length === 0) return null;
            return (
              <span className="mt-1 block text-[10px] font-medium text-slate-500">
                {qty.join(" · ")}
              </span>
            );
          })()
        ) : null}
        {isProcesada && isAcuseRecibido && (
          <span className="ml-1 px-2 py-1 rounded-full text-[10px] font-bold uppercase bg-blue-100 text-blue-800">
            Recibido
          </span>
        )}
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm">
        {/* Approval status: internas show coordinador and/or lider status; externas show none */}
        {isInterna && record.coordinador_estatus ? (
          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
            record.coordinador_estatus === "aprobada" ? 'bg-blue-100 text-blue-800'
            : record.coordinador_estatus === "rechazada" ? 'bg-red-100 text-red-800'
            : 'bg-amber-100 text-amber-800'
          }`}>
            {record.coordinador_estatus === "aprobada" ? "Aprobada (Coord.)"
              : record.coordinador_estatus === "rechazada" ? "Rechazada (Coord.)"
              : "Pendiente (Coord.)"}
          </span>
        ) : isInterna && record.lider_estatus ? (
          <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
            record.lider_estatus === "aprobada" ? 'bg-blue-100 text-blue-800'
            : record.lider_estatus === "rechazada" ? 'bg-red-100 text-red-800'
            : 'bg-amber-100 text-amber-800'
          }`}>
            {record.lider_estatus === "aprobada" ? "Aprobada (Lider)"
              : record.lider_estatus === "rechazada" ? "Rechazada (Lider)"
              : "Pendiente (Lider)"}
          </span>
        ) : (
          <span className="text-gray-300">—</span>
        )}
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm text-center">
        {totalCount > 0 ? (
          <span className={`text-xs font-bold ${
            verifiedCount === totalCount ? "text-emerald-600" : verifiedCount > 0 ? "text-amber-600" : "text-gray-400"
          }`}>
            {verifiedCount}/{totalCount}
          </span>
        ) : (
          <span className="text-gray-300">—</span>
        )}
      </td>
      <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900" onClick={handleActionClick}>
        <div className="flex gap-1 items-center justify-center">
          <Link href={`/requisiciones/view/${record.id}`}>
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8 text-gray-600 hover:text-gray-900" 
              title="Ver"
            >
              <Eye className="h-4 w-4" />
            </Button>
          </Link>
          {!isAdminView && locked ? (
            <span
              className="h-8 w-8 flex items-center justify-center text-gray-400"
              title="Procesada por Administración: bloqueada para edición"
            >
              <Lock className="h-4 w-4" />
            </span>
          ) : !isAdminView ? (
            <>
              <Link href={`/requisiciones/edit/${record.id}`}>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600 hover:text-blue-800" title="Editar">
                  <Edit className="h-4 w-4" />
                </Button>
              </Link>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (confirm("¿Está seguro de que desea eliminar este registro?")) {
                    await deleteRequisicionRecord(record.id);
                    router.refresh();
                  }
                }}
              >
                <Button type="submit" variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:text-red-800" title="Eliminar">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </form>
            </>
          ) : null}
          {/* Lider approve/reject for pending internas */}
          {canLiderAct && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isUpdating}
                onClick={handleLiderApprove}
                className="h-8 w-8 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                title="Aprobar (Lider)"
              >
                <CheckCircle2 className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isUpdating}
                onClick={() => setLiderRejectOpen(true)}
                className="h-8 w-8 text-red-600 hover:text-red-800 hover:bg-red-50"
                title="Rechazar (Lider)"
              >
                <XCircle className="h-4 w-4" />
              </Button>
            </>
          )}
          {(isAdminView || canSaltarCoordinador) && isInterna && coordinadorEstatus === "pendiente" && !record.suspendida_at && (
            <SaltarCoordinadorButton
              requisicionId={record.id}
              disabled={isUpdating}
              compact
            />
          )}
          {/* Coordinador approve/reject for pending internas */}
          {canCoordinadorAct && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isUpdating}
                onClick={handleCoordinadorApprove}
                className="h-8 w-8 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                title="Aprobar (Coordinador)"
              >
                <CheckCircle2 className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isUpdating}
                onClick={() => setCoordinadorRejectOpen(true)}
                className="h-8 w-8 text-red-600 hover:text-red-800 hover:bg-red-50"
                title="Rechazar (Coordinador)"
              >
                <XCircle className="h-4 w-4" />
              </Button>
            </>
          )}
          {isAdminView && canAdminAct && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isUpdating}
                onClick={(e) => handleSetEstatus(e, "procesada")}
                className="h-8 w-8 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50"
                title="Procesar"
              >
                <CheckCircle2 className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isUpdating}
                onClick={(e) => handleSetEstatus(e, "rechazada")}
                className="h-8 w-8 text-red-600 hover:text-red-800 hover:bg-red-50"
                title="Rechazar"
              >
                <XCircle className="h-4 w-4" />
              </Button>
            </>
          )}
          {isAdminView && isResolved && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isUpdating}
              onClick={(e) => handleSetEstatus(e, "pendiente")}
              className="h-8 w-8 text-amber-600 hover:text-amber-800 hover:bg-amber-50"
              title="Revertir"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
          )}
          {canAcknowledge && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isUpdating}
              onClick={handleAcknowledge}
              className="h-8 w-8 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
              title="Confirmar Recepción"
            >
              <PackageCheck className="h-4 w-4" />
            </Button>
          )}
          {isProcesada && isAcuseRecibido && !isAdminView && (
            <span
              className="h-8 w-8 flex items-center justify-center text-emerald-600"
              title="Recepción confirmada"
            >
              <PackageCheck className="h-4 w-4" />
            </span>
          )}
        </div>
      </td>
    </tr>
    {typeof document !== "undefined" && createPortal(
      <MotivoModal
        open={rejectModalOpen}
        title="Rechazar Requisición"
        description="El solicitante será notificado con el motivo del rechazo."
        confirmLabel="Rechazar"
        onConfirm={handleRejectWithMotivo}
        onClose={() => setRejectModalOpen(false)}
      />,
      document.body,
    )}
    {typeof document !== "undefined" && createPortal(
      <MotivoModal
        open={coordinadorRejectOpen}
        title="Rechazar Requisición (Coordinador)"
        description="El solicitante será notificado con el motivo del rechazo del coordinador."
        confirmLabel="Rechazar"
        onConfirm={handleCoordinadorRejectConfirm}
        onClose={() => setCoordinadorRejectOpen(false)}
      />,
      document.body,
    )}
    {typeof document !== "undefined" && createPortal(
      <MotivoModal
        open={liderRejectOpen}
        title="Rechazar Requisición (Lider)"
        description="El solicitante será notificado con el motivo del rechazo del lider."
        confirmLabel="Rechazar"
        onConfirm={handleLiderRejectConfirm}
        onClose={() => setLiderRejectOpen(false)}
      />,
      document.body,
    )}
    </>
  );
}
