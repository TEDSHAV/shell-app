"use server";

import { getUserPermissionsByApp } from "@/actions/apps";
import { isPlanGerenciaUser, isTedMember } from "@/actions/ted";
import { getAppById } from "@/config/apps";
import { has_permission_slug } from "@/lib/ted-slugs";
import { REQ_MONTOS_VER } from "@/lib/requisiciones-slugs";
import { sum_osi_req_slice, sum_req_direct_cost } from "@/lib/osi-req-cost-gate";
import { createAdminClient } from "@/lib/supabase/server";
import {
  agrupar_trazabilidad,
  type AnalisisTraza,
  type EccTraza,
  type OsiTraza,
  type Trazabilidad,
} from "@/features/requisiciones/lib/req-trazabilidad";

export type OsiTrazaVista = OsiTraza & { href_osi: string };

export type EccTrazaVista = Omit<EccTraza, "osis"> & {
  href_ecc: string | null;
  href_presupuesto: string | null;
  osis: OsiTrazaVista[];
};

export type TrazabilidadVista = {
  conteo: Trazabilidad["conteo"];
  tarjetas: EccTrazaVista[];
  error: string | null;
};

function url_negocios(path: string): string {
  return `${getAppById("negocios")?.upstreamUrl ?? ""}${path}`;
}

async function por_lotes<T>(
  ids: number[],
  leer: (lote: number[]) => Promise<T[]>,
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    out.push(...(await leer(ids.slice(i, i + 200))));
  }
  return out;
}

type FilaReq = {
  id: number;
  solicitante: string | null;
  estatus_admin: string | null;
  clase_pedido: string | null;
  tipo_solicitud: string | null;
  id_osi: number | null;
  aumento_costos_justificacion: string | null;
  aumento_costos_analisis: AnalisisTraza | null;
  osi_fixed_items: unknown;
  additional_items: unknown;
  id_sesion: number | null;
};

/**
 * Quién ve montos de nivel y la trazabilidad.
 * El permiso es `requisiciones:montos:ver`. Gerencia y admin TED lo tienen
 * también por su rol, aunque el slug todavía no esté en su ficha.
 */
export async function puede_ver_trazabilidad(): Promise<boolean> {
  const [gerencia, ted, perms] = await Promise.all([
    isPlanGerenciaUser(),
    isTedMember(),
    getUserPermissionsByApp(),
  ]);
  if (has_permission_slug(perms, REQ_MONTOS_VER)) return true;
  return gerencia || ted;
}

