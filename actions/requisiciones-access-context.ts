"use server";

import { cache } from "react";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getUserPermissionsByApp, getUserRolesByApp } from "@/actions/apps";
import {
  flatten_permission_slugs,
  is_admin_operative,
  request_dept_names,
  resolve_stamp_territory,
  type DeptCatalogRow,
} from "@/lib/requisiciones-dept-context";
import { deptNameInList } from "@/lib/requisiciones-gerencia";
import {
  REQ_CONFIG_MANAGE,
  REQ_GESTION_EDIT,
  REQ_GESTION_APPROVE_AUMENTO,
  REQ_GESTION_PROCESS,
  REQ_INVENTARIO_ACCESS,
  REQ_INVENTARIO_CONSUME,
  REQ_INVENTARIO_REQUEST,
  REQ_SOLICITUD_ACCESS,
  REQ_SOLICITUD_ACCESS_DEPTO,
  REQ_SOLICITUD_CREATE,
  REQ_SOLICITUD_EDIT,
} from "@/lib/requisiciones-slugs";

export const getCurrentUserUsuarioId = cache(async (): Promise<number | null> => {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const admin = await createAdminClient();
    const { data: usuario } = await admin
      .from("usuarios")
      .select("id")
      .eq("id_auth", user.id)
      .single();
    return usuario?.id ?? null;
  } catch {
    return null;
  }
});

export const getCurrentUserDepartment = cache(async (): Promise<string | null> => {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const admin = await createAdminClient();
    const { data: usuario } = await admin
      .from("usuarios")
      .select("departamentos!usuarios_departamento_fkey(nombre)")
      .eq("id_auth", user.id)
      .single();
    return (usuario?.departamentos as { nombre?: string } | null)?.nombre || null;
  } catch {
    return null;
  }
});

export type RequisicionAccess = {
  usuario_id: number | null;
  slugs: string[];
  roles_by_app: Record<string, string>;
  home_dept: string | null;
  catalog: DeptCatalogRow[];
  request_depts: string[];
  coord_depts: string[];
  lider_depts: string[];
  can_create: boolean;
  can_access_own: boolean;
  can_access_depto: boolean;
  can_edit_own: boolean;
  can_process: boolean;
  can_edit_tramite: boolean;
  /** Admin operativo + gestion:edit: puede corregir departamento tras emitir. */
  can_edit_departamento_emitida: boolean;
  can_approve_coord: boolean;
  can_approve_lider: boolean;
  can_approve_aumento: boolean;
  can_edit_config: boolean;
  can_select_dept: boolean;
  /** Ver inventario (alcance depto / ejecutante). */
  can_view_inventario: boolean;
  /** Consumo / agotado en su alcance. */
  can_consume_inventario: boolean;
  /** Solicitar reabastecimiento desde inventario. */
  can_request_inventario: boolean;
};

const get_departamento_catalog = cache(async (): Promise<DeptCatalogRow[]> => {
  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("departamentos")
    .select("id, nombre, gerencia")
    .eq("esta_activo", true);
  if (error) {
    console.error("[get_departamento_catalog]", error);
    return [];
  }
  return (data || []) as DeptCatalogRow[];
});

const get_led_gerencia_nombres = cache(async (usuario_id: number | null): Promise<string[]> => {
  if (!usuario_id) return [];
  try {
    const admin = await createAdminClient();
    const { data, error } = await admin
      .from("gerencias")
      .select("nombre")
      .eq("lider", usuario_id);
    if (error) {
      console.error("[get_led_gerencia_nombres]", error);
      return [];
    }
    return (data || [])
      .map((row: { nombre: string | null }) => row.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));
  } catch {
    return [];
  }
});

/** Depts where this user is `departamentos.coordinador`. */
const get_organigram_coord_dept_names = cache(
  async (usuario_id: number | null): Promise<string[]> => {
    if (!usuario_id) return [];
    try {
      const admin = await createAdminClient();
      const { data, error } = await admin
        .from("departamentos")
        .select("nombre")
        .eq("coordinador", usuario_id)
        .eq("esta_activo", true);
      if (error) {
        console.error("[get_organigram_coord_dept_names]", error);
        return [];
      }
      return (data || [])
        .map((row: { nombre: string | null }) => row.nombre)
        .filter((nombre): nombre is string => Boolean(nombre));
    } catch {
      return [];
    }
  },
);

