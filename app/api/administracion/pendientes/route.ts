import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserPermissionsByApp } from "@/actions/apps";
import { getRequisicionAccess } from "@/actions/requisiciones-access-context";
import { cargar_facturacion, cargar_requisiciones, type ItemPendiente } from "@/features/administracion/lib/dashboard-data";
import { modulo_facturacion, modulo_requisiciones, permisos_facturacion, type ModuloDashboard } from "@/features/administracion/lib/dashboard-modulos";

export const dynamic = "force-dynamic";

const VACIO_REQ = {
  por_procesar: null,
  por_sellar_lider: null,
  por_sellar_coordinador: null,
  aumento_por_aprobar: null,
  mias_en_tramite: null,
};

function resumen(modulo: ModuloDashboard): { total: number; items: ItemPendiente[] } {
  const total = modulo.bandejas.reduce((n, b) => n + b.contenido.total, 0);
  return { total, items: filas(modulo) };
}

function filas(modulo: ModuloDashboard): ItemPendiente[] {
  const items: ItemPendiente[] = [];
  for (const bandeja of modulo.bandejas) {
    const contenido = bandeja.contenido;
    if (contenido.total === 0) continue;
    items.push(...contenido.items.map((item) => ({ ...item, grupo: bandeja.titulo })));
    const resto = contenido.total - contenido.items.length;
    if (resto > 0) {
      items.push({
        id: `${bandeja.id}-resto`,
        titulo: `${resto} más en ${bandeja.titulo.toLowerCase()}`,
        detalle: "",
        href: bandeja.href_todos,
        dias: null,
      });
    }
  }
  return items;
}

/** Lo que ya calcula el dashboard de Compras y Facturación, para el inicio de la app. */
export async function GET() {
  const supabase = await createClient();
  const [{ data: auth }, access, perms] = await Promise.all([
    supabase.auth.getUser(),
    getRequisicionAccess(),
    getUserPermissionsByApp(),
  ]);
  if (!auth.user) return NextResponse.json({ error: "sin_sesion" }, { status: 401 });

  const slugs = [...new Set([...(perms.sgestion ?? []), ...(perms.sadministracion ?? [])])];
  const facturacion = permisos_facturacion(slugs);
  const puede_catalogo = slugs.some((s) => s === "administracion:catalogo:base" || s === "finance:catalogo:access");
  const [datos_req, datos_fac] = await Promise.all([
    cargar_requisiciones(access, auth.user.id),
    facturacion.admin ? cargar_facturacion() : Promise.resolve({ por_emitir: null, por_cobrar: null, por_cerrar: null }),
  ]);
  const compras = modulo_requisiciones(access, datos_req ?? VACIO_REQ, puede_catalogo);
  const facturas = modulo_facturacion(facturacion, datos_fac);

  return NextResponse.json({
    compras: compras ? resumen({ ...compras, bandejas: compras.bandejas.filter((b) => b.id === "req-procesar") }) : null,
    facturacion: facturas ? resumen(facturas) : null,
  });
}
