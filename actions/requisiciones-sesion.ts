"use server";

import { revalidatePath } from "next/cache";
import { getRequisicionAccess } from "@/actions/requisiciones-access-context";
import { createAdminClient } from "@/lib/supabase/server";

export type SesionOsiOpcion = {
  id: number;
  nro_sesion: number | null;
  fecha: string | null;
};

/** Sesiones de la OSI, para mostrar o asignar la que le falta a una requisición. */
export async function listar_sesiones_de_osi(id_osi: number): Promise<SesionOsiOpcion[]> {
  if (!Number.isInteger(id_osi) || id_osi <= 0) return [];
  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("osi_sesion")
    .select("id, nro_sesion, fecha")
    .eq("id_osi", id_osi)
    .order("nro_sesion", { ascending: true });
  if (error) return [];
  return (data || []) as SesionOsiOpcion[];
}

/**
 * Asigna la sesión de una requisición que se emitió sin ella.
 * No cambia una que ya tiene sesión.
 */
export async function asignar_sesion_requisicion(id: number, id_sesion: number) {
  const access = await getRequisicionAccess();
  if (!access.can_edit_tramite) {
    throw new Error("No tiene permiso para asignar la sesión.");
  }
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(id_sesion) || id_sesion <= 0) {
    throw new Error("Seleccione una sesión.");
  }

  const admin = await createAdminClient();
  const { data: req, error: fetch_error } = await admin
    .from("requisiciones")
    .select("id, id_osi, id_sesion, deleted_at")
    .eq("id", id)
    .maybeSingle();
  if (fetch_error || !req || req.deleted_at) {
    throw new Error("Requisición no encontrada.");
  }
  if (req.id_sesion) {
    throw new Error("Esta requisición ya tiene sesión.");
  }
  if (!req.id_osi) {
    throw new Error("Esta requisición no está ligada a una OSI.");
  }

  const { data: sesion } = await admin
    .from("osi_sesion")
    .select("id, id_osi")
    .eq("id", id_sesion)
    .maybeSingle();
  if (!sesion || sesion.id_osi !== req.id_osi) {
    throw new Error("Esa sesión no pertenece a la OSI de esta requisición.");
  }

  const { error } = await admin
    .from("requisiciones")
    .update({ id_sesion })
    .eq("id", id)
    .is("id_sesion", null);
  if (error) throw error;

  const { error: sync_error } = await admin.rpc("fn_req_sync_suspension_osi", {
    p_id_osi: req.id_osi,
  });
  if (sync_error) {
    console.error("[asignar_sesion_requisicion] sync suspensión", sync_error);
  }

  revalidatePath("/requisiciones");
  revalidatePath("/requisiciones/gestion");
  revalidatePath(`/requisiciones/view/${id}`);
}
