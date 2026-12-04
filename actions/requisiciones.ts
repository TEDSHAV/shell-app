"use server";

import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { createAdminClient, createClient, peek_dev_db_target } from "@/lib/supabase/server";
import type { DevDbTarget } from "@/lib/supabase/dev-db";
import {
  RequisicionFormData,
  OSIFullData,
  RequisicionItem,
  VerificacionStatus,
  OSIFixedItem,
} from "@/types/requisiciones";
import { build_aumento_costos_patch } from "@/actions/requisiciones-aumento-costos";
import {
  notifyAdminsOfNewRequisicion,
  notifyCreatorOfProcesada,
  notifyCreatorOfRechazada,
  notifyCreatorOfPartialVerificacion,
  notifyCreatorOfItemEntrega,
  notifyAdminOfAcuseRecibo,
  notifyCreatorOfCoordinadorRechazada,
  notifyCreatorOfLiderRechazada,
  notifyCreatorOfApproverChanges,
  notifyLiderOfPendingInterna,
  notifyLiderOfPendingAumento,
  notifyCoordinadorOfPendingExterna,
} from "@/actions/requisicion-notifications";
import { getUsdToVesRate } from "@/lib/exchange-rate";
import { assert_admin_tramite_allowed, deptNameInList, isCapacitacionDept } from "@/lib/requisiciones-gerencia";
import { is_requisicion_manual_tester } from "@/lib/requisiciones-dept-context";
import {
  es_clase_pedido_externa,
  usa_flujo_entrega_deposito,
} from "@/features/requisiciones/lib/req-destino";
import {
  getCurrentUserDepartment,
  getCurrentUserUsuarioId,
  getRequisicionAccess,
} from "@/actions/requisiciones-access-context";
import { apply_item_money_updates } from "@/lib/requisiciones-totals";
import {
  ADMIN_APP_SLUG,
} from "@/lib/requisiciones-slugs";
import { hasApproverMaterialDiff } from "@/lib/requisiciones-approver-diff";
import { sync_req_entregada_and_stock } from "@/actions/req-stock";
import {
  all_items_resolved,
  apply_item_entrega,
  clear_item_entrega,
  count_items_resolved,
  countRequisicionVerificacion,
  interna_has_process_progress,
  item_entregado,
  item_pedido,
  resolve_cierre_entrega,
  stamp_additional_items_listo,
  stamp_fixed_items_listo,
} from "@/lib/requisiciones-entrega";
import type { CierreEntrega } from "@/types/requisiciones";

function assert_record_admin_tramite(record: {
  tipo_solicitud?: string | null;
  coordinador_estatus?: string | null;
  lider_estatus?: string | null;
  clase_pedido?: string | null;
  id_osi?: unknown;
} | null) {
  if (!record) throw new Error("Requisición no encontrada.");
  assert_admin_tramite_allowed(record);
}

export {
  getCurrentUserUsuarioId,
  getCurrentUserDepartment,
};

// Build a JSON snapshot of the editable content fields of a requisicion record.
// Captured at creation and on every creator save (so it always reflects the
// creator's latest version), and used as the baseline for the approver-edit diff
// shown to the solicitor. The approver's edit action does NOT refresh this
// snapshot — that's the whole point: the solicitor sees what changed vs. their
// original request.
function buildRequisicionSnapshot(rec: Record<string, any>): Record<string, any> {
  return {
    additional_items: rec.additional_items,
    osi_fixed_items: rec.osi_fixed_items,
    cant_traslado: rec.cant_traslado,
    cant_impresion: rec.cant_impresion,
    cant_honorarios: rec.cant_honorarios,
    cant_informe_final: rec.cant_informe_final,
    dias_traslado: rec.dias_traslado,
    costo_traslado: rec.costo_traslado,
    impresion_total: rec.impresion_total,
    honorarios_horas: rec.honorarios_horas,
    honorarios_costo_hora: rec.honorarios_costo_hora,
    honorarios_total: rec.honorarios_total,
    informe_final_total: rec.informe_final_total,
    facilitador: rec.facilitador,
    cod_facilitador: rec.cod_facilitador,
    cedula_facilitador: rec.cedula_facilitador,
    rif_facilitador: rec.rif_facilitador,
    telefono_facilitador: rec.telefono_facilitador,
    banco: rec.banco,
    nro_cuenta: rec.nro_cuenta,
    observaciones_compras: rec.observaciones_compras,
    prioridad: rec.prioridad,
    corresponde_a: rec.corresponde_a,
    fecha_solicitud: rec.fecha_solicitud,
    solicitante: rec.solicitante,
    departamento: rec.departamento,
    gerencia_solicitante: rec.gerencia_solicitante,
    tipo_servicio: rec.tipo_servicio,
    id_sesion: rec.id_sesion,
  };
}

// Check if the current user belongs to the Administración department.
// Department-based only — role (admin/superadmin) is NOT considered.
// Wrapped in cache() to deduplicate across multiple calls in the same request
export const isRequisicionesAdmin = cache(async (): Promise<boolean> => {
  const access = await getRequisicionAccess();
  return access.can_process;
});

export const isCurrentUserCapacitacion = cache(async (): Promise<boolean> => {
  const access = await getRequisicionAccess();
  return isCapacitacionDept(access.home_dept);
});

// Returns the gerencia name for the current user's department (via
// departamentos.gerencia FK to gerencias.nombre). Cached per request.
export const getCurrentUserGerencia = cache(async (): Promise<string | null> => {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const admin = await createAdminClient();
    const { data: usuario } = await admin
      .from("usuarios")
      .select("departamentos!usuarios_departamento_fkey(gerencia)")
      .eq("id_auth", user.id)
      .single();
    return (usuario?.departamentos as any)?.gerencia || null;
  } catch {
    return null;
  }
});

async function isUsuarioCoordinadorForDepartment(
  usuarioId: number,
  deptName: string | null | undefined,
): Promise<boolean> {
  if (!deptName?.trim()) return false;
  try {
    const admin = await createAdminClient();
    const { data } = await admin
      .from("departamentos")
      .select("coordinador")
      .ilike("nombre", deptName.trim())
      .maybeSingle();
    return data?.coordinador === usuarioId;
  } catch {
    return false;
  }
}

export const isCoordinadorForDepartment = cache(async (deptName: string | null | undefined): Promise<boolean> => {
  if (!deptName) return false;
  const access = await getRequisicionAccess();
  return (
    access.can_approve_coord &&
    access.coord_depts.some(
      (nombre) => nombre.toLowerCase() === deptName.trim().toLowerCase(),
    )
  );
});

export const isStAppLider = cache(async (): Promise<boolean> => {
  const access = await getRequisicionAccess();
  return access.roles_by_app.st?.toLowerCase() === "lider";
});

export const isSadministracionAppLider = cache(async (): Promise<boolean> => {
  const access = await getRequisicionAccess();
  return access.roles_by_app[ADMIN_APP_SLUG]?.toLowerCase() === "lider";
});

export const isLiderForInternaApproval = cache(async (deptName: string | null | undefined): Promise<boolean> => {
  if (!deptName) return false;
  const access = await getRequisicionAccess();
  return access.can_approve_lider && deptNameInList(deptName, access.lider_depts);
});

/** True when the department organigram has a `coordinador` assigned. */
export const departmentHasCoordinador = cache(async (deptName: string | null | undefined): Promise<boolean> => {
  if (!deptName?.trim()) return false;
  try {
    const admin = await createAdminClient();
    const { data, error } = await admin
      .from("departamentos")
      .select("coordinador")
      .ilike("nombre", deptName.trim())
      .maybeSingle();
    if (error) {
      console.error("[departmentHasCoordinador]", error);
      return false;
    }
    return data?.coordinador != null;
  } catch {
    return false;
  }
});

/** True when the creator of an interna is the gerencia lider of that department. */
async function creatorIsLiderOfDepartment(
  creatorAuthId: string | null | undefined,
  deptName: string | null | undefined,
): Promise<boolean> {
  if (!creatorAuthId || !deptName?.trim()) return false;
  try {
    const admin = await createAdminClient();
    const { data: creatorUser } = await admin
      .from("usuarios")
      .select("id")
      .eq("id_auth", creatorAuthId)
      .maybeSingle();
    const creatorUsuarioId = creatorUser?.id ?? null;
    if (!creatorUsuarioId) return false;
    const { data: dept } = await admin
      .from("departamentos")
      .select("gerencia")
      .ilike("nombre", deptName.trim())
      .maybeSingle();
    const gerenciaName = dept?.gerencia || null;
    if (!gerenciaName) return false;
    const { data: gerencia } = await admin
      .from("gerencias")
      .select("lider")
      .ilike("nombre", gerenciaName)
      .maybeSingle();
    return gerencia?.lider === creatorUsuarioId;
  } catch {
    return false;
  }
}

export const canPlaceInterna = cache(async (deptName: string | null | undefined): Promise<boolean> => {
  if (!deptName) return false;
  const access = await getRequisicionAccess();
  if (!access.can_create) return false;
  return access.can_create && deptNameInList(deptName, access.request_depts);
});

export const getCoordinatedDepartments = cache(async (): Promise<string[]> => {
  const access = await getRequisicionAccess();
  return access.can_approve_coord ? access.coord_depts : [];
});

export const getLedGerencias = cache(async (): Promise<string[]> => {
  const access = await getRequisicionAccess();
  if (!access.can_approve_lider) return [];
  const names = new Set<string>();
  for (const row of access.catalog) {
    if (row.gerencia && deptNameInList(row.nombre, access.lider_depts)) {
      names.add(row.gerencia);
    }
  }
  return [...names];
});

export const getDepartmentsInLedGerencias = cache(async (): Promise<string[]> => {
  const access = await getRequisicionAccess();
  return access.can_approve_lider ? access.lider_depts : [];
});

// Department names WITHOUT a coordinador inside the gerencias the current user
// leads. For those departments the lider is the fallback approver of externas.
export const getCoordinatorlessDepartmentsInLedGerencias = cache(async (): Promise<string[]> => {
  const gerencias = await getLedGerencias();
  if (gerencias.length === 0) return [];
  try {
    const supabase = await createAdminClient();
    const { data, error } = await supabase
      .from("departamentos")
      .select("nombre")
      .in("gerencia", gerencias);
    if (error) {
      console.error("[getCoordinatorlessDepartmentsInLedGerencias] Error:", error);
      return [];
    }
    const names = (data || [])
      .map((d: { nombre: string | null }) => d.nombre)
      .filter((n): n is string => Boolean(n));
    const leftover: string[] = [];
    for (const nombre of names) {
      if (!(await departmentHasCoordinador(nombre))) leftover.push(nombre);
    }
    return leftover;
  } catch {
    return [];
  }
});

// Back-compat: some callers still reference isRequisicionesCoordinador to decide
// whether to show coordinador-related UI. Derived from the schema (the user is the
// coordinador of AT LEAST ONE department).
export const isRequisicionesCoordinador = cache(async (): Promise<boolean> => {
  return (await getCoordinatedDepartments()).length > 0;
});

// True when the current user is the lider of AT LEAST ONE gerencia.
export const isRequisicionesLider = cache(async (): Promise<boolean> => {
  const access = await getRequisicionAccess();
  return access.can_approve_lider;
});

/**
 * Menú «Gestión de Requisiciones» (solo en app Administración).
 * Aparece con `requisiciones:gestion:process` (tramitadores Admin).
 * Coordinadores/líderes sellan en Mis Requisiciones; no ven este ítem.
 */
export const canAccessRequisicionesGestion = cache(async (): Promise<boolean> => {
  const access = await getRequisicionAccess();
  return access.can_process;
});

// Derive whether a requisicion record is a "Capacitacion" record based on the
// stored department (preferred) or, for legacy records, gerencia_solicitante.
function recordIsCapacitacion(record: { departamento?: string | null; gerencia_solicitante?: string | null }): boolean {
  if (record.departamento) return isCapacitacionDept(record.departamento);
  return (record.gerencia_solicitante || "").trim().toLowerCase() === "capacitacion";
}