export const getRequisicionAccess = cache(async (): Promise<RequisicionAccess> => {
  const [perms_by_app, roles_by_app, home_dept, usuario_id, catalog] = await Promise.all([
    getUserPermissionsByApp(),
    getUserRolesByApp(),
    getCurrentUserDepartment(),
    getCurrentUserUsuarioId(),
    get_departamento_catalog(),
  ]);
  const [led_gerencias, organigram_coord_depts] = await Promise.all([
    get_led_gerencia_nombres(usuario_id),
    get_organigram_coord_dept_names(usuario_id),
  ]);
  const slugs = flatten_permission_slugs(perms_by_app);
  const slug_set = new Set(slugs);
  const stamp = resolve_stamp_territory({
    slugs,
    roles_by_app,
    catalog,
    organigram_coord_depts,
    led_gerencias,
  });
  const can_approve_coord = stamp.can_approve_coord;
  const can_approve_lider = stamp.can_approve_lider;
  const coord_depts = stamp.coord_depts;
  const lider_depts = stamp.lider_depts;

  const request_depts = request_dept_names({
    catalog,
    home_dept,
    roles_by_app,
  });

  return {
    usuario_id,
    slugs,
    roles_by_app,
    home_dept,
    catalog,
    request_depts,
    coord_depts,
    lider_depts,
    can_create: slug_set.has(REQ_SOLICITUD_CREATE),
    can_access_own: slug_set.has(REQ_SOLICITUD_ACCESS) || slug_set.has(REQ_SOLICITUD_CREATE),
    can_access_depto: slug_set.has(REQ_SOLICITUD_ACCESS_DEPTO),
    can_edit_own: slug_set.has(REQ_SOLICITUD_EDIT),
    can_process: slug_set.has(REQ_GESTION_PROCESS),
    can_edit_tramite: slug_set.has(REQ_GESTION_EDIT) || slug_set.has(REQ_GESTION_PROCESS),
    can_edit_departamento_emitida:
      slug_set.has(REQ_GESTION_EDIT) && is_admin_operative(roles_by_app),
    can_approve_coord,
    can_approve_lider,
    can_approve_aumento: slug_set.has(REQ_GESTION_APPROVE_AUMENTO),
    can_edit_config: slug_set.has(REQ_CONFIG_MANAGE),
    can_select_dept: is_admin_operative(roles_by_app),
    can_view_inventario:
      slug_set.has(REQ_INVENTARIO_ACCESS) ||
      slug_set.has(REQ_INVENTARIO_CONSUME) ||
      slug_set.has(REQ_INVENTARIO_REQUEST) ||
      slug_set.has(REQ_GESTION_PROCESS) ||
      slug_set.has(REQ_SOLICITUD_CREATE) ||
      slug_set.has(REQ_SOLICITUD_ACCESS),
    can_consume_inventario:
      slug_set.has(REQ_INVENTARIO_CONSUME) || slug_set.has(REQ_GESTION_PROCESS),
    can_request_inventario:
      slug_set.has(REQ_INVENTARIO_REQUEST) ||
      slug_set.has(REQ_SOLICITUD_CREATE) ||
      slug_set.has(REQ_GESTION_PROCESS),
  };
});

export async function user_covers_coord_dept(deptName: string | null | undefined) {
  const access = await getRequisicionAccess();
  return (
    access.can_approve_coord &&
    Boolean(deptName) &&
    access.coord_depts.some(
      (nombre) => nombre.toLowerCase() === deptName!.trim().toLowerCase(),
    )
  );
}

export async function user_covers_lider_dept(deptName: string | null | undefined) {
  const access = await getRequisicionAccess();
  return access.can_approve_lider && deptNameInList(deptName, access.lider_depts);
}

export async function list_request_departments() {
  const access = await getRequisicionAccess();
  return access.request_depts.map((nombre) => {
    const hit = access.catalog.find((row) => row.nombre === nombre);
    return {
      id: hit?.id ?? null,
      nombre,
      gerencia: hit?.gerencia || "",
    };
  });
}

/** Catálogo completo (activos) para reasignar departamento en trámite Admin. */
export async function list_catalog_departments_for_admin_edit() {
  const access = await getRequisicionAccess();
  if (!access.can_edit_departamento_emitida) return [];
  return access.catalog
    .map((row) => ({
      nombre: row.nombre,
      gerencia: row.gerencia || "",
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