/** Externas con OSI: cadena ECC, presupuesto, OSI y requisición, con el nivel guardado. */
export async function cargar_trazabilidad_requisiciones(): Promise<TrazabilidadVista> {
  const vacio: TrazabilidadVista = {
    conteo: { 0: 0, 1: 0, 2: 0, 3: 0 },
    tarjetas: [],
    error: null,
  };
  if (!(await puede_ver_trazabilidad())) {
    return { ...vacio, error: "No tienes acceso a la trazabilidad." };
  }
  try {
    const admin = await createAdminClient();
    const { data, error } = await admin
      .from("requisiciones")
      .select(
        "id,solicitante,estatus_admin,clase_pedido,tipo_solicitud,id_osi,id_sesion,aumento_costos_justificacion,aumento_costos_analisis,osi_fixed_items,additional_items",
      )
      .is("deleted_at", null)
      .not("id_osi", "is", null)
      .order("id", { ascending: false });
    if (error) return { ...vacio, error: error.message };

    const reqs = ((data || []) as FilaReq[]).filter((row) => {
      if (!row.id_osi) return false;
      if (row.clase_pedido === "servicio_inventario") return false;
      if (row.clase_pedido === "departamento") return false;
      if (row.tipo_solicitud === "Interno") return false;
      return true;
    });
    const osi_ids = [...new Set(reqs.map((row) => row.id_osi as number))];
    if (osi_ids.length === 0) return vacio;

    const osis = await por_lotes(osi_ids, async (lote) => {
      const { data: filas, error: osi_error } = await admin
        .from("ejecucion_osi")
        .select("id,nro_osi_secuencial,id_ecc,id_presupuesto")
        .in("id", lote);
      if (osi_error) throw new Error(osi_error.message);
      const niveles = await admin
        .from("ejecucion_osi")
        .select("id,nivel_descuento_utilidad" as "id")
        .in("id", lote);
      const nivel_por_id = new Map(
        ((niveles.data || []) as unknown as Array<{
          id: number;
          nivel_descuento_utilidad: number | null;
        }>).map((fila) => [fila.id, fila.nivel_descuento_utilidad]),
      );
      const { data: vistas, error: vista_error } = await admin
        .from("v_osi_formato_completo")
        .select(
          "id_osi,nro_osi,servicio,nombre_empresa,clase_ecc,tipo_servicio,horas_academicas_ejecucion,horas_academicas_solped,st_dias_campo,st_dias_informe,costo_honorarios_instructor,costo_impresion_material,costo_traslado,traslado_externo",
        )
        .in("id_osi", lote);
      if (vista_error) throw new Error(vista_error.message);
      const vista_por_id = new Map(
        (vistas || []).map((vista) => [Number(vista.id_osi), vista]),
      );
      return (filas || []).map((fila) => {
        const vista = vista_por_id.get(fila.id);
        const horas_ejecucion = Number(vista?.horas_academicas_ejecucion ?? 0);
        const horas_solped = Number(vista?.horas_academicas_solped ?? 0);
        const dias = Number(vista?.st_dias_campo ?? 0) + Number(vista?.st_dias_informe ?? 0);
        const tipo = String(vista?.tipo_servicio ?? "").toLowerCase();
        const clase = String(vista?.clase_ecc ?? "").toLowerCase();
        return {
          id: fila.id,
          nro: vista?.nro_osi || fila.nro_osi_secuencial,
          id_ecc: fila.id_ecc,
          id_presupuesto: fila.id_presupuesto,
          servicio: vista?.servicio ?? null,
          empresa: vista?.nombre_empresa ?? null,
          costo: sum_osi_req_slice(vista),
          nivel_guardado: nivel_por_id.get(fila.id) ?? null,
          horas: horas_ejecucion > 0 ? horas_ejecucion : horas_solped > 0 ? horas_solped : null,
          dias: dias > 0 ? dias : null,
          is_st: clase === "consolidada" || tipo.includes("tecnic") || dias > 0,
        };
      });
    });

    const ecc_ids = [...new Set(osis.map((osi) => osi.id_ecc).filter((id) => id > 0))];
    const encabezados = ecc_ids.length
      ? await por_lotes(ecc_ids, async (lote) => {
          const { data: filas, error: ecc_error } = await admin
            .from("ecc_encabezado")
            .select("id,nro_ecc,id_presupuesto_aprobado,id_trato,clase_ecc,horas_totales,cantidad_dias_campo,cantidad_dias_informe,cantidad_dias_total")
            .in("id", lote);
          if (ecc_error) throw new Error(ecc_error.message);
          const { data: totales, error: tot_error } = await admin
            .from("ecc_totales")
            .select("id_ecc,monto_utilidad,monto_gastos_admin,monto_impuestos,monto_iva,total_general,subtotal_costos_directos")
            .in("id_ecc", lote);
          if (tot_error) throw new Error(tot_error.message);
          const tot = new Map((totales || []).map((row) => [row.id_ecc, row]));
          return (filas || []).map((fila) => {
            const totales_ecc = tot.get(fila.id);
            const dias_campo = Number(fila.cantidad_dias_campo ?? 0);
            const dias_informe = Number(fila.cantidad_dias_informe ?? 0);
            const dias = dias_campo > 0 || dias_informe > 0
              ? dias_campo + dias_informe
              : Number(fila.cantidad_dias_total ?? 0);
            const impuestos = totales_ecc?.monto_impuestos ?? totales_ecc?.monto_iva ?? null;
            return {
              id: fila.id,
              nro: fila.nro_ecc != null ? String(fila.nro_ecc) : null,
              utilidad: totales_ecc?.monto_utilidad ?? null,
              gadmin: totales_ecc?.monto_gastos_admin ?? null,
              total: totales_ecc?.total_general ?? null,
              costos_directos: totales_ecc?.subtotal_costos_directos ?? null,
              impuestos,
              horas: fila.horas_totales,
              dias: dias > 0 ? dias : null,
              is_st: String(fila.clase_ecc ?? "").toLowerCase() === "consolidada" || dias > 0,
              id_presupuesto: fila.id_presupuesto_aprobado,
              id_trato: fila.id_trato,
            };
          });
        })
      : [];

    const ppto_ids = [
      ...new Set(
        [
          ...osis.map((osi) => osi.id_presupuesto),
          ...encabezados.map((ecc) => ecc.id_presupuesto),
        ].filter((id): id is number => id != null && id > 0),
      ),
    ];
    const presupuestos = ppto_ids.length
      ? await por_lotes(ppto_ids, async (lote) => {
          const { data: filas, error: ppto_error } = await admin
            .from("presupuestos")
            .select("id,nro_presupuesto")
            .in("id", lote);
          if (ppto_error) throw new Error(ppto_error.message);
          const { data: detalles, error: det_error } = await admin
            .from("presupuesto_detalles")
            .select("id_presupuesto,total_item")
            .in("id_presupuesto", lote);
          if (det_error) throw new Error(det_error.message);
          const total_por_id = new Map<number, number>();
          for (const detalle of detalles || []) {
            const previo = total_por_id.get(detalle.id_presupuesto) ?? 0;
            total_por_id.set(
              detalle.id_presupuesto,
              Math.round((previo + Number(detalle.total_item ?? 0)) * 100) / 100,
            );
          }
          return (filas || []).map((fila) => ({
            id: fila.id,
            nro: fila.nro_presupuesto != null ? String(fila.nro_presupuesto) : null,
            total: total_por_id.get(fila.id) ?? null,
          }));
        })
      : [];

    const sesion_ids = [...new Set(reqs.map((row) => row.id_sesion).filter((id): id is number => id != null && id > 0))];
    const sesiones = sesion_ids.length
      ? await por_lotes(sesion_ids, async (lote) => {
          const { data: filas, error: sesion_error } = await admin
            .from("osi_sesion")
            .select("id,nro_sesion,fecha")
            .in("id", lote);
          if (sesion_error) throw new Error(sesion_error.message);
          return filas || [];
        })
      : [];
    const sesion_por_id = new Map(sesiones.map((fila) => [fila.id, fila]));

    const agrupado = agrupar_trazabilidad({
      reqs: reqs.map((row) => {
        const sesion = row.id_sesion != null ? sesion_por_id.get(row.id_sesion) : undefined;
        return {
          id: row.id,
          solicitante: row.solicitante,
          estatus_admin: row.estatus_admin,
          id_osi: row.id_osi as number,
          justificacion: row.aumento_costos_justificacion,
          analisis: row.aumento_costos_analisis,
          nro_sesion: sesion?.nro_sesion ?? null,
          fecha_sesion: sesion?.fecha ?? null,
          monto_pedido: sum_req_direct_cost({
            osi_fixed_items: Array.isArray(row.osi_fixed_items) ? row.osi_fixed_items : [],
            additional_items: Array.isArray(row.additional_items) ? row.additional_items : [],
          }),
        };
      }),
      osis,
      eccs: encabezados,
      presupuestos,
    });

    return {
      conteo: agrupado.conteo,
      error: null,
      tarjetas: agrupado.tarjetas.map((tarjeta) => ({
        ...tarjeta,
        href_ecc: tarjeta.id_ecc
          ? url_negocios(`/ingenieria/ecc/preview/${tarjeta.id_ecc}`)
          : null,
        href_presupuesto: tarjeta.id_presupuesto
          ? url_negocios(`/ingenieria/presupuestos/preview/${tarjeta.id_presupuesto}`)
          : null,
        osis: tarjeta.osis.map((osi) => ({
          ...osi,
          href_osi: url_negocios(`/ingenieria/osi/preview/${osi.id_osi}`),
        })),
      })),
    };
  } catch (error) {
    return {
      ...vacio,
      error: error instanceof Error ? error.message : "No se pudo armar la trazabilidad.",
    };
  }
}