// Get all OSIs for the dropdown (cached 5 minutes)
const getAllOSIsForRequisicionesCached = unstable_cache(
  async (target: DevDbTarget) => {
    const supabase = await createAdminClient(target);
    const { data, error } = await supabase
      .from("v_osi_formato_completo")
      .select("*")
      .order("id_osi", { ascending: false });

    // Se lanza (no se devuelve []) para que unstable_cache NO guarde el fallo durante 5 minutos.
    if (error) throw new Error(`OSIs para requisiciones: ${error.message}`);
    return data as OSIFullData[];
  },
  ["osis-for-requisiciones"],
  { tags: ["osis"], revalidate: 300 }
);

export async function getAllOSIsForRequisiciones() {
  try {
    return await getAllOSIsForRequisicionesCached(await peek_dev_db_target());
  } catch (error) {
    console.error("Error fetching OSIs:", error);
    return [];
  }
}

const getOsiNumbersForLookupCached = unstable_cache(
  async (target: DevDbTarget) => {
    const supabase = await createAdminClient(target);
    const { data, error } = await supabase
      .from("v_osi_lista")
      .select("id_osi, nro_osi")
      .order("id_osi", { ascending: false });

    if (error) {
      console.error("Error fetching OSI numbers for lookup:", error);
      return [];
    }
    return data as { id_osi: number; nro_osi: string | null }[];
  },
  ["osi-numbers-for-lookup"],
  { tags: ["osi-numbers"], revalidate: 300 }
);

export async function getOsiNumbersForLookup() {
  return getOsiNumbersForLookupCached(await peek_dev_db_target());
}

const getAllOsiSessionsCached = unstable_cache(
  async (target: DevDbTarget) => {
    const supabase = await createAdminClient(target);
    const { data, error } = await supabase
      .from("osi_sesion")
      .select("id, id_osi, nro_sesion, fecha, hora_inicio, hora_fin")
      .order("id_osi", { ascending: true })
      .order("nro_sesion", { ascending: true });

    if (error) {
      console.error("Error fetching OSI sessions:", error);
      return [];
    }
    return data as {
      id: number;
      id_osi: number;
      nro_sesion: number;
      fecha: string | null;
      hora_inicio: string | null;
      hora_fin: string | null;
    }[];
  },
  ["osi-sessions-all"],
  { tags: ["osi-numbers"], revalidate: 300 }
);

export async function getAllOsiSessions() {
  return getAllOsiSessionsCached(await peek_dev_db_target());
}

const getBanksForDropdownCached = unstable_cache(
  async (target: DevDbTarget) => {
    const supabase = await createAdminClient(target);
    const { data, error } = await supabase
      .from("cat_bancos")
      .select("id, nombre")
      .order("nombre");

    if (error) {
      console.error("Error fetching banks:", error);
      return [];
    }
    return data as { id: number; nombre: string }[];
  },
  ["banks-for-dropdown"],
  { tags: ["banks"], revalidate: 3600 }
);

export async function getBanksForDropdown() {
  return getBanksForDropdownCached(await peek_dev_db_target());
}

// Get current logged in user details
export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("usuarios")
    .select("*, departamentos!usuarios_departamento_fkey(nombre, gerencia)")
    .eq("id_auth", user.id)
    .single();

  if (error) {
    console.error("Error fetching user details:", error);
    return null;
  }

  return data;
}

// Get OSI data for auto-population
export async function getOSIForRequisicion(osiId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_osi_formato_completo")
    .select("*")
    .eq("id_osi", osiId)
    .single();

  if (error) throw error;
  return data as OSIFullData;
}

// Create requisition record
export async function createRequisicionRecord(
  formData: RequisicionFormData,
) {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const access = await getRequisicionAccess();
  if (!access.can_create) {
    throw new Error("No tiene permiso para crear requisiciones.");
  }
  const deptOk =
    !formData.departamento ||
    deptNameInList(formData.departamento, access.request_depts);
  if (!deptOk) {
    throw new Error("No puede crear requisiciones para ese departamento.");
  }

  // La reposición de depósito (servicio_inventario) y el pedido extra a una OSI (servicio_extra) no llevan jornada
  // OSI, honorarios ni facilitador: aunque salgan de un departamento de Capacitación, esas columnas van en cero
  // para no duplicar lo del curso.
  const isCapacitacion =
    !formData.is_general &&
    formData.clase_pedido !== "servicio_inventario" &&
    formData.clase_pedido !== "servicio_extra" &&
    isCapacitacionDept(formData.departamento);
  const primaryOSI = formData.selectedOSIs[0] || null;
  const isInterna = es_clase_pedido_externa(formData.clase_pedido)
    ? false
    : Boolean(formData.is_general);

  // Internas (modo provisional): Coordinador → Líder → Administración.
  // Si el creador es coordinador, o el depto no tiene coordinador, se salta al líder.
  // Si el creador ES el líder, se salta también ese sello.
  // Externas: directo a Administración.
  let needsLiderApproval = false;
  let liderBypassApproval = false;
  let needsCoordinadorApproval = false;

  if (isInterna) {
    const creatorIsLider =
      (await isLiderForInternaApproval(formData.departamento)) ||
      (await creatorIsLiderOfDepartment(userId, formData.departamento));
    if (creatorIsLider) {
      liderBypassApproval = true;
    } else {
      const isCoord = await isCoordinadorForDepartment(formData.departamento);
      if (isCoord) {
        needsLiderApproval = true;
      } else if (await departmentHasCoordinador(formData.departamento)) {
        needsCoordinadorApproval = true;
      } else {
        needsLiderApproval = true;
      }
    }
  }

  // Calculate totals for fixed items as requested (Cant is removed from UI, so we use 1)
  const totalTraslado = (formData.dias_traslado || 0) * (formData.costo_traslado || 0);
  const totalImpresion = (formData.impresion_total || 0);
  const totalHonorarios = (formData.honorarios_total || 0);
  const totalInformeFinal = (formData.informe_final_total || 0);

  // Base record (columns that always exist in the DB)
  const baseRecord = {
    id_osi: primaryOSI?.id_osi || null,
    solicitante: formData.solicitante,
    gerencia_solicitante: formData.gerencia_solicitante,
    fecha_solicitud: formData.fecha_solicitud,
    // Auto-derived: Internas = General (no OSI), Externas = OSI-based
    tipo_solicitud: isInterna ? "Interno" : "Externo",
    nro_correlativo: formData.nro_correlativo || null,
    tipo_servicio: formData.tipo_servicio || null,
    prioridad: formData.prioridad || null,
    corresponde_a: formData.corresponde_a || null,

    // Store calculated totals in numeric columns (zeroed when non-Capacitacion)
    costo_traslado: isCapacitacion ? totalTraslado : 0,
    impresion_total: isCapacitacion ? totalImpresion : 0,
    honorarios_total: isCapacitacion ? totalHonorarios : 0,
    informe_final_total: isCapacitacion ? totalInformeFinal : 0,
    dias_traslado: isCapacitacion ? formData.dias_traslado : 0,

    // DB Quantities set to 1 as requested (since we removed them from UI)
    cant_traslado: 1,
    cant_impresion: 1,
    cant_honorarios: 1,
    cant_informe_final: 1,

    // Per-OSI fixed items (Capacitación mode)
    osi_fixed_items: isCapacitacion ? formData.osi_fixed_items : [],

    // Facilitator (null when non-Capacitacion)
    cod_facilitador: isCapacitacion && formData.cod_facilitador ? parseInt(formData.cod_facilitador) : null,
    facilitador: isCapacitacion ? formData.facilitador : null,
    cedula_facilitador: isCapacitacion ? formData.cedula_facilitador : null,
    rif_facilitador: isCapacitacion ? formData.rif_facilitador : null,
    telefono_facilitador: isCapacitacion ? formData.telefono_facilitador : null,
    banco: isCapacitacion ? formData.banco : null,
    nro_cuenta: isCapacitacion ? formData.nro_cuenta : null,

    // Dynamic Items
    additional_items: formData.additional_items,

    observaciones_compras: formData.observaciones,
    created_by: userId,
    updated_by: userId,

    // Schema fields
    item_solicitado: primaryOSI?.servicio || null,
    cantidad: 1,
    id_estatus: 1, // Default status
    estatus_admin: "pendiente",
  };

  // New columns that may not exist yet if the migration hasn't been applied.
  // These are added in a separate layer so the insert can retry without them.
  const newColumns = {
    departamento: formData.departamento || null,
    id_sesion: formData.id_sesion || null,
    // Externas require coordinador approval (or lider fallback) before reaching
    // Administración. Internas never use coordinador_estatus.
    // Internas require coordinador approval (when placed by an analyst in a
    // department that has a coordinador) before reaching the lider gate.
    // Externas never use coordinador_estatus.
    coordinador_estatus: isInterna && needsCoordinadorApproval ? "pendiente" : null,
    lider_estatus: isInterna && needsLiderApproval ? "pendiente" : null,
    // Locked at creation: rev.01 / 20/08/2026 for all new requisiciones.
    revision: "01",
    fecha_revision: "20/08/2026",
    ...(await build_aumento_costos_patch({
      is_interna: isInterna,
      id_osi: primaryOSI?.id_osi || null,
      form: formData,
      justificacion: formData.aumento_costos_justificacion || "",
      clase_pedido: formData.clase_pedido ?? null,
    })),
    clase_pedido: formData.clase_pedido || null,
    id_lote_pedido: formData.id_lote_pedido || null,
    id_requisicion_hermana: formData.id_requisicion_hermana || null,
  };

  const fullRecord = { ...baseRecord, ...newColumns, original_snapshot: buildRequisicionSnapshot({ ...baseRecord, ...newColumns }) };

  // Try with all columns first; if a column doesn't exist yet, retry with base only.
  let data: any;
  let error: any;
  ({ data, error } = await supabase
    .from("requisiciones")
    .insert(fullRecord)
    .select()
    .single());

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[createRequisicionRecord] New columns not found, retrying with base record:", error.message);
    ({ data, error } = await supabase
      .from("requisiciones")
      .insert(baseRecord)
      .select()
      .single());
  }

  if (error) throw error;

  await syncRequisicionOsis(data.id, formData);

  if (isInterna && liderBypassApproval) {
    await notifyAdminsOfNewRequisicion(data.id, formData.solicitante, "interna");
  } else if (isInterna && needsLiderApproval) {
    await notifyLiderOfPendingInterna(data.id, formData.solicitante, formData.departamento || "");
  } else if (isInterna && needsCoordinadorApproval) {
    await notifyCoordinadorOfPendingExterna(data.id, formData.solicitante, formData.departamento || "");
  } else if (!isInterna) {
    const aumento = String(
      (data as { aumento_costos_estatus?: string | null })
        .aumento_costos_estatus || "no_aplica",
    );
    if (aumento === "pendiente") {
      await notifyLiderOfPendingAumento(
        data.id,
        formData.solicitante,
        formData.departamento || "",
      );
    } else {
      const label = `de la OSI N° ${primaryOSI?.nro_osi || ""}`;
      await notifyAdminsOfNewRequisicion(data.id, formData.solicitante, label);
    }
  }

  // Revalidate both the shell and potentially the capacitacion app list if needed
  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidateTag("osis", "default");
  revalidateTag("osi-numbers", "default");
  return data;
}

