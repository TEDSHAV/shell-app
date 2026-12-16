import { getUserPermissionsByApp, getUserRolesByApp, getUserRole, getUsuarioDepartamento } from "@/actions/apps";
import { canAccessConsultaOSI } from "@/actions/osi";
import { hayOtrosPagosPendientesMes } from "@/actions/otros-pagos-badge";
import { canAccessRequisicionesGestion } from "@/actions/requisiciones";
import { SidebarNavClient } from "./SidebarNavClient";
import { apps } from "@/config/apps";

export async function AppSidebar() {
  const [dbPerms, userRolesByApp, globalRole, canAccessOSI, canAccessGestion, userDept] = await Promise.all([
    getUserPermissionsByApp(),
    getUserRolesByApp(),
    getUserRole(),
    canAccessConsultaOSI(),
    canAccessRequisicionesGestion(),
    getUsuarioDepartamento(),
  ]);

  const userPermsByApp: Record<string, string[]> = {};
  for (const app of apps) {
    const dbSlug = app.dbSlug ?? app.id;
    if (dbPerms[dbSlug]) {
      userPermsByApp[app.id] = dbPerms[dbSlug];
    }
    // Administración: Requisiciones (sgestion) + emisión fiscal (sadministracion) + presupuesto y nómina (spresupuesto).
    if (app.id === "administracion") {
      const merged = new Set<string>([
        ...(dbPerms.sgestion ?? []),
        ...(dbPerms.sadministracion ?? []),
        ...(dbPerms.spresupuesto ?? []),
        ...(userPermsByApp[app.id] ?? []),
      ]);
      userPermsByApp[app.id] = [...merged];
    }
  }

  const puedeNominaVer = (dbPerms.spresupuesto ?? []).includes("nomina:ver");
  const otrosPagosPendientes = puedeNominaVer ? await hayOtrosPagosPendientesMes() : false;

  return (
    <SidebarNavClient 
      userPermsByApp={userPermsByApp} 
      userRolesByApp={userRolesByApp} 
      globalRole={globalRole} 
      userDept={userDept}
      canAccessConsultaOSI={canAccessOSI} 
      canAccessRequisicionesGestion={canAccessGestion} 
      otrosPagosPendientes={otrosPagosPendientes}
    />
  );
}