// Persist the multi-OSI links in the junction table
async function syncRequisicionOsis(
  requisicionId: number,
  formData: RequisicionFormData,
) {
  const supabase = await createClient();

  const { error: deleteError } = await supabase
    .from("requisiciones_osis")
    .delete()
    .eq("id_requisicion", requisicionId);

  if (deleteError) {
    console.error("Error clearing requisicion OSI links:", deleteError);
  }

  if (formData.selectedOSIs.length === 0) return;

  const rows = formData.selectedOSIs.map((osi) => ({
    id_requisicion: requisicionId,
    id_osi: osi.id_osi,
  }));

  const { error } = await supabase.from("requisiciones_osis").insert(rows);
  if (error) {
    console.error("Error saving requisicion OSI links:", error);
  }
}

// Get single record for editing
export async function getRequisicionRecord(id: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("requisiciones")
    .select(`
      *,
      v_osi_lista!left (
        id_osi,
        nro_osi,
        servicio
      ),
      requisiciones_osis!requisiciones_osis_id_requisicion_fkey (
        id_osi
      )
    `)
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error) {
    console.error("Error fetching requisicion record:", error);
    return null;
  }

  const { data: req_lineas } = await supabase
    .from("req_lineas")
    .select("*")
    .eq("id_requisicion", id)
    .order("id");
  if (data) {
    (data as { req_lineas?: unknown }).req_lineas = req_lineas || [];
    const hermana_id = (data as { id_requisicion_hermana?: number | null })
      .id_requisicion_hermana;
    if (hermana_id) {
      const { data: hermana } = await supabase
        .from("requisiciones")
        .select("id,clase_pedido,nro_correlativo")
        .eq("id", hermana_id)
        .maybeSingle();
      (data as { hermana?: unknown }).hermana = hermana;
    }
  }

  // Collect verificador ids from additional_items and osi_fixed_items
  const verificadorIds = new Set<string>();
  for (const item of (data?.additional_items || []) as RequisicionItem[]) {
    if (item.verificado_por) verificadorIds.add(item.verificado_por);
  }
  for (const fi of (data?.osi_fixed_items || []) as OSIFixedItem[]) {
    for (const key of ["verificado_por_traslado", "verificado_por_impresion", "verificado_por_honorarios", "verificado_por_informe_final"] as const) {
      const v = fi[key];
      if (v) verificadorIds.add(v);
    }
  }

  const promises: Promise<void>[] = [];

  if (data?.procesada_por) {
    promises.push(
      (async () => {
        const { data: procesadaPorUser } = await supabase
          .from("usuarios")
          .select("nombre_apellido")
          .eq("id_auth", data.procesada_por!)
          .single();
        (data as Record<string, unknown>).procesada_por_nombre = procesadaPorUser?.nombre_apellido || null;
      })(),
    );
  }

  // Resolve the approver who modified the requisicion (aprobador_edito_por is a
  // usuarios.id FK, not an id_auth).
  if (data?.aprobador_edito_por) {
    promises.push(
      (async () => {
        const { data: approverUser } = await supabase
          .from("usuarios")
          .select("nombre_apellido")
          .eq("id", data.aprobador_edito_por!)
          .single();
        (data as Record<string, unknown>).aprobador_edito_por_nombre = approverUser?.nombre_apellido || null;
      })(),
    );
  }

  // Resolve the gerencia from the DB (departamentos.gerencia) for accurate display.
  // Falls back to the stored gerencia_solicitante for legacy records without a
  // departamento, or to mapGerenciaSolicitante as a last resort.
  if (data?.departamento) {
    promises.push(
      (async () => {
        const { data: dept } = await supabase
          .from("departamentos")
          .select("id, gerencia")
          .ilike("nombre", data.departamento!)
          .maybeSingle();
        (data as Record<string, unknown>).gerencia_display = dept?.gerencia || data.gerencia_solicitante || null;
        (data as Record<string, unknown>).id_departamento =
          dept?.id != null ? Number(dept.id) : null;
      })(),
    );
  } else {
    (data as Record<string, unknown>).gerencia_display = data?.gerencia_solicitante || null;
  }

  if (verificadorIds.size > 0) {
    promises.push(
      (async () => {
        const { data: verificadores } = await supabase
          .from("usuarios")
          .select("id_auth, nombre_apellido")
          .in("id_auth", Array.from(verificadorIds));
        const map: Record<string, string> = {};
        (verificadores || []).forEach((u: { id_auth: string | null; nombre_apellido: string }) => {
          if (u.id_auth) map[u.id_auth] = u.nombre_apellido;
        });
        (data as Record<string, unknown>).verificado_por_map = map;
      })(),
    );
  }

  await Promise.all(promises);

  const { data: authData } = await supabase.auth.getUser();
  if (authData.user?.id && data) {
    await annotateRequisicionApproverFlags([data], authData.user.id);
  }

  return data;
}

// Get OSI details for a list of ids (used by the view page)
export async function getOsisByIds(ids: number[]) {
  if (!ids.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_osi_lista")
    .select("id_osi, nro_osi")
    .in("id_osi", ids);

  if (error) {
    console.error("Error fetching OSIs by ids:", error);
    return [];
  }
  return data as { id_osi: number; nro_osi: string | null }[];
}

// Update requisition record
export async function updateRequisicionRecord(
  id: number,
  formData: RequisicionFormData,
) {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  // Locked once Administración marks it as procesada or rechazada (unless caller is admin).
  // Also locked once an approver (lider/coordinador) has modified it — the approver's
  // version becomes authoritative and the creator can no longer edit it.
  const { data: existing } = await supabase
    .from("requisiciones")
    .select("estatus_admin, aprobador_edito, original_snapshot, additional_items, observaciones_compras, prioridad, corresponde_a, fecha_solicitud, solicitante, departamento, gerencia_solicitante, tipo_servicio")
    .eq("id", id)
    .single();

  const isLocked =
    existing?.estatus_admin === "procesada" ||
    existing?.estatus_admin === "rechazada";
  if (isLocked && !(await isRequisicionesAdmin())) {
    throw new Error("Esta requisición ya fue procesada por Administración y no puede editarse.");
  }
  if (
    existing?.aprobador_edito === true &&
    hasApproverMaterialDiff(
      existing.original_snapshot as Record<string, unknown> | null,
      existing as Record<string, unknown>,
    ) &&
    !(await isRequisicionesAdmin())
  ) {
    throw new Error("El aprobador ya modificó esta requisición. No puede editarla.");
  }

  // La reposición de depósito (servicio_inventario) y el pedido extra a una OSI (servicio_extra) no llevan jornada
  // OSI, honorarios ni facilitador: aunque salgan de un departamento de Capacitación, esas columnas van en cero
  // para no duplicar lo del curso.
  const isCapacitacion =
    !formData.is_general &&
    formData.clase_pedido !== "servicio_inventario" &&
    formData.clase_pedido !== "servicio_extra" &&
    isCapacitacionDept(formData.departamento);
  const primaryOSI = formData.selectedOSIs[0] || null;
  const isInterna = es_clase_pedido_externa(formData.clase_pedido)
    ? false
    : Boolean(formData.is_general);

  // Calculate totals for fixed items
  const totalTraslado = (formData.dias_traslado || 0) * (formData.costo_traslado || 0);
  const totalImpresion = (formData.impresion_total || 0);
  const totalHonorarios = (formData.honorarios_total || 0);
  const totalInformeFinal = (formData.informe_final_total || 0);

  // Base record (columns that always exist in the DB)
  const baseRecord = {
    id_osi: primaryOSI?.id_osi || null,
    solicitante: formData.solicitante,
    gerencia_solicitante: formData.gerencia_solicitante,
    fecha_solicitud: formData.fecha_solicitud,
    // Auto-derived: Internas = General (no OSI), Externas = OSI-based
    tipo_solicitud: isInterna ? "Interno" : "Externo",
    nro_correlativo: formData.nro_correlativo || null,
    tipo_servicio: formData.tipo_servicio || null,
    prioridad: formData.prioridad || null,
    corresponde_a: formData.corresponde_a || null,

    // Store calculated totals in numeric columns (zeroed when non-Capacitacion)
    costo_traslado: isCapacitacion ? totalTraslado : 0,
    impresion_total: isCapacitacion ? totalImpresion : 0,
    honorarios_total: isCapacitacion ? totalHonorarios : 0,
    informe_final_total: isCapacitacion ? totalInformeFinal : 0,
    dias_traslado: isCapacitacion ? formData.dias_traslado : 0,

    // DB Quantities set to 1
    cant_traslado: 1,
    cant_impresion: 1,
    cant_honorarios: 1,
    cant_informe_final: 1,

    // Per-OSI fixed items (Capacitación mode)
    osi_fixed_items: isCapacitacion ? formData.osi_fixed_items : [],

    // Facilitator (null when non-Capacitacion)
    cod_facilitador: isCapacitacion && formData.cod_facilitador ? parseInt(formData.cod_facilitador) : null,
    facilitador: isCapacitacion ? formData.facilitador : null,
    cedula_facilitador: isCapacitacion ? formData.cedula_facilitador : null,
    rif_facilitador: isCapacitacion ? formData.rif_facilitador : null,
    telefono_facilitador: isCapacitacion ? formData.telefono_facilitador : null,
    banco: isCapacitacion ? formData.banco : null,
    nro_cuenta: isCapacitacion ? formData.nro_cuenta : null,

    additional_items: formData.additional_items,
    observaciones_compras: formData.observaciones,
    updated_by: userId,

    // Schema fields
    item_solicitado: primaryOSI?.servicio || null,
  };

  // New columns that may not exist yet if the migration hasn't been applied.
  const newColumns = {
    departamento: formData.departamento || null,
    id_sesion: formData.id_sesion || null,
    ...(await build_aumento_costos_patch({
      is_interna: isInterna,
      id_osi: primaryOSI?.id_osi || null,
      form: formData,
      justificacion: formData.aumento_costos_justificacion || "",
      clase_pedido: formData.clase_pedido ?? null,
      exclude_req_id: id,
    })),
    clase_pedido: formData.clase_pedido || null,
    id_lote_pedido: formData.id_lote_pedido || null,
    id_requisicion_hermana: formData.id_requisicion_hermana || null,
  };

  // Refresh the original_snapshot on every creator save so it always reflects the
  // creator's latest version. The approver's edit action does NOT refresh it.
  const fullRecord = { ...baseRecord, ...newColumns, original_snapshot: buildRequisicionSnapshot({ ...baseRecord, ...newColumns }) };

  // Try with all columns first; if a column doesn't exist yet, retry with base only.
  let data: any;
  let error: any;
  ({ data, error } = await supabase
    .from("requisiciones")
    .update(fullRecord)
    .eq("id", id)
    .select()
    .single());

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[updateRequisicionRecord] New columns not found, retrying with base record:", error.message);
    ({ data, error } = await supabase
      .from("requisiciones")
      .update(baseRecord)
      .eq("id", id)
      .select()
      .single());
  }

  if (error) throw error;

  await syncRequisicionOsis(id, formData);

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidateTag("osis", "default");
  revalidateTag("osi-numbers", "default");
  return data;
}

const REQUISICION_LIST_SELECT = `
      *,
      v_osi_lista!left (
        id_osi,
        nro_osi,
        servicio,
        nombre_empresa,
        fecha_inicio_real
      ),
      facilitadores!left (
        nombre_apellido,
        cedula
      ),
      requisiciones_osis!requisiciones_osis_id_requisicion_fkey (
        id_osi
      )
    `;

export async function getOwnRequisiciones() {
  return fetchRequisicionesList("own");
}

export async function getGestionRequisiciones() {
  return fetchRequisicionesList("gestion");
}

// Get requisitions for list view.
// `own`: records the user created (or the Capacitacion department, for that dept).
// `gestion`: Administración inbox and/or lider/coordinador approval queues.
export async function getAllRequisiciones(isAdmin?: boolean) {
  if (isAdmin === undefined) {
    isAdmin = await isRequisicionesAdmin();
  }
  return fetchRequisicionesList(isAdmin ? "gestion" : "inbox");
}

async function annotateRequisicionApproverFlags(
  rows: any[],
  viewerAuthId: string,
) {
  for (const row of rows) {
    row._isOwn = Boolean(row.created_by && row.created_by === viewerAuthId);
    row._creatorIsDeptCoordinador = false;
    row._deptHasCoordinador = false;
  }
  try {
    const admin = await createAdminClient();
    const sesionIds = [
      ...new Set(
        rows
          .map((row) => Number(row.id_sesion))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];
    if (sesionIds.length > 0) {
      const { data: sesiones } = await admin
        .from("osi_sesion")
        .select("id, nro_sesion, fecha")
        .in("id", sesionIds);
      const porId = new Map((sesiones || []).map((row) => [row.id, row]));
      for (const row of rows) {
        const sesion = porId.get(Number(row.id_sesion));
        row._nro_sesion = sesion?.nro_sesion ?? null;
        row._fecha_sesion = sesion?.fecha ?? null;
      }
    }

    const depts = [...new Set(rows.map((row) => row.departamento).filter(Boolean))];
    if (depts.length === 0) return;
    const { data: deptRows } = await admin
      .from("departamentos")
      .select("nombre, coordinador")
      .in("nombre", depts);

    const coordByDept = new Map<string, number | null>();
    for (const dept of depts) {
      const match = (deptRows || []).find(
        (row: { nombre: string | null }) =>
          (row.nombre || "").toLowerCase() === String(dept).toLowerCase(),
      );
      coordByDept.set(dept, match?.coordinador ?? null);
      // also mark via departmentHasCoordinador semantics
    }
    for (const row of rows) {
      const coordId = coordByDept.get(row.departamento) ?? null;
      row._deptHasCoordinador = coordId != null;
    }

    const authIds = [
      ...new Set(
        rows
          .map((row) => row.created_by)
          .filter((id: unknown): id is string => Boolean(id)),
      ),
    ];
    if (authIds.length === 0) return;
    const { data: users } = await admin
      .from("usuarios")
      .select("id, id_auth")
      .in("id_auth", authIds);
    const authToUsuario = new Map<string, number>(
      (users || [])
        .filter((u: { id: number; id_auth: string | null }) => u.id_auth)
        .map((u: { id: number; id_auth: string }) => [u.id_auth, u.id]),
    );
    for (const row of rows) {
      const usuarioId = authToUsuario.get(row.created_by);
      if (!usuarioId) continue;
      const coordId = coordByDept.get(row.departamento) ?? null;
      row._creatorIsDeptCoordinador = coordId != null && coordId === usuarioId;
    }
  } catch (error) {
    console.error("[annotateRequisicionApproverFlags]", error);
  }
}

async function fetchRequisicionesList(scope: "own" | "gestion" | "inbox") {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id;

  if (!userId) return [];

  const accessForScope = await getRequisicionAccess();
  if (is_requisicion_manual_tester(accessForScope.roles_by_app)) {
    const { data, error } = await supabase
      .from("requisiciones")
      .select(REQUISICION_LIST_SELECT)
      .order("id", { ascending: false })
      .is("deleted_at", null);
    if (error) {
      console.error("Error fetching requisiciones:", error);
      return [];
    }
    const allRows = data || [];
    await annotateRequisicionApproverFlags(allRows, userId);
    return allRows;
  }

  const isAdmin = await isRequisicionesAdmin();

  let query = supabase
    .from("requisiciones")
    .select(`
      *,
      v_osi_lista!left (
        id_osi,
        nro_osi,
        servicio,
        nombre_empresa,
        fecha_inicio_real
      ),
      facilitadores!left (
        nombre_apellido,
        cedula
      ),
      requisiciones_osis!requisiciones_osis_id_requisicion_fkey (
        id_osi
      )
    `)
    .order("id", { ascending: false })
    .is("deleted_at", null);

  if (scope === "gestion") {
    if (!isAdmin) return [];
    const adminQuery = query
      .or("lider_estatus.is.null,lider_estatus.eq.aprobada")
      .or("coordinador_estatus.is.null,coordinador_estatus.eq.aprobada");
    let { data, error } = await adminQuery;
    if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
      console.warn("[getAllRequisiciones] approval columns not found, admin sees all");
      const fallback = await supabase
        .from("requisiciones")
        .select(REQUISICION_LIST_SELECT)
        .order("id", { ascending: false })
        .is("deleted_at", null);
      data = fallback.data;
      error = fallback.error;
    }
    if (error) {
      console.error("Error fetching requisiciones:", error);
      return [];
    }
    const adminRows = data || [];
    await annotateRequisicionApproverFlags(adminRows, userId);
    return adminRows;
  }


  if (scope === "own" || scope === "inbox") {
    const access = await getRequisicionAccess();
    const { data: ownData, error: ownError } = await query.eq("created_by", userId);
    if (ownError) {
      console.error("Error fetching requisiciones:", ownError);
      return [];
    }
    const merged: any[] = [...(ownData || [])];
    const ownIds = new Set<number>(merged.map((r: any) => r.id));

    if (access.can_access_depto && access.request_depts.length > 0) {
      const { data: mural, error: muralErr } = await supabase
        .from("requisiciones")
        .select(REQUISICION_LIST_SELECT)
        .in("departamento", access.request_depts)
        .is("deleted_at", null)
        .order("id", { ascending: false });
      if (muralErr) {
        console.error("Error fetching mural requisiciones:", muralErr);
      } else {
        for (const row of mural || []) {
          if (!ownIds.has(row.id)) {
            merged.push(row);
            ownIds.add(row.id);
          }
        }
      }
    }

    if (scope === "own") {
      await annotateRequisicionApproverFlags(merged, userId);
      return merged;
    }

    const addPending = (rows: any[] | null) => {
      for (const r of rows || []) {
        if (!ownIds.has(r.id)) {
          merged.push(r);
          ownIds.add(r.id);
        }
      }
    };

    const SELECT_RELATIONS = REQUISICION_LIST_SELECT;
    const coordDepts = await getCoordinatedDepartments();
    const isCoord = coordDepts.length > 0;
    const isLider = (await getDepartmentsInLedGerencias()).length > 0;

    if (isLider) {
      const { data: pendingAll, error: pendingErr } = await supabase
        .from("requisiciones")
        .select(SELECT_RELATIONS)
        .eq("lider_estatus", "pendiente")
        .neq("created_by", userId)
        .is("deleted_at", null)
        .order("id", { ascending: false });
      if (pendingErr) {
        console.error("[getAllRequisiciones] Error fetching pending approvals for lider:", pendingErr);
      } else {
        addPending(pendingAll);
      }
    }
    if (isCoord && coordDepts.length > 0) {
      const { data: pendingCoord, error: pendingErr } = await supabase
        .from("requisiciones")
        .select(SELECT_RELATIONS)
        .eq("coordinador_estatus", "pendiente")
        .neq("created_by", userId)
        .is("deleted_at", null)
        .in("departamento", coordDepts)
        .order("id", { ascending: false });
      if (pendingErr) {
        console.error("[getAllRequisiciones] Error fetching pending for coordinador:", pendingErr);
      } else {
        addPending(pendingCoord);
      }
    }

    const historyUsuarioId = await getCurrentUserUsuarioId();
    const addHistory = (rows: any[] | null) => {
      for (const r of rows || []) {
        if (!r) continue;
        r._isApprovalHistory = true;
        if (!ownIds.has(r.id)) {
          merged.push(r);
          ownIds.add(r.id);
        } else {
          const existing = merged.find((m: any) => m.id === r.id);
          if (existing) existing._isApprovalHistory = true;
        }
      }
    };

    if (isLider && historyUsuarioId) {
      const { data: liderHistory, error: histErr } = await supabase
        .from("requisiciones")
        .select(SELECT_RELATIONS)
        .eq("tipo_solicitud", "Interno")
        .eq("lider_por", historyUsuarioId)
        .in("lider_estatus", ["aprobada", "rechazada"])
        .is("deleted_at", null)
        .order("id", { ascending: false });
      if (!histErr) addHistory(liderHistory);
    }

    if (isCoord && userId) {
      const { data: coordHistory, error: histErr } = await supabase
        .from("requisiciones")
        .select(SELECT_RELATIONS)
        .eq("tipo_solicitud", "Interno")
        .eq("coordinador_por", userId)
        .in("coordinador_estatus", ["aprobada", "rechazada"])
        .is("deleted_at", null)
        .order("id", { ascending: false });
      if (!histErr) addHistory(coordHistory);
    }

    merged.sort((a: any, b: any) => b.id - a.id);
    await annotateRequisicionApproverFlags(merged, userId);
    return merged;
  }

  return [];
}

// Delete requisition record
// Admin users: soft delete (sets deleted_at). Regular users: hard delete (only pending records).
export async function deleteRequisicionRecord(id: number) {
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("requisiciones")
    .select("estatus_admin")
    .eq("id", id)
    .single();

  const isLocked =
    existing?.estatus_admin === "procesada" ||
    existing?.estatus_admin === "rechazada";
  if (isLocked && !(await isRequisicionesAdmin())) {
    throw new Error("Esta requisición ya fue procesada por Administración y no puede eliminarse.");
  }

  const isAdmin = await isRequisicionesAdmin();

  if (isAdmin) {
    const { error } = await supabase
      .from("requisiciones")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("requisiciones")
      .delete()
      .eq("id", id);

    if (error) throw error;
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
}

// Mark a requisition as procesada / pendiente / rechazada (Administración only).
// When rejecting, a motivo (reason) is required and persisted + included in the
// creator notification.
export async function setRequisicionEstatus(
  id: number,
  estatus: "pendiente" | "procesada" | "rechazada" | "parcial",
  motivoRechazo?: string,
  tasaCambio?: number | null,
): Promise<{ estatus: "pendiente" | "procesada" | "rechazada" | "parcial" }> {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("No tiene permisos para cambiar el estatus de requisiciones.");
  }

  let applied: "pendiente" | "procesada" | "rechazada" | "parcial" = estatus;
  let gate: {
    tipo_solicitud?: string | null;
    coordinador_estatus?: string | null;
    lider_estatus?: string | null;
    additional_items?: RequisicionItem[] | null;
    osi_fixed_items?: OSIFixedItem[] | null;
    clase_pedido?: string | null;
    id_osi?: unknown;
  } | null = null;
  let isInterna = false;

  if (estatus === "procesada" || estatus === "parcial" || estatus === "rechazada") {
    const gateClient = await createAdminClient();
    const { data } = await gateClient
      .from("requisiciones")
      .select("tipo_solicitud, coordinador_estatus, lider_estatus, additional_items, osi_fixed_items, clase_pedido, id_osi")
      .eq("id", id)
      .maybeSingle();
    gate = data;
    isInterna = usa_flujo_entrega_deposito(gate || {});
    assert_admin_tramite_allowed({
      tipo_solicitud: gate?.tipo_solicitud,
      coordinador_estatus: gate?.coordinador_estatus,
      lider_estatus: gate?.lider_estatus,
      clase_pedido: gate?.clase_pedido,
      id_osi: gate?.id_osi,
    });
  }

  if (estatus === "procesada" || estatus === "parcial") {
    const { verified, total } = countRequisicionVerificacion(
      gate?.additional_items as RequisicionItem[] | undefined,
      gate?.osi_fixed_items as OSIFixedItem[] | undefined,
      gate?.tipo_solicitud,
    );
    const internaItems = (gate?.additional_items as RequisicionItem[] | undefined) || [];
    if (isInterna) {
      if (!interna_has_process_progress(internaItems)) {
        throw new Error("Registre al menos una entrega para procesar.");
      }
      applied = all_items_resolved(internaItems) ? "procesada" : "parcial";
    } else {
      if (total > 1 && verified === 0) {
        throw new Error("Seleccione al menos un ítem para procesar.");
      }
      applied = total > 1 && verified < total ? "parcial" : "procesada";
    }
  }

  if (applied === "rechazada" && !motivoRechazo?.trim()) {
    throw new Error("Debe indicar el motivo del rechazo.");
  }

  const userClient = await createClient();
  const userResponse = await userClient.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const isClosed = applied === "procesada" || applied === "rechazada";

  const update: Record<string, unknown> = {
    estatus_admin: applied,
    procesada_por: isClosed ? userId : null,
    procesada_at: isClosed ? new Date().toISOString() : null,
  };
  if (!isInterna && applied === "procesada") {
    const stampedAt = new Date().toISOString();
    update.additional_items = stamp_additional_items_listo(
      (gate?.additional_items as RequisicionItem[] | undefined) || [],
      userId,
      stampedAt,
    );
    update.osi_fixed_items = stamp_fixed_items_listo(
      (gate?.osi_fixed_items as OSIFixedItem[] | undefined) || [],
      userId,
      stampedAt,
    );
  }
  if (applied === "rechazada") {
    update.motivo_rechazo = motivoRechazo!.trim();
  }
  // Snapshot the exchange rate when processing so future views show the rate
  // that was actually used at payment time, not today's live rate.
  if (applied === "procesada" && tasaCambio != null && !isNaN(tasaCambio)) {
    update.tasa_cambio = tasaCambio;
    update.tasa_cambio_at = new Date().toISOString();
  }

  const adminClient = await createAdminClient();
  let { error } = await adminClient
    .from("requisiciones")
    .update(update)
    .eq("id", id);

  // If the tasa_cambio columns don't exist yet (migration not applied), retry
  // without them so the estatus change still goes through.
  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[setRequisicionEstatus] tasa_cambio columns not found, retrying without rate snapshot");
    const { tasa_cambio, tasa_cambio_at, ...updateWithoutRate } = update;
    void tasa_cambio; void tasa_cambio_at;
    const retry = await adminClient
      .from("requisiciones")
      .update(updateWithoutRate)
      .eq("id", id);
    error = retry.error;
  }

  if (error) {
    console.error("[setRequisicionEstatus] Supabase update error:", JSON.stringify(error));
    throw error;
  }

  if (applied === "procesada" || applied === "parcial") {
    await sync_req_entregada_and_stock({
      id_requisicion: id,
      items: gate?.additional_items as RequisicionItem[] | undefined,
      fill_remaining: true,
    });
  }

  if (isClosed) {
    const { data: req, error: fetchError } = await adminClient
      .from("requisiciones")
      .select(`
        created_by,
        tipo_solicitud,
        departamento,
        v_osi_formato_completo!left (nro_osi)
      `)
      .eq("id", id)
      .single();

    console.log(`[setRequisicionEstatus] id=${id} estatus=${applied} created_by=${req?.created_by} fetchError=${fetchError?.message}`);

    if (req?.created_by) {
      const requisicionLabel = req.tipo_solicitud === "Interno"
        ? "interna"
        : `de la OSI N° ${(req.v_osi_formato_completo as any)?.nro_osi || ""}`;
      if (applied === "procesada") {
        console.log(`[setRequisicionEstatus] Calling notifyCreatorOfProcesada for creator ${req.created_by}`);
        await notifyCreatorOfProcesada(
          id,
          req.created_by,
          requisicionLabel,
          req.departamento,
        );
      } else if (applied === "rechazada") {
        console.log(`[setRequisicionEstatus] Calling notifyCreatorOfRechazada for creator ${req.created_by}`);
        await notifyCreatorOfRechazada(id, req.created_by, requisicionLabel, motivoRechazo!.trim());
      }
    } else {
      console.warn(`[setRequisicionEstatus] No created_by found for requisicion ${id}, skipping creator notification`);
    }
  } else if (applied === "parcial") {
    await saveVerificacionProgress(id);
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  return { estatus: applied };
}

// Coordinador approves a pending INTERNA. After approval, the requisicion
// moves to the Lider gate (or straight to Administración if the creator IS the
// approving lider).
export async function approveRequisicionByCoordinador(id: number) {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const admin = await createAdminClient();

  // Try selecting with new columns; fall back to base columns if they don't exist.
  let existing: any;
  let fetchError: any;
  ({ data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select("tipo_solicitud, coordinador_estatus, solicitante, created_by, departamento, v_osi_formato_completo!left (nro_osi)")
    .eq("id", id)
    .single());

  if (fetchError && (fetchError.message || "").includes("column") && (fetchError.message || "").includes("does not exist")) {
    const fallback = await admin
      .from("requisiciones")
      .select("tipo_solicitud, solicitante, created_by, v_osi_formato_completo!left (nro_osi)")
      .eq("id", id)
      .single();
    existing = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError || !existing) throw new Error("Requisición no encontrada.");
  if (existing.tipo_solicitud !== "Interno") {
    throw new Error("Solo las requisiciones internas requieren aprobación del coordinador.");
  }
  if (existing.coordinador_estatus !== undefined && existing.coordinador_estatus !== "pendiente") {
    throw new Error("Esta requisición interna ya fue procesada por el coordinador.");
  }
  if (existing.created_by && userId && existing.created_by === userId) {
    throw new Error("No puede aprobar su propia requisición como coordinador.");
  }
  if (existing.created_by && existing.departamento) {
    const { data: creatorUser } = await admin
      .from("usuarios")
      .select("id")
      .eq("id_auth", existing.created_by)
      .maybeSingle();
    if (
      creatorUser?.id &&
      (await isUsuarioCoordinadorForDepartment(creatorUser.id, existing.departamento))
    ) {
      throw new Error("Esta requisición la creó un coordinador y pasa directo a Administración.");
    }
  }
  // Verify the caller is the coordinador of the requisicion's department.
  if (existing.departamento) {
    const isCoord = await isCoordinadorForDepartment(existing.departamento);
    if (!isCoord) {
      throw new Error("Solo el coordinador del departamento puede aprobar esta requisición interna.");
    }
  }

  const creatorIsLider = await creatorIsLiderOfDepartment(
    existing.created_by,
    existing.departamento,
  );
  let creatorUsuarioId: number | null = null;
  if (creatorIsLider && existing.created_by) {
    const adminLookup = await createAdminClient();
    const { data: creatorUser } = await adminLookup
      .from("usuarios")
      .select("id")
      .eq("id_auth", existing.created_by)
      .maybeSingle();
    creatorUsuarioId = creatorUser?.id ?? null;
  }

  const updateData: Record<string, any> = {
    coordinador_estatus: "aprobada",
    coordinador_por: userId,
    coordinador_at: new Date().toISOString(),
  };

  if (creatorIsLider) {
    updateData.lider_estatus = "aprobada";
    updateData.lider_por = creatorUsuarioId;
    updateData.lider_at = new Date().toISOString();
  } else {
    updateData.lider_estatus = "pendiente";
  }

  const { error } = await admin
    .from("requisiciones")
    .update(updateData)
    .eq("id", id);

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[approveRequisicionByCoordinador] coordinador columns not found, notifying admin only");
  } else if (error) {
    throw error;
  }

  if (creatorIsLider) {
    await notifyAdminsOfNewRequisicion(id, existing.solicitante || "", "interna");
  } else {
    await notifyLiderOfPendingInterna(id, existing.solicitante || "", existing.departamento || "");
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

// Coordinador rejects a pending INTERNA with a reason. The creator is notified
// and the requisicion is locked for further editing.
export async function rejectRequisicionByCoordinador(id: number, motivo: string) {
  if (!motivo?.trim()) {
    throw new Error("Debe indicar el motivo del rechazo.");
  }

  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const admin = await createAdminClient();

  // Try selecting with new columns; fall back to base columns if they don't exist.
  let existing: any;
  let fetchError: any;
  ({ data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select("tipo_solicitud, coordinador_estatus, solicitante, created_by, departamento, v_osi_formato_completo!left (nro_osi)")
    .eq("id", id)
    .single());

  if (fetchError && (fetchError.message || "").includes("column") && (fetchError.message || "").includes("does not exist")) {
    const fallback = await admin
      .from("requisiciones")
      .select("tipo_solicitud, solicitante, created_by, v_osi_formato_completo!left (nro_osi)")
      .eq("id", id)
      .single();
    existing = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError || !existing) throw new Error("Requisición no encontrada.");
  if (existing.tipo_solicitud !== "Interno") {
    throw new Error("Solo las requisiciones internas requieren aprobación del coordinador.");
  }
  if (existing.coordinador_estatus !== undefined && existing.coordinador_estatus !== "pendiente") {
    throw new Error("Esta requisición interna ya fue procesada por el coordinador.");
  }
  // Verify the caller is the coordinador of the requisicion's department.
  if (existing.departamento) {
    const isCoord = await isCoordinadorForDepartment(existing.departamento);
    if (!isCoord) {
      throw new Error("Solo el coordinador del departamento puede rechazar esta requisición interna.");
    }
  }

  // Try updating with new columns; fall back to just notifying creator if they don't exist.
  // NOTE: coordinador_por is a UUID column (stores auth uid), unlike lider_por
  // which is int4 (stores usuarios.id). Use the auth UUID here.
  const { error } = await admin
    .from("requisiciones")
    .update({
      coordinador_estatus: "rechazada",
      coordinador_por: userId,
      coordinador_at: new Date().toISOString(),
      motivo_rechazo_coordinador: motivo.trim(),
    })
    .eq("id", id);

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[rejectRequisicionByCoordinador] coordinador columns not found, notifying creator only");
  } else if (error) {
    throw error;
  }

  if (existing.created_by) {
    await notifyCreatorOfCoordinadorRechazada(id, existing.created_by, "interna", motivo.trim());
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

// Lider approves a pending INTERNA. After approval, Administración is notified
// (the requisicion becomes visible to them).
export async function approveRequisicionByLider(id: number) {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;
  const usuarioId = await getCurrentUserUsuarioId();

  const admin = await createAdminClient();

  // Try selecting with new columns; fall back to base columns if they don't exist.
  let existing: any;
  let fetchError: any;
  ({ data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select(
      "tipo_solicitud, lider_estatus, coordinador_estatus, solicitante, created_by, departamento, v_osi_formato_completo!left (nro_osi)",
    )
    .eq("id", id)
    .single());

  if (fetchError && (fetchError.message || "").includes("column") && (fetchError.message || "").includes("does not exist")) {
    const fallback = await admin
      .from("requisiciones")
      .select("tipo_solicitud, solicitante, created_by, v_osi_formato_completo!left (nro_osi)")
      .eq("id", id)
      .single();
    existing = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError || !existing) throw new Error("Requisición no encontrada.");
  if (existing.tipo_solicitud !== "Interno") {
    throw new Error("Solo las requisiciones internas requieren aprobación del lider.");
  }
  const coordDone =
    !existing.coordinador_estatus || existing.coordinador_estatus === "aprobada";
  if (!coordDone) {
    throw new Error("El coordinador debe sellar antes de que el líder apruebe.");
  }
  if (existing.lider_estatus !== "pendiente") {
    throw new Error("Esta requisición no está pendiente de aprobación del líder.");
  }
  // A creator can never approve their own interna.
  if (existing.created_by && userId && existing.created_by === userId) {
    throw new Error("No puede aprobar su propia requisición interna.");
  }
  // Verify the caller is the lider who approves internas for this department.
  if (existing.departamento) {
    const isLider = await isLiderForInternaApproval(existing.departamento);
    if (!isLider) {
      throw new Error("Solo el lider de la gerencia puede aprobar esta requisición interna.");
    }
  }

  // Try updating with new columns; fall back to just notifying admin if they don't exist.
  const { error } = await admin
    .from("requisiciones")
    .update({
      lider_estatus: "aprobada",
      lider_por: usuarioId,
      lider_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[approveRequisicionByLider] lider columns not found, notifying admin only");
  } else if (error) {
    throw error;
  }

  // Now that the lider approved, surface the requisicion to Administración.
  await notifyAdminsOfNewRequisicion(id, existing.solicitante || "", "interna");

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

// Lider rejects a pending INTERNA with a reason. The creator is notified and
// the requisicion is locked for further editing.
export async function rejectRequisicionByLider(id: number, motivo: string) {
  if (!motivo?.trim()) {
    throw new Error("Debe indicar el motivo del rechazo.");
  }

  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;
  const usuarioId = await getCurrentUserUsuarioId();

  const admin = await createAdminClient();

  // Try selecting with new columns; fall back to base columns if they don't exist.
  let existing: any;
  let fetchError: any;
  ({ data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select(
      "tipo_solicitud, lider_estatus, coordinador_estatus, solicitante, created_by, departamento, v_osi_formato_completo!left (nro_osi)",
    )
    .eq("id", id)
    .single());

  if (fetchError && (fetchError.message || "").includes("column") && (fetchError.message || "").includes("does not exist")) {
    const fallback = await admin
      .from("requisiciones")
      .select("tipo_solicitud, solicitante, created_by, v_osi_formato_completo!left (nro_osi)")
      .eq("id", id)
      .single();
    existing = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError || !existing) throw new Error("Requisición no encontrada.");
  if (existing.tipo_solicitud !== "Interno") {
    throw new Error("Solo las requisiciones internas requieren aprobación del lider.");
  }
  if (existing.lider_estatus !== "pendiente") {
    throw new Error("Esta requisición no está pendiente de aprobación del líder.");
  }
  // A creator can never reject their own interna.
  if (existing.created_by && userId && existing.created_by === userId) {
    throw new Error("No puede rechazar su propia requisición interna.");
  }
  // Verify the caller is the lider who approves internas for this department.
  if (existing.departamento) {
    const isLider = await isLiderForInternaApproval(existing.departamento);
    if (!isLider) {
      throw new Error("Solo el lider de la gerencia puede rechazar esta requisición interna.");
    }
  }

  // Try updating with new columns; fall back to just notifying creator if they don't exist.
  const { error } = await admin
    .from("requisiciones")
    .update({
      lider_estatus: "rechazada",
      lider_por: usuarioId,
      lider_at: new Date().toISOString(),
      motivo_rechazo_lider: motivo.trim(),
    })
    .eq("id", id);

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    console.warn("[rejectRequisicionByLider] lider columns not found, notifying creator only");
  } else if (error) {
    throw error;
  }

  if (existing.created_by) {
    await notifyCreatorOfLiderRechazada(id, existing.created_by, "interna", motivo.trim());
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

// Approver (lider for internas, coordinador/lider-fallback for externas) edits the
// CONTENT of a pending requisicion before approving. The original_snapshot is
// preserved (captured at creation or, for legacy records, from the current state
// on the first edit) so the solicitor can see a diff of what changed. This action
// does NOT change lider_estatus / coordinador_estatus — that stays "pendiente"
// until the approver explicitly approves/rejects.
export async function updateRequisicionByApprover(
  id: number,
  updates: {
    additional_items?: any[];
    observaciones_compras?: string;
    prioridad?: string;
    corresponde_a?: string;
    fecha_solicitud?: string;
    solicitante?: string;
  },
) {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id || null;
  const usuarioId = await getCurrentUserUsuarioId();

  const admin = await createAdminClient();

  // Fetch the record with approval + snapshot columns. Fall back to base columns
  // if the new columns don't exist yet (migration not applied).
  let existing: any;
  let fetchError: any;
  ({ data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select("tipo_solicitud, estatus_admin, lider_estatus, coordinador_estatus, departamento, created_by, original_snapshot, aprobador_edito, additional_items, observaciones_compras, prioridad, corresponde_a, fecha_solicitud, solicitante, gerencia_solicitante, tipo_servicio, id_sesion, cant_traslado, cant_impresion, cant_honorarios, cant_informe_final, dias_traslado, costo_traslado, impresion_total, honorarios_total, informe_final_total, facilitador, cod_facilitador, cedula_facilitador, rif_facilitador, telefono_facilitador, banco, nro_cuenta, osi_fixed_items")
    .eq("id", id)
    .single());

  if (fetchError && (fetchError.message || "").includes("column") && (fetchError.message || "").includes("does not exist")) {
    const fallback = await admin
      .from("requisiciones")
      .select("tipo_solicitud, estatus_admin, departamento, created_by, additional_items, observaciones_compras, prioridad, corresponde_a, fecha_solicitud, solicitante, gerencia_solicitante, tipo_servicio, id_sesion, cant_traslado, cant_impresion, cant_honorarios, cant_informe_final, dias_traslado, costo_traslado, impresion_total, honorarios_total, informe_final_total, facilitador, cod_facilitador, cedula_facilitador, rif_facilitador, telefono_facilitador, banco, nro_cuenta, osi_fixed_items")
      .eq("id", id)
      .single();
    existing = fallback.data;
    fetchError = fallback.error;
  }

  if (fetchError || !existing) throw new Error("Requisición no encontrada.");

  const isInterna = existing.tipo_solicitud === "Interno";
  const adminProcessed = existing.estatus_admin === "procesada" || existing.estatus_admin === "rechazada";

  // Verify the caller is the approver (lider for internas, coordinador/lider-fallback
  // for externas). Edits are allowed while the approval is pending OR after the
  // approver has approved (they may realize they need to change something before
  // Administración processes it) — but NOT after a rejection (that's final) and
  // NOT after Administración has processed it.
  if (isInterna) {
    if (existing.lider_estatus === "rechazada") {
      throw new Error("Esta requisición interna fue rechazada por el lider y no puede editarse.");
    }
    if (adminProcessed) {
      throw new Error("Esta requisición ya fue procesada por Administración y no puede editarse.");
    }
    if (existing.departamento) {
      const isLider = await isLiderForInternaApproval(existing.departamento);
      if (!isLider) {
        throw new Error("Solo el lider de la gerencia puede editar esta requisición interna.");
      }
    }
  } else {
    if (existing.coordinador_estatus === "rechazada") {
      throw new Error("Esta requisición externa fue rechazada por el coordinador y no puede editarse.");
    }
    if (adminProcessed) {
      throw new Error("Esta requisición ya fue procesada por Administración y no puede editarse.");
    }
    if (existing.departamento) {
      const isCoord = await isCoordinadorForDepartment(existing.departamento);
      if (!isCoord) {
        const hasCoord = await departmentHasCoordinador(existing.departamento);
        if (hasCoord) {
          throw new Error("Solo el coordinador del departamento puede editar esta requisición externa.");
        }
        const isLider = await isLiderForInternaApproval(existing.departamento);
        if (!isLider) {
          throw new Error("Solo el lider de la gerencia puede editar esta requisición externa (el departamento no tiene coordinador).");
        }
      }
    }
  }

  // A creator can never edit their own requisicion as an approver.
  if (existing.created_by && userId && existing.created_by === userId) {
    throw new Error("No puede modificar su propia requisición como aprobador.");
  }

  // Build the update payload from the provided fields only.
  const updatePayload: Record<string, any> = {};
  if (updates.additional_items !== undefined) updatePayload.additional_items = updates.additional_items;
  if (updates.observaciones_compras !== undefined) updatePayload.observaciones_compras = updates.observaciones_compras;
  if (updates.prioridad !== undefined) updatePayload.prioridad = updates.prioridad;
  if (updates.corresponde_a !== undefined) updatePayload.corresponde_a = updates.corresponde_a;
  if (updates.fecha_solicitud !== undefined) updatePayload.fecha_solicitud = updates.fecha_solicitud;
  if (updates.solicitante !== undefined) updatePayload.solicitante = updates.solicitante;

  const merged = { ...existing, ...updatePayload } as Record<string, unknown>;
  if (!hasApproverMaterialDiff(existing as Record<string, unknown>, merged)) {
    return;
  }

  // If this is the first approver edit and no original_snapshot exists (legacy
  // record created before the migration), capture it NOW from the current live
  // state so the diff has a baseline.
  const isFirstEdit = existing.aprobador_edito !== true;
  if (isFirstEdit && !existing.original_snapshot) {
    updatePayload.original_snapshot = buildRequisicionSnapshot(existing);
  }

  // Mark that the approver modified the requisicion.
  updatePayload.aprobador_edito = true;
  updatePayload.aprobador_edito_por = usuarioId;
  updatePayload.aprobador_edito_at = new Date().toISOString();

  const { error } = await admin
    .from("requisiciones")
    .update(updatePayload)
    .eq("id", id);

  if (error && (error.message || "").includes("column") && (error.message || "").includes("does not exist")) {
    // New columns not found — retry with just the content fields (no snapshot/approver tracking).
    console.warn("[updateRequisicionByApprover] approver columns not found, updating content only");
    const contentOnly: Record<string, any> = {};
    if (updates.additional_items !== undefined) contentOnly.additional_items = updates.additional_items;
    if (updates.observaciones_compras !== undefined) contentOnly.observaciones_compras = updates.observaciones_compras;
    if (updates.prioridad !== undefined) contentOnly.prioridad = updates.prioridad;
    if (updates.corresponde_a !== undefined) contentOnly.corresponde_a = updates.corresponde_a;
    if (updates.fecha_solicitud !== undefined) contentOnly.fecha_solicitud = updates.fecha_solicitud;
    if (updates.solicitante !== undefined) contentOnly.solicitante = updates.solicitante;
    const { error: contentErr } = await admin
      .from("requisiciones")
      .update(contentOnly)
      .eq("id", id);
    if (contentErr) throw contentErr;
  } else if (error) {
    throw error;
  }

  // Notify the creator on the FIRST edit only (avoid spam on subsequent saves).
  if (isFirstEdit && existing.created_by) {
    const approverRole = isInterna ? "Lider" : "Coordinador";
    const requisicionLabel = isInterna
      ? `interna #${id}`
      : `de la OSI N° ${(existing as any).v_osi_formato_completo?.nro_osi || ""}`;
    await notifyCreatorOfApproverChanges(id, existing.created_by, requisicionLabel, approverRole);
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

// Toggle LISTO/PENDIENTE for an item of a General requisition (Administración only)
export async function updateItemVerificacion(
  requisicionId: number,
  itemId: string,
  verificacion: VerificacionStatus,
) {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("No tiene permisos para verificar items de requisiciones.");
  }

  const userClient = await createClient();
  const userResponse = await userClient.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const adminClient = await createAdminClient();
  const { data: record, error: fetchError } = await adminClient
    .from("requisiciones")
    .select("additional_items, tipo_solicitud, coordinador_estatus, lider_estatus, clase_pedido, id_osi")
    .eq("id", requisicionId)
    .single();

  if (fetchError) {
    console.error("[updateItemVerificacion] Fetch error:", JSON.stringify(fetchError));
    throw fetchError;
  }
  assert_record_admin_tramite(record);

  const isListo = verificacion === "listo";
  const items: RequisicionItem[] = (record?.additional_items || []).map(
    (item: RequisicionItem) =>
      item.id === itemId
        ? {
            ...item,
            verificacion,
            verificado_por: isListo ? userId : null,
            verificado_en: isListo ? new Date().toISOString() : null,
          }
        : item,
  );

  const { error } = await adminClient
    .from("requisiciones")
    .update({ additional_items: items })
    .eq("id", requisicionId);

  if (error) {
    console.error("[updateItemVerificacion] Update error:", JSON.stringify(error));
    throw error;
  }
  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
}

export async function registrarEntregaItem(
  requisicionId: number,
  itemId: string,
  payload:
    | { revert: true; force?: boolean }
    | {
        revert?: false;
        cant_entregada: number;
        pedido?: number;
        decision: "cerrado_corto" | "resto_pendiente" | null;
      },
): Promise<{ items: RequisicionItem[]; all_resolved: boolean }> {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("No tiene permisos para registrar entregas.");
  }

  const userClient = await createClient();
  const userResponse = await userClient.auth.getUser();
  const userId = userResponse.data.user?.id || null;
  const at = new Date().toISOString();

  const adminClient = await createAdminClient();
  const { data: record, error: fetchError } = await adminClient
    .from("requisiciones")
    .select("additional_items, tipo_solicitud, estatus_admin, created_by, coordinador_estatus, lider_estatus, clase_pedido, id_osi")
    .eq("id", requisicionId)
    .single();

  if (fetchError) {
    console.error("[registrarEntregaItem] Fetch error:", JSON.stringify(fetchError));
    throw fetchError;
  }
  assert_record_admin_tramite(record);
  if (!usa_flujo_entrega_deposito(record)) {
    throw new Error("La entrega parcial solo aplica a requisiciones de depósito.");
  }

  const current: RequisicionItem[] = record?.additional_items || [];

  const items: RequisicionItem[] = current.map((item) => {
    if (item.id !== itemId) return item;
    if (payload.revert) {
      if (
        !payload.force &&
        (record?.estatus_admin === "procesada" ||
          record?.estatus_admin === "rechazada")
      ) {
        throw new Error("Esta entrega ya quedó tramitada y no se puede deshacer.");
      }
      return clear_item_entrega(item);
    }
    const pedidoForm = Number(payload.pedido);
    const pedido =
      Number.isFinite(pedidoForm) && pedidoForm > 0
        ? pedidoForm
        : item_pedido(item);
    const cant_entregada = Number(payload.cant_entregada);
    if (!Number.isFinite(cant_entregada) || cant_entregada < 0 || cant_entregada > pedido) {
      throw new Error("La cantidad entregada debe estar entre 0 y lo pedido.");
    }
    if (cant_entregada < pedido && !payload.decision) {
      throw new Error("Indique si cierra con esta cantidad o deja el resto pendiente.");
    }
    const cierre: CierreEntrega = resolve_cierre_entrega(
      pedido,
      cant_entregada,
      payload.decision,
    );
    return apply_item_entrega(
      { ...item, cant: pedido },
      cant_entregada,
      cierre,
      userId,
      at,
    );
  });

  const { error } = await adminClient
    .from("requisiciones")
    .update({ additional_items: items })
    .eq("id", requisicionId);

  if (error) {
    console.error("[registrarEntregaItem] Update error:", JSON.stringify(error));
    throw error;
  }

  await sync_req_entregada_and_stock({
    id_requisicion: requisicionId,
    items,
    fill_remaining: false,
  });

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${requisicionId}`);

  if (!payload.revert && record?.created_by) {
    const updated = items.find((row) => row.id === itemId);
    if (
      updated &&
      (updated.cierre_entrega === "resto_pendiente" ||
        updated.cierre_entrega === "cerrado_corto")
    ) {
      await notifyCreatorOfItemEntrega(
        requisicionId,
        record.created_by,
        updated.descripcion || "",
        item_entregado(updated) ?? 0,
        item_pedido(updated),
      );
    }
  }

  return { items, all_resolved: all_items_resolved(items) };
}

// Toggle verification for a fixed item field within an OSI block (Administración only)
export async function updateFixedItemVerificacion(
  requisicionId: number,
  idOsi: number,
  field: "verificacion_traslado" | "verificacion_impresion" | "verificacion_honorarios" | "verificacion_informe_final",
  verificacion: VerificacionStatus,
) {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("No tiene permisos para verificar items de requisiciones.");
  }

  const userClient = await createClient();
  const userResponse = await userClient.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const adminClient = await createAdminClient();
  const { data: record, error: fetchError } = await adminClient
    .from("requisiciones")
    .select("osi_fixed_items, tipo_solicitud, coordinador_estatus, lider_estatus, clase_pedido, id_osi")
    .eq("id", requisicionId)
    .single();

  if (fetchError) {
    console.error("[updateFixedItemVerificacion] Fetch error:", JSON.stringify(fetchError));
    throw fetchError;
  }
  assert_record_admin_tramite(record);

  const isListo = verificacion === "listo";
  const suffixMap: Record<string, string> = {
    verificacion_traslado: "traslado",
    verificacion_impresion: "impresion",
    verificacion_honorarios: "honorarios",
    verificacion_informe_final: "informe_final",
  };
  const suffix = suffixMap[field];
  const fixedItems: OSIFixedItem[] = (record?.osi_fixed_items || []).map(
    (fi: OSIFixedItem) =>
      fi.id_osi === idOsi
        ? {
            ...fi,
            [field]: verificacion,
            [`verificado_por_${suffix}`]: isListo ? userId : null,
            [`verificado_en_${suffix}`]: isListo ? new Date().toISOString() : null,
          }
        : fi,
  );

  const { error } = await adminClient
    .from("requisiciones")
    .update({ osi_fixed_items: fixedItems })
    .eq("id", requisicionId);

  if (error) {
    console.error("[updateFixedItemVerificacion] Update error:", JSON.stringify(error));
    throw error;
  }
  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
}

/** Admin con gestion:edit/process puede agregar/editar ítems de una req abierta. */
export async function updateRequisicionItemsByGestion(
  id: number,
  items: RequisicionItem[],
) {
  const access = await getRequisicionAccess();
  if (!access.can_edit_tramite) {
    throw new Error("No tiene permiso para editar ítems de la requisición.");
  }

  const admin = await createAdminClient();
  const { data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select("estatus_admin, tipo_solicitud, coordinador_estatus, lider_estatus, clase_pedido, id_osi")
    .eq("id", id)
    .maybeSingle();
  if (fetchError || !existing) throw new Error("Requisición no encontrada.");
  assert_record_admin_tramite(existing);
  if (
    existing.estatus_admin === "procesada" ||
    existing.estatus_admin === "rechazada"
  ) {
    throw new Error("No se pueden editar ítems de una requisición ya cerrada.");
  }

  const normalized = (items || []).map((item) => {
    const total = Number(item.total) || 0;
    if (total > 0) {
      return apply_item_money_updates(item, { total });
    }
    return apply_item_money_updates(item, {
      costo_unitario: Number(item.costo_unitario) || 0,
    });
  });

  const { error } = await admin
    .from("requisiciones")
    .update({ additional_items: normalized })
    .eq("id", id);
  if (error) throw error;

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

// Mark all additional_items and osi_fixed_items as "listo" (Administración only)
export async function markAllItemsVerificadas(requisicionId: number) {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("No tiene permisos para verificar items de requisiciones.");
  }

  const userClient = await createClient();
  const userResponse = await userClient.auth.getUser();
  const userId = userResponse.data.user?.id || null;

  const adminClient = await createAdminClient();
  const { data: record, error: fetchError } = await adminClient
    .from("requisiciones")
    .select("additional_items, osi_fixed_items, tipo_solicitud, coordinador_estatus, lider_estatus, clase_pedido, id_osi")
    .eq("id", requisicionId)
    .single();

  if (fetchError) {
    console.error("[markAllItemsVerificadas] Fetch error:", JSON.stringify(fetchError));
    throw fetchError;
  }
  assert_record_admin_tramite(record);

  const nowIso = new Date().toISOString();
  const items = stamp_additional_items_listo(
    (record?.additional_items || []) as RequisicionItem[],
    userId,
    nowIso,
  );
  const fixedItems = stamp_fixed_items_listo(
    (record?.osi_fixed_items || []) as OSIFixedItem[],
    userId,
    nowIso,
  );

  const { error } = await adminClient
    .from("requisiciones")
    .update({ additional_items: items, osi_fixed_items: fixedItems })
    .eq("id", requisicionId);

  if (error) {
    console.error("[markAllItemsVerificadas] Update error:", JSON.stringify(error));
    throw error;
  }
  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
}

// Save partial verification progress and notify the creator (Administración only)
export async function saveVerificacionProgress(requisicionId: number) {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("No tiene permisos para guardar el avance de verificación.");
  }

  const supabase = await createAdminClient();

  const { data: record, error: fetchError } = await supabase
    .from("requisiciones")
    .select(`
      created_by,
      additional_items,
      osi_fixed_items,
      tipo_solicitud,
      coordinador_estatus,
      lider_estatus,
      clase_pedido,
      id_osi,
      v_osi_formato_completo!left (nro_osi)
    `)
    .eq("id", requisicionId)
    .single();

  if (fetchError) throw fetchError;
  assert_record_admin_tramite(record);

  const fixedItems: OSIFixedItem[] = record?.osi_fixed_items || [];
  const additionalItems: RequisicionItem[] = record?.additional_items || [];

  const fixedVerifiedCount = fixedItems.reduce(
    (sum, fi) =>
      sum +
      (fi.verificacion_traslado === "listo" ? 1 : 0) +
      (fi.verificacion_impresion === "listo" ? 1 : 0) +
      (fi.verificacion_honorarios === "listo" ? 1 : 0) +
      (fi.verificacion_informe_final === "listo" ? 1 : 0),
    0,
  );
  const fixedTotalCount = fixedItems.length * 4;
  const additionalVerifiedCount =
    record?.tipo_solicitud === "Interno"
      ? count_items_resolved(additionalItems)
      : additionalItems.filter((item) => item.verificacion === "listo").length;
  const verifiedCount = fixedVerifiedCount + additionalVerifiedCount;
  const totalCount = fixedTotalCount + additionalItems.length;

  if (record?.created_by) {
    const requisicionLabel = record.tipo_solicitud === "Interno"
      ? "interna"
      : `de la OSI N° ${(record.v_osi_formato_completo as any)?.nro_osi || ""}`;
    await notifyCreatorOfPartialVerificacion(
      requisicionId,
      record.created_by,
      verifiedCount,
      totalCount,
      requisicionLabel,
    );
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  return { verifiedCount, totalCount };
}

// Get facilitators for dropdown with banking details (cached 5 minutes)
const getFacilitatorsForDropdownCached = unstable_cache(
  async (target: DevDbTarget) => {
    const supabase = await createAdminClient(target);
    const { data, error } = await supabase
      .from("facilitadores")
      .select(`
        id, 
        nombre_apellido, 
        cedula, 
        rif,
        telefono,
        datos_bancarios (
          banco,
          nro_cuenta,
          tipo_cuenta,
          es_principal
        )
      `)
      .eq("is_active", true)
      .order("nombre_apellido");

    if (error) throw error;
    return data;
  },
  ["facilitators-for-dropdown"],
  { tags: ["facilitators"], revalidate: 300 }
);

export async function getFacilitatorsForDropdown() {
  return getFacilitatorsForDropdownCached(await peek_dev_db_target());
}

// Get USD→VES exchange rate for display in requisicion view
export async function getExchangeRate(): Promise<number | null> {
  return await getUsdToVesRate();
}

// Update facilitador banking details from admin requisicion view.
// Updates both the requisiciones snapshot AND the facilitadores/datos_bancarios master tables.
export async function updateFacilitadorBankingDetails(
  requisicionId: number,
  updates: {
    banco: string;
    nro_cuenta: string;
    telefono_facilitador: string;
    cedula_facilitador: string;
    rif_facilitador: string;
  },
) {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("Solo Administración puede editar los datos del facilitador.");
  }

  const supabase = await createAdminClient();

  // Fetch the requisicion to get cod_facilitador
  const { data: requisicion, error: reqError } = await supabase
    .from("requisiciones")
    .select("cod_facilitador")
    .eq("id", requisicionId)
    .single();

  if (reqError || !requisicion) {
    throw new Error("No se pudo encontrar la requisición.");
  }

  const facilitadorId = requisicion.cod_facilitador;
  const banco = updates.banco.trim();
  const nroCuenta = updates.nro_cuenta.trim();
  const telefono = updates.telefono_facilitador.trim();
  const cedula = updates.cedula_facilitador.trim();
  // facilitadores.rif es único. El vacío ya lo usa otro facilitador;
  // NULL sí puede repetirse, el texto "" no.
  const rif = updates.rif_facilitador.trim() || null;
  // datos_bancarios.nro_cuenta es varchar(25). La requisición guarda el texto completo.
  const nroCuentaMaestro = nroCuenta.replace(/\D/g, "").slice(0, 20) || nroCuenta.slice(0, 25);

  // 1. Update the requisiciones snapshot
  const { error: snapshotError } = await supabase
    .from("requisiciones")
    .update({
      banco,
      nro_cuenta: nroCuenta,
      telefono_facilitador: telefono,
      cedula_facilitador: cedula,
      rif_facilitador: rif,
    })
    .eq("id", requisicionId);

  if (snapshotError) {
    console.error("[updateFacilitadorBankingDetails] Snapshot update error:", JSON.stringify(snapshotError));
    throw new Error("Error al actualizar el snapshot de la requisición.");
  }

  // 2. Update facilitadores master table if we have a valid facilitador id
  if (facilitadorId) {
    const { error: facError } = await supabase
      .from("facilitadores")
      .update({
        cedula: cedula || null,
        rif,
        telefono: telefono || null,
        fecha_actualizacion: new Date().toISOString(),
      })
      .eq("id", facilitadorId);

    if (facError) {
      console.error("Error updating facilitadores table:", facError);
      // La requisición ya quedó guardada. El índice único de RIF no debe
      // hacer parecer que los datos del pago se perdieron.
      revalidatePath(`/requisiciones/view/${requisicionId}`);
      return { success: true };
    }

    // 3. Update or insert the principal datos_bancarios record
    const { data: existingBank, error: existingBankError } = await supabase
      .from("datos_bancarios")
      .select("id")
      .eq("id_facilitador", facilitadorId)
      .eq("es_principal", true)
      .maybeSingle();

    if (existingBankError) {
      console.error("Error reading datos_bancarios:", existingBankError);
      revalidatePath(`/requisiciones/view/${requisicionId}`);
      return { success: true };
    }

    if (existingBank) {
      const { error: bankError } = await supabase
        .from("datos_bancarios")
        .update({
          banco: banco || null,
          nro_cuenta: nroCuentaMaestro || null,
        })
        .eq("id", existingBank.id);

      if (bankError) {
        console.error("Error updating datos_bancarios:", bankError);
        revalidatePath(`/requisiciones/view/${requisicionId}`);
        return { success: true };
      }
    } else {
      // No principal banking record exists — create one
      const { error: bankInsertError } = await supabase
        .from("datos_bancarios")
        .insert({
          id_facilitador: facilitadorId,
          banco: banco || null,
          nro_cuenta: nroCuentaMaestro || null,
          es_principal: true,
          cedula_titular: cedula ? cedula.slice(0, 20) : null,
          nombre_titular: null,
          tipo_cuenta: null,
          telefono_pago_movil: telefono ? telefono.slice(0, 50) : null,
        });

      if (bankInsertError) {
        console.error("Error inserting datos_bancarios:", bankInsertError);
        revalidatePath(`/requisiciones/view/${requisicionId}`);
        return { success: true };
      }
    }
  }

  revalidatePath(`/requisiciones/view/${requisicionId}`);
  return { success: true };
}

// Refresh requisicion data (fixed items snapshot) from the master OSI record.
// This resolves inconsistencies between the historical snapshot and the current OSI truth.
export async function refreshRequisicionFromOSI(requisicionId: number) {
  if (!(await isRequisicionesAdmin())) {
    throw new Error("Solo Administración puede sincronizar datos con la OSI.");
  }

  const supabase = await createClient();

  // 1. Get the current requisicion record to find linked OSIs
  const { data: record, error: fetchError } = await supabase
    .from("requisiciones")
    .select(`
      *,
      requisiciones_osis!requisiciones_osis_id_requisicion_fkey (id_osi)
    `)
    .eq("id", requisicionId)
    .single();

  if (fetchError || !record) {
    throw new Error("No se pudo encontrar la requisición.");
  }

  // 2. Identify all OSI IDs to refresh
  const osiIds: number[] = [];
  if (record.id_osi) osiIds.push(record.id_osi);
  
  if (record.requisiciones_osis && record.requisiciones_osis.length > 0) {
    record.requisiciones_osis.forEach((ro: any) => {
      if (ro.id_osi && !osiIds.includes(ro.id_osi)) {
        osiIds.push(ro.id_osi);
      }
    });
  }

  if (osiIds.length === 0) {
    throw new Error("Esta requisición no tiene OSIs vinculadas para sincronizar.");
  }

  // 3. Fetch fresh data for these OSIs
  const { data: freshOsis, error: freshError } = await supabase
    .from("v_osi_formato_completo")
    .select("*")
    .in("id_osi", osiIds);

  if (freshError || !freshOsis || freshOsis.length === 0) {
    throw new Error("No se pudo obtener información actualizada de las OSIs.");
  }

  const freshOsiMap = new Map(freshOsis.map((o: any) => [o.id_osi, o]));

  // 4. Update osi_fixed_items array
  const currentFixedItems: OSIFixedItem[] = record.osi_fixed_items || [];
  const updatedFixedItems: OSIFixedItem[] = currentFixedItems.map((fi) => {
    const fresh = freshOsiMap.get(fi.id_osi);
    if (!fresh) return fi;

    return {
      ...fi,
      nro_osi: fresh.nro_osi,
      costo_traslado: fresh.costo_traslado || 0,
      impresion_total: fresh.costo_impresion_material || 0,
      honorarios_horas: fresh.horas_honorarios_instructor || 0,
      honorarios_costo_hora: fresh.tarifa_hora_honorarios || 0,
      honorarios_total: fresh.costo_honorarios_instructor || 0,
    };
  });

  // 5. Update legacy snapshot fields from the first (primary) OSI
  const primaryOsi = freshOsiMap.get(record.id_osi || osiIds[0]);
  const updates: any = {
    osi_fixed_items: updatedFixedItems,
  };

  if (primaryOsi) {
    updates.costo_traslado = (record.dias_traslado || 1) * (primaryOsi.costo_traslado || 0);
    updates.impresion_total = primaryOsi.costo_impresion_material || 0;
    updates.honorarios_total = primaryOsi.costo_honorarios_instructor || 0;
  }

  // 6. Save updates
  const { error: updateError } = await supabase
    .from("requisiciones")
    .update(updates)
    .eq("id", requisicionId);

  if (updateError) {
    console.error("Error updating requisicion from OSI:", updateError);
    throw new Error("Error al guardar los datos actualizados.");
  }

  revalidatePath(`/requisiciones/view/${requisicionId}`);
  return { success: true };
}

// Acknowledge receipt of a processed requisicion (creator only)
export async function acknowledgeRequisicionReceipt(id: number) {
  const supabase = await createClient();
  const userResponse = await supabase.auth.getUser();
  const userId = userResponse.data.user?.id;

  if (!userId) {
    throw new Error("Debe iniciar sesión para confirmar la recepción.");
  }

  // Fetch the requisicion to verify ownership and status
  const { data: req, error: fetchError } = await supabase
    .from("requisiciones")
    .select("created_by, estatus_admin, acuse_recibido, procesada_por, tipo_solicitud, v_osi_formato_completo!left (nro_osi)")
    .eq("id", id)
    .single();

  if (fetchError || !req) {
    throw new Error("No se encontró la requisición.");
  }

  // Only the creator can acknowledge
  if (req.created_by !== userId) {
    throw new Error("Solo el solicitante puede confirmar la recepción.");
  }

  // Only when procesada
  if (req.estatus_admin !== "procesada") {
    throw new Error("Solo se puede confirmar la recepción de requisiciones procesadas.");
  }

  // Prevent double acknowledge
  if (req.acuse_recibido) {
    throw new Error("Ya se ha confirmado la recepción de esta requisición.");
  }

  // Update the record
  const { error: updateError } = await supabase
    .from("requisiciones")
    .update({
      acuse_recibido: true,
      acuse_recibido_at: new Date().toISOString(),
      acuse_recibido_por: userId,
    })
    .eq("id", id);

  if (updateError) throw updateError;

  await sync_req_entregada_and_stock({
    id_requisicion: id,
    fill_remaining: true,
  });

  // Notify the admin who processed it
  if (req.procesada_por) {
    const adminClient = await createAdminClient();
    const { data: creator } = await adminClient
      .from("usuarios")
      .select("nombre_apellido")
      .eq("id_auth", userId)
      .single();

    const solicitanteName = creator?.nombre_apellido || "El solicitante";
    const requisicionLabel = req.tipo_solicitud === "Interno"
      ? "interna"
      : `de la OSI N° ${(req.v_osi_formato_completo as any)?.nro_osi || ""}`;

    await notifyAdminOfAcuseRecibo(id, req.procesada_por, solicitanteName, requisicionLabel);
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}

const DEFAULT_LIMITE_LIDER_USD = 100;

/** Lee el límite USD (columna histórica `umbral_lider_usd`). */
export async function getLimiteLiderUsd(): Promise<number> {
  try {
    const admin = await createAdminClient();
    const { data, error } = await admin
      .from("requisiciones_ajustes")
      .select("umbral_lider_usd")
      .eq("id", 1)
      .maybeSingle();
    if (error || data?.umbral_lider_usd == null) return DEFAULT_LIMITE_LIDER_USD;
    return Number(data.umbral_lider_usd);
  } catch {
    return DEFAULT_LIMITE_LIDER_USD;
  }
}

export async function updateLimiteLiderUsd(limite: number) {
  const access = await getRequisicionAccess();
  if (!access.can_edit_config) {
    throw new Error("Solo el líder de Administración o Admin TED pueden cambiar el límite.");
  }
  const value = Number(limite);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("El límite debe ser un número mayor o igual a 0.");
  }
  const admin = await createAdminClient();
  const { error } = await admin.from("requisiciones_ajustes").upsert({
    id: 1,
    umbral_lider_usd: value,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath("/requisiciones/configuracion");
}

export async function confirmInternaCostos(
  _id: number,
  _items?: RequisicionItem[],
  _opts?: { selected_item_ids?: string[] },
) {
  throw new Error(
    "La estimación de costos y el umbral del líder están desactivados (modo provisional). El líder aprueba sin montos.",
  );
}

/**
 * Corrige el departamento (y gerencia derivada) de una requisición ya emitida.
 * Solo Administración operativa con `requisiciones:gestion:edit`.
 */
export async function updateRequisicionDepartamento(
  id: number,
  departamento: string,
) {
  const access = await getRequisicionAccess();
  if (!access.can_edit_departamento_emitida) {
    throw new Error(
      "No tiene permiso para editar el departamento de una requisición emitida.",
    );
  }

  const nombre = (departamento || "").trim();
  if (!nombre) {
    throw new Error("Seleccione un departamento válido.");
  }

  const catalogHit = access.catalog.find(
    (row) => row.nombre.trim().toLowerCase() === nombre.toLowerCase(),
  );
  if (!catalogHit) {
    throw new Error("El departamento seleccionado no existe o no está activo.");
  }

  const admin = await createAdminClient();
  const { data: existing, error: fetchError } = await admin
    .from("requisiciones")
    .select("id, departamento, gerencia_solicitante")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    throw new Error("Requisición no encontrada.");
  }

  const gerencia = (catalogHit.gerencia || "").trim() || existing.gerencia_solicitante || null;

  const { error } = await admin
    .from("requisiciones")
    .update({
      departamento: catalogHit.nombre,
      gerencia_solicitante: gerencia,
    })
    .eq("id", id);

  if (error) {
    throw new Error(
      typeof error.message === "string" && error.message.trim()
        ? `No se pudo actualizar el departamento: ${error.message}`
        : "No se pudo actualizar el departamento.",
    );
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
  revalidatePath(`/requisiciones/edit/${id}`);

  return {
    departamento: catalogHit.nombre,
    gerencia_solicitante: gerencia,
  };
}
