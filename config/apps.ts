import {
  Briefcase,
  GraduationCap,
  LayoutDashboard,
  Users,
  BarChart2,
  Clock,
  BookOpen,
  ClipboardList,
  ClipboardCheck,
  Award,
  UserCheck,
  FilePlus2,
  ListOrdered,
  PenLine,
  Building2,
  Search,
  Package,
  GitBranch,
  Target,
  Phone,
  Handshake,
  FileCheck,
  UserCircle,
  Calculator,
  Receipt,
  Cloud,
  Calendar,
  Ticket,
  Wrench,
  Gauge,
  ArrowLeftRight,
  FileText,
  Boxes,
  Megaphone,
  Mail,
  Landmark,
  KeyRound,
  SquareCheckBig,
  MessageSquare,
  LayoutList,
  Shield,
  Code2,
  Bell,
  UserPlus,
  FileStack,
  LayoutGrid,
  Settings,
  Star,
  QrCode,
  Tags,
  Wallet,
  AlertOctagon,
  GitFork,
  Link2,
  Upload,
} from "lucide-react";
import { build_app_config } from "@/lib/app-theme";
import { AppConfig, AppGroupConfig, NavGroup, NavLink } from "@/types";

function inventarioHrefForApp(fromApp: string): string {
  const q = `?from=${fromApp}`;
  if (fromApp === "administracion") {
    return `/requisiciones/depositos${q}`;
  }
  return `/requisiciones/depositos/para/${fromApp}${q}`;
}

function inventarioServiciosHrefForApp(fromApp: string): string | null {
  const q = `?from=${fromApp}`;
  if (fromApp === "capacitacion") {
    return `/requisiciones/depositos/ejecutante/capacitacion${q}`;
  }
  if (fromApp === "servicios-tecnicos") {
    return `/requisiciones/depositos/ejecutante/tecnico${q}`;
  }
  return null;
}

/** Administración (presupuesto mensual, nómina y APU). Mientras no haya dirección pública, se usa esta. */
const ADMINISTRACION_URL =
  process.env.NEXT_PUBLIC_ADMINISTRACION_URL ||
  "https://administracion.shadevenezuela.com.ve";

function buildRequisicionesNavGroup(fromApp: string): NavGroup {
  const q = `?from=${fromApp}`;
  // Sin «Gestión»: esa cola es solo de Administración (tramitadores).
  // Coordinadores/líderes sellan desde Mis Requisiciones.
  const links: NavLink[] = [
    {
      label: "Nueva Requisición",
      path: "/create",
      href: `/requisiciones/create${q}`,
      icon: FilePlus2,
    },
    {
      label: "Mis Requisiciones",
      path: "/",
      href: `/requisiciones${q}`,
      icon: ListOrdered,
    },
    {
      label: "Inventario de insumos",
      path: "/depositos",
      href: inventarioHrefForApp(fromApp),
      icon: Package,
    },
  ];
  const servicios_href = inventarioServiciosHrefForApp(fromApp);
  if (servicios_href) {
    links.push({
      label: "Inventario de servicios",
      path: "/depositos/servicios",
      href: servicios_href,
      icon: Boxes,
    });
  }
  return {
    groupLabel: "Requisiciones",
    links,
  };
}

const administracionDashboardLink: NavLink = {
  label: "Dashboard",
  path: "/",
  icon: LayoutDashboard,
};

const cursosAbiertosNavGroup: NavGroup = {
  groupLabel: "Cursos abiertos",
  icon: GraduationCap,
  collapsible: "always",
  links: [
    {
      label: "Cursos abiertos",
      path: "/cursos-abiertos",
      icon: GraduationCap,
      requiredPermissions: ["cursos-abiertos:access"],
    },
    {
      label: "Plantillas de costos",
      path: "/cursos-abiertos/plantillas",
      icon: FileStack,
      requiredPermissions: ["cursos-abiertos:access"],
    },
  ],
};

const administracionNavGroup: NavGroup = {
  groupLabel: "Compras",
  icon: ClipboardList,
  collapsible: "always",
  links: [
    {
      label: "Nueva Requisición",
      path: "/requisiciones/create",
      href: "/requisiciones/create?from=administracion",
      icon: FilePlus2,
    },
    {
      label: "Mis Requisiciones",
      path: "/requisiciones",
      href: "/requisiciones",
      icon: ListOrdered,
    },
    {
      label: "Gestión de Requisiciones",
      path: "/requisiciones/gestion",
      href: "/requisiciones/gestion",
      icon: ClipboardList,
      requiresRequisicionesGestion: true,
    },
    {
      label: "Inventario de insumos",
      path: "/requisiciones/depositos",
      href: "/requisiciones/depositos",
      icon: Package,
    },
    {
      label: "Catálogo",
      path: "/requisiciones/catalogo-base",
      href: "/requisiciones/catalogo-base",
      icon: BookOpen,
      requiredPermissions: [
        "administracion:catalogo:base",
        "finance:catalogo:access",
      ],
    },
  ],
};

const administracionFacturacionNavGroup: NavGroup = {
  groupLabel: "Facturación",
  icon: Landmark,
  collapsible: "always",
  links: [
    {
      label: "Facturación",
      // Ruta bajo Administración (/requisiciones/facturacion); embebe UI de Negocios.
      path: "/facturacion",
      href: "/requisiciones/facturacion",
      icon: Landmark,
      requiredPermissions: [
        "admin:facturacion:access",
        "finance:facturacion:access",
      ],
    },
  ],
};

const administracionNominaNavGroup: NavGroup = {
  groupLabel: "Nómina",
  icon: Receipt,
  collapsible: "always",
  links: [
    { label: "Quincenas", path: "/apu", href: "/presupuesto-mensual/apu", icon: Receipt, requiredPermissions: ["nomina:ver"] },
    { label: "Otros pagos", path: "/apu/otros-pagos", href: "/presupuesto-mensual/apu/otros-pagos", icon: Landmark, requiredPermissions: ["nomina:ver"] },
    { label: "Empleados", path: "/apu/empleados/datos", href: "/presupuesto-mensual/apu/empleados/datos", icon: Users, requiredPermissions: ["nomina:ver"] },
    { label: "Configuración", path: "/apu/configuracion", href: "/presupuesto-mensual/apu/configuracion", icon: Settings, requiredPermissions: ["nomina:configurar"] },
    { label: "Recibos", path: "/apu/recibos", href: "/presupuesto-mensual/apu/recibos", icon: FileText, requiredPermissions: ["nomina:ver"] },
  ],
};

const administracionApuNavGroup: NavGroup = {
  groupLabel: "APU",
  icon: Calculator,
  collapsible: "always",
  links: [
    { label: "Consolidado", path: "/apu/consolidado", href: "/presupuesto-mensual/apu/consolidado", icon: Calculator, requiredPermissions: ["apu:ver"] },
    { label: "Evolución", path: "/apu/evolucion", href: "/presupuesto-mensual/apu/evolucion", icon: BarChart2, requiredPermissions: ["apu:ver"] },
    { label: "Configuración", path: "/apu/configuracion-apu", href: "/presupuesto-mensual/apu/configuracion-apu", icon: Settings, requiredPermissions: ["apu:ver"] },
  ],
};

const administracionPresupuestoNavGroup: NavGroup = {
  groupLabel: "Presupuesto",
  icon: Wallet,
  collapsible: "always",
  links: [
    { label: "Mes", path: "/presupuesto/mes", href: "/presupuesto-mensual/presupuesto/mes", icon: Calendar, requiredPermissions: ["presupuesto:ver"] },
    { label: "Cierre", path: "/cierre", href: "/presupuesto-mensual/cierre", icon: Calendar, requiredPermissions: ["presupuesto:ver"] },
    { label: "Año", path: "/presupuesto/anio", href: "/presupuesto-mensual/presupuesto/anio", icon: Wallet, requiredPermissions: ["presupuesto:ver"] },
    { label: "Análisis y propuesta", path: "/presupuesto/analisis", href: "/presupuesto-mensual/presupuesto/analisis", icon: BarChart2, requiredPermissions: ["presupuesto:ver"] },
    { label: "Configuración", path: "/presupuesto/configuracion", href: "/presupuesto-mensual/presupuesto/configuracion", icon: Settings, requiredPermissions: ["presupuesto:ver"] },
  ],
};

/** Las mismas secciones de Administración, también al entrar a una página de nómina, APU o presupuesto. */
const presupuestoMensualSidebarNavLinks: (NavLink | NavGroup)[] = [
  { label: "Inicio", path: "/", href: "/administracion", icon: LayoutDashboard },
  administracionNavGroup,
  administracionFacturacionNavGroup,
  administracionNominaNavGroup,
  administracionApuNavGroup,
  administracionPresupuestoNavGroup,
];

export const appGroups: AppGroupConfig[] = [
  {
    id: "procesos-estrategicos",
    label: "PROCESOS ESTRATÉGICOS",
    description: "Definen el rumbo, la política y el control de la organización.",
    icon: Target,
    brandColor: "#1e3a5f",
    dashboardOrder: 1,
  },
  {
    id: "procesos-medulares",
    label: "PROCESOS MEDULARES",
    description: "Generan valor directo para el cliente a través del servicio.",
    icon: Briefcase,
    brandColor: "#c8102e",
    dashboardOrder: 2,
  },
  {
    id: "procesos-de-apoyo",
    label: "PROCESOS DE APOYO",
    description: "Proveen los recursos y soporte que sostienen la operación.",
    icon: Users,
    brandColor: "#1e3a5f",
    dashboardOrder: 3,
  },
  {
    id: "utilidades",
    label: "Utilidades",
    icon: Boxes,
    brandColor: "#64748B",
    dashboardOrder: 8,
  },
];

/** Apps del header del Shell (inicio), en este orden. */
export const HOME_NAV_APP_IDS = ["reportes", "tickets", "osis"] as const;
/** Apps del sidebar en el home de Shell. El manual general solo vive aquí. */
export const HOME_SIDEBAR_APP_IDS = ["manual", ...HOME_NAV_APP_IDS] as const;
export const HOME_NAV_GROUP_IDS = ["utilidades"] as const;

/** Orden del desplegable Utilidades (header y sidebar de inicio). */
export const UTILIDADES_HEADER_APP_IDS = [
  "tareas",
  "comentarios",
  "drive",
  "inventario",
  "directorio",
  "cedula",
  "visitantes",
  "satisfaccion-clientes",
  "administracion",
] as const;

/**
 * Apps del grupo Utilidades que no salen en su desplegable. «Presupuesto mensual» es la misma app que se abre desde
 * Administración. «Nómina» (Mis recibos) está oculta por ahora. Sus rutas siguen existiendo.
 */
export const UTILIDADES_OCULTAS_APP_IDS = ["presupuesto-mensual", "nomina"] as const;

export function get_header_group_id(app: AppConfig): string | undefined {
  return app.headerGroupId ?? app.groupId;
}

export function sort_header_group_apps(
  groupId: string,
  groupApps: AppConfig[],
): AppConfig[] {
  if (groupId !== "utilidades") return groupApps;
  const order = UTILIDADES_HEADER_APP_IDS as readonly string[];
  const ocultas = UTILIDADES_OCULTAS_APP_IDS as readonly string[];
  return groupApps.filter((app) => !ocultas.includes(app.id)).sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
}

export const apps: AppConfig[] = [
  build_app_config({
    id: "manual",
    name: "Manual",
    description: "Guía del sistema, roles y manuals por aplicación",
    basePath: "/manual",
    icon: BookOpen,
    brandColor: "#0C3F69",
    embedMode: "native",
    hiddenFromDashboard: true,
    navLinks: [
      {
        label: "Guía general",
        path: "/",
        icon: BookOpen,
      },
    ],
  }),
  build_app_config({
    id: "negocios",
    dbSlug: "sgestion",
    name: "Negocios",
    description: "Gestión comercial y operativa",
    basePath: "/negocios",
    dashboardOrder: 1,
    upstreamUrl:
      process.env.NEXT_PUBLIC_NEGOCIOS_URL ||
      "https://gestion.shadevenezuela.com.ve",
    icon: Briefcase,
    brandColor: "#159714",
    embedMode: "shell",
    groupId: "procesos-medulares",
    navLinks: [
      {
        groupLabel: "Directorio",
        icon: Building2,
        collapsible: "always",
        links: [
          {
            label: "Empresas",
            path: "/directorio/empresas",
            icon: Building2,
            requiredPermissions: ["directorio:manage"],
          },
          {
            label: "Servicios",
            path: "/directorio/servicios",
            icon: Package,
            requiredPermissions: ["directorio:access"],
          },
          {
            label: "Nuevos Servicios",
            path: "/nuevo-servicio",
            href: "/nuevo-servicio",
            icon: ClipboardList,
            requiredPermissions: ["directorio:access"],
          },
          {
            label: "Usuarios",
            path: "/directorio/usuarios",
            icon: Users,
            requiredPermissions: ["directorio:manage"],
          },
          {
            label: "Facilitadores",
            path: "/directorio/facilitadores",
            icon: UserCheck,
            requiredPermissions: ["directorio:manage"],
          },
          {
            label: "Manual",
            path: "/manual",
            icon: BookOpen,
          },
        ],
      },
      {
        groupLabel: "Actividad",
        icon: SquareCheckBig,
        collapsible: "always",
        links: [
          {
            label: "Tareas",
            path: "/tareas",
            href: "/tareas",
            icon: SquareCheckBig,
          },
          {
            label: "Comentarios",
            path: "/comentarios",
            href: "/comentarios",
            icon: MessageSquare,
          },
          {
            label: "Credenciales de clientes",
            path: "/credenciales-clientes",
            href: "/credenciales-clientes",
            icon: KeyRound,
            requiredPermissions: ["clientes:cuentas:manage"],
          },
          {
            label: "Historial de Asignación de Facilitadores",
            path: "/registro-correos",
            href: "/capacitacion/dashboard/capacitacion/registro-correos",
            icon: Mail,
          },
        ],
      },
      {
        groupLabel: "Pipeline",
        icon: GitBranch,
        collapsible: "when-peer",
        peerGroupLabels: ["Pipeline", "Ingeniería de costos"],
        links: [
          {
            label: "Pipeline",
            path: "/pipeline",
            icon: GitBranch,
            requiredPermissions: ["pipeline:access"],
            excludeRoles: ["gestor_marketing"],
          },
          {
            label: "Leads",
            path: "/crm/leads",
            icon: Target,
            requiredPermissions: ["mkt:leads:write", "sales:leads:access"],
            excludeRoles: ["gestor_marketing"],
          },
          {
            label: "Contactos",
            path: "/pipeline/contactos",
            icon: Phone,
            requiredPermissions: [
              "mkt:contactos:read",
              "sales:clientes:access",
              "directorio:manage",
            ],
            excludeRoles: ["gestor_marketing"],
          },
          {
            label: "Tratos",
            path: "/pipeline/tratos",
            icon: Handshake,
            requiredPermissions: ["sales:tratos:access"],
          },
          {
            label: "Solpeds",
            path: "/pipeline/solpeds",
            icon: ClipboardList,
            requiredPermissions: ["sales:solpeds:access"],
          },
          {
            label: "Presupuestos",
            path: "/pipeline/presupuestos",
            icon: Receipt,
            requiredPermissions: ["sales:solpeds:access"],
          },
          {
            label: "Prefacturas",
            path: "/facturacion/prefactura",
            icon: FileStack,
            requiredPermissions: [
              "finance:facturacion:access",
              "finance:facturacion:create",
            ],
          },
          {
            label: "Facturación",
            path: "/facturacion",
            icon: Landmark,
            requiredPermissions: [
              "finance:facturacion:access",
              "finance:facturacion:create",
            ],
          },
          {
            label: "OSI",
            path: "/pipeline/osi",
            icon: FileCheck,
            requiredPermissions: ["sales:osi:executive"],
          },
          {
            label: "Clientes",
            path: "/pipeline/clientes",
            icon: UserCircle,
            requiredPermissions: ["sales:clientes:access"],
          },
        ],
      },
      {
        groupLabel: "Ingeniería de costos",
        icon: Calculator,
        collapsible: "when-peer",
        peerGroupLabels: ["Pipeline", "Ingeniería de costos"],
        links: [
          {
            label: "Tratos",
            path: "/ingenieria/tratos",
            icon: Handshake,
            requiredPermissions: ["finance:ecc:read"],
            excludeRoles: ["gestor_clientes"],
          },
          {
            label: "ECC",
            path: "/ingenieria/ecc",
            icon: Calculator,
            requiredPermissions: ["finance:ecc:read"],
            excludeRoles: ["gestor_clientes"],
          },
          {
            label: "Presupuestos",
            path: "/ingenieria/presupuestos",
            icon: Receipt,
            requiredPermissions: ["finance:presupuestos:access"],
            excludeRoles: ["gestor_clientes"],
          },
          {
            label: "Prefacturas",
            path: "/facturacion/prefactura",
            icon: FileStack,
            requiredPermissions: [
              "finance:facturacion:access",
              "finance:facturacion:create",
            ],
            excludeRoles: ["gestor_clientes"],
          },
          {
            label: "Facturación",
            path: "/facturacion",
            icon: Landmark,
            requiredPermissions: [
              "finance:facturacion:access",
              "finance:facturacion:create",
            ],
            excludeRoles: ["gestor_clientes"],
          },
          {
            label: "OSI",
            path: "/ingenieria/osi",
            icon: FileCheck,
            requiredPermissions: ["finance:osi:edit"],
            excludeRoles: ["gestor_clientes"],
          },
        ],
      },
      cursosAbiertosNavGroup,
      {
        groupLabel: "Configuración",
        icon: Settings,
        collapsible: "always",
        links: [
          {
            label: "Configuración OSI",
            path: "/ingenieria/configuracion-osi",
            icon: FileCheck,
            requiredRoles: ["admin", "superadmin"],
          },
          {
            label: "Configuración Presupuestos",
            path: "/ingenieria/configuracion-presupuestos",
            icon: Receipt,
            requiredPermissions: ["finance:presupuestos:config"],
          },
          {
            label: "Configuración Facturación",
            path: "/facturacion/configuracion",
            icon: Landmark,
            requiredPermissions: ["finance:facturacion:config"],
          },
          {
            label: "Catálogo de costos",
            path: "/ingenieria/catalogo-costos",
            icon: BookOpen,
            requiredPermissions: [
              "finance:catalogo:access",
              "administracion:catalogo:base",
            ],
          },
        ],
      },
      {
        groupLabel: "Reportes",
        icon: BarChart2,
        collapsible: "always",
        links: [
          {
            label: "Indicador Presupuesto",
            path: "/reportes/presupuestos",
            icon: BarChart2,
            requiredPermissions: [
              "reportes:access:presupuestos",
              "reportes:comparativa-ejecutivos:access",
            ],
          },
          {
            label: "Métricas clientes",
            path: "/reportes/metricas-clientes",
            icon: Building2,
            requiredPermissions: [
              "reportes:access:presupuestos",
              "reportes:comparativa-ejecutivos:access",
            ],
          },
          {
            label: "Indicador horas dictadas",
            path: "/reportes/horas-dictadas",
            icon: Clock,
            requiredPermissions: ["finance:catalogo:access"],
          },
          {
            label: "Cierre anual",
            path: "/reportes/cierres",
            icon: LayoutDashboard,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "Cierres presupuestos",
            path: "/reportes/cierres-presupuesto",
            icon: Calendar,
            requiredPermissions: ["reportes:cierres-presupuesto:manage"],
          },
          {
            label: "Manual",
            path: "/reportes/cierres/manual",
            icon: BookOpen,
            requiredPermissions: ["reportes:access:presupuestos"],
          },
          {
            label: "Mi avance Presupuesto",
            path: "/reportes/presupuestos/mi-avance",
            icon: Target,
            requiredRoles: ["gestor_clientes", "coordinador"],
            excludeRoles: ["admin", "superadmin"],
          },
          {
            label: "Mi avance Presupuesto",
            path: "/reportes/presupuestos/mi-avance",
            icon: Target,
            requiredPermissions: ["reportes:mi-avance:admin-access"],
            requiredRoles: ["admin", "superadmin"],
          },
          {
            label: "Mi avance Leads",
            path: "/reportes/crm-ejecutivos/mi-avance",
            icon: Target,
            requiredRoles: ["gestor_clientes", "coordinador"],
            excludeRoles: ["admin", "superadmin"],
          },
          {
            label: "Mi avance Leads",
            path: "/reportes/crm-ejecutivos/mi-avance",
            icon: Target,
            requiredPermissions: ["reportes:mi-avance:admin-access"],
            requiredRoles: ["admin", "superadmin"],
          },
        ],
      },
    ],
  }),
  build_app_config({
    id: "reportes",
    dbSlug: "reportes",
    name: "Reportes",
    description: "Indicadores y análisis de negocio",
    basePath: "/reportes",
    upstreamUrl:
      process.env.NEXT_PUBLIC_NEGOCIOS_URL ||
      "https://gestion.shadevenezuela.com.ve",
    icon: BarChart2,
    brandColor: "#B61031",
    embedMode: "shell",
    hiddenFromDashboard: true,
    dashboardOrder: 6,
    navLinks: [
      {
        groupLabel: "FINANZAS",
        department: "negocios",
        links: [
          {
            label: "Presupuestos",
            path: "/presupuestos",
            icon: BarChart2,
            requiredPermissions: [
              "reportes:access:presupuestos",
              "reportes:comparativa-ejecutivos:access",
            ],
          },
          {
            label: "Métricas clientes",
            path: "/metricas-clientes",
            icon: Building2,
            requiredPermissions: [
              "reportes:access:presupuestos",
              "reportes:comparativa-ejecutivos:access",
            ],
          },
          {
            label: "Mi avance Presupuesto",
            path: "/presupuestos/mi-avance",
            icon: Target,
            requiredRoles: ["gestor_clientes", "coordinador"],
            excludeRoles: ["admin", "superadmin"],
          },
          {
            label: "Mi avance Presupuesto",
            path: "/presupuestos/mi-avance",
            icon: Target,
            requiredPermissions: ["reportes:mi-avance:admin-access"],
            requiredRoles: ["admin", "superadmin"],
          },
        ],
      },
      {
        groupLabel: "CAPACITACIÓN",
        department: "negocios",
        links: [
          {
            label: "Indicador horas dictadas",
            path: "/horas-dictadas",
            icon: Clock,
            requiredPermissions: ["finance:catalogo:access"],
          },
        ],
      },
      {
        groupLabel: "CRM",
        department: "negocios",
        links: [
          {
            label: "Leads",
            path: "/crm-ejecutivos",
            icon: Users,
            requiredPermissions: ["reportes:access:leads"],
          },
          {
            label: "Mi avance Leads",
            path: "/crm-ejecutivos/mi-avance",
            icon: Target,
            requiredRoles: ["gestor_clientes", "coordinador"],
            excludeRoles: ["admin", "superadmin"],
          },
          {
            label: "Mi avance Leads",
            path: "/crm-ejecutivos/mi-avance",
            icon: Target,
            requiredPermissions: ["reportes:mi-avance:admin-access"],
            requiredRoles: ["admin", "superadmin"],
          },
        ],
      },
      {
        groupLabel: "Configuración",
        department: "negocios",
        links: [
          {
            label: "Cierres presupuestos",
            path: "/cierres-presupuesto",
            icon: Calendar,
            requiredPermissions: ["reportes:cierres-presupuesto:manage"],
          },
          {
            label: "Manual",
            path: "/cierres/manual",
            icon: BookOpen,
            requiredPermissions: ["reportes:access:presupuestos"],
          },
        ],
      },
      {
        groupLabel: "ADMINISTRACIÓN",
        department: "negocios",
        links: [
          {
            label: "Trazabilidad del dinero",
            path: "/trazabilidad",
            href: "/requisiciones/trazabilidad",
            icon: ArrowLeftRight,
            requiresTrazabilidad: true,
          },
        ],
      },
      {
        groupLabel: "Indicador",
        department: "marketing",
        links: [
          {
            label: "Leads",
            path: "/marketing",
            icon: Target,
            requiredPermissions: ["reportes:access:leads"],
          },
        ],
      },
      {
        groupLabel: "ADMINISTRACIÓN",
        department: "administracion",
        links: [
          {
            label: "Trazabilidad del dinero",
            path: "/trazabilidad",
            href: "/requisiciones/trazabilidad",
            icon: ArrowLeftRight,
            requiresTrazabilidad: true,
          },
        ],
      },
      {
        groupLabel: "CIERRE ANUAL 2026",
        department: "cierres",
        links: [
          {
            label: "Resumen de avance",
            path: "/cierres",
            icon: LayoutDashboard,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "Diseño de Servicio",
            path: "/cierres/diseno",
            icon: PenLine,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "Ingeniería (ECC)",
            path: "/cierres/ingenieria",
            icon: Calculator,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "Presupuestos",
            path: "/cierres/presupuestos",
            icon: FileText,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "OSIs y Sesiones",
            path: "/cierres/osis",
            icon: ClipboardCheck,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "Requisiciones",
            path: "/cierres/requisiciones",
            icon: Package,
            requiredPermissions: ["reportes:cierres:manage"],
          },
          {
            label: "Facturación y Cobranza",
            path: "/cierres/cobranza",
            icon: Receipt,
            requiredPermissions: ["reportes:cierres:manage"],
          },
        ],
      },
      {
        groupLabel: "COCA-COLA FEMSA 2026",
        department: "clientes",
        links: [
          {
            label: "Resumen del Cierre",
            path: "/cierre-kof-2026",
            icon: LayoutDashboard,
          },
          {
            label: "Actualizar Datos (Excel)",
            path: "/cierre-kof-2026/actualizar",
            icon: Upload,
          },
          {
            label: "Pendientes y Notas",
            path: "/cierre-kof-2026/revision",
            icon: ClipboardCheck,
          },
        ],
      },
      {
        groupLabel: "ENTREGA AL CLIENTE",
        department: "clientes",
        links: [
          {
            label: "Ver Informe",
            path: "/cierre-kof-2026/informe",
            icon: BarChart2,
          },
          {
            label: "Enlaces para el Cliente",
            path: "/cierre-kof-2026/enlaces",
            icon: Link2,
          },
        ],
      },
      buildRequisicionesNavGroup("negocios"),
    ],
  }),
  build_app_config({
    id: "marketing",
    dbSlug: "sgestion",
    name: "Marketing",
    description: "Gestión de leads y contactos comerciales",
    basePath: "/marketing",
    upstreamUrl:
      process.env.NEXT_PUBLIC_NEGOCIOS_URL ||
      "https://gestion.shadevenezuela.com.ve",
    icon: Megaphone,
    brandColor: "#EC4899",
    embedMode: "shell",
    requiredRoles: ["gestor_marketing"],
    groupId: "procesos-de-apoyo",
    dashboardOrder: 2,
    navLinks: [
      {
        groupLabel: "Marketing",
        links: [
          {
            label: "Inicio",
            path: "/",
            icon: LayoutDashboard,
          },
          {
            label: "Pipeline",
            path: "/pipeline",
            icon: GitBranch,
            requiredPermissions: ["pipeline:access"],
          },
          {
            label: "Leads",
            path: "/crm/leads",
            icon: Target,
            requiredPermissions: ["mkt:leads:write", "sales:leads:access"],
          },
          {
            label: "Contactos",
            path: "/pipeline/contactos",
            icon: Phone,
            requiredPermissions: ["mkt:contactos:read"],
          },
        ],
      },
      cursosAbiertosNavGroup,
      {
        groupLabel: "Reporte",
        links: [
          {
            label: "Leads",
            path: "/reportes/marketing",
            icon: BarChart2,
            requiredPermissions: ["reportes:access:leads"],
          },
          {
            label: "Email marketing",
            path: "/reportes/marketing/email-marketing",
            icon: Mail,
            requiredPermissions: ["reportes:access:leads"],
          },
        ],
      },
      {
        groupLabel: "Directorio",
        links: [
          {
            label: "Servicios",
            path: "/directorio/servicios",
            icon: Package,
            requiredRoles: ["gestor_marketing"],
          },
        ],
      },
      {
        groupLabel: "Herramientas",
        icon: UserCheck,
        links: [
          {
            label: "Verificar Cédula",
            path: "/verificar-cedula",
            href: "/verificar-cedula",
            icon: UserCheck,
          },
        ],
      },
      {
        groupLabel: "Actividad",
        icon: SquareCheckBig,
        collapsible: "always",
        links: [
          {
            label: "Tareas",
            path: "/tareas",
            href: "/tareas",
            icon: SquareCheckBig,
          },
        ],
      },
      buildRequisicionesNavGroup("marketing"),
    ],
  }),
  build_app_config({
    id: "administracion",
    dbSlug: "sgestion",
    name: "Administración",
    description: "Procesos administrativos, requisiciones y facturación",
    basePath: "/administracion",
    icon: Landmark,
    brandColor: "#0C3F69",
    embedMode: "native",
    groupId: "procesos-de-apoyo",
    headerGroupId: "utilidades",
    headerLabel: "Mis Requisiciones",
    headerHref: "/requisiciones",
    dashboardOrder: 1,
    navLinks: [
      administracionDashboardLink,
      administracionNavGroup,
      administracionFacturacionNavGroup,
      administracionNominaNavGroup,
      administracionApuNavGroup,
      administracionPresupuestoNavGroup,
    ],
  }),
  // App de Administración (apps/administracion): presupuesto mensual, nómina y APU.
  build_app_config({
    id: "presupuesto-mensual",
    dbSlug: "spresupuesto",
    name: "Presupuesto mensual",
    description: "Presupuesto de la empresa, nómina y APU de cada trabajador",
    basePath: "/presupuesto-mensual",
    upstreamUrl: ADMINISTRACION_URL,
    icon: Wallet,
    brandColor: "#047857",
    embedMode: "shell",
    // Sin tarjeta en el inicio: opción de Utilidades (incluye Nómina), con su propio inicio; también enlazada desde Administración.
    hiddenFromDashboard: true,
    groupId: "utilidades",
    headerLabel: "Presupuesto mensual",
    navLinks: presupuestoMensualSidebarNavLinks,
  }),
  // Cualquier trabajador: sus recibos de pago (la misma app, abierta en Mis recibos).
  build_app_config({
    id: "nomina",
    dbSlug: "spresupuesto",
    name: "Nómina",
    description: "Tus recibos de pago y el «Recibí conforme»",
    basePath: "/nomina",
    upstreamUrl: ADMINISTRACION_URL,
    defaultSubPath: "apu/mis-recibos",
    icon: Receipt,
    brandColor: "#D97706",
    embedMode: "shell",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    headerLabel: "Nómina",
    navLinks: presupuestoMensualSidebarNavLinks,
  }),
  build_app_config({
    id: "capacitacion",
    dbSlug: "scapacitacion",
    name: "Capacitación",
    description: "Plataforma de formación y aprendizaje",
    basePath: "/capacitacion",
    dashboardOrder: 2,
    defaultSubPath: "dashboard/capacitacion",
    upstreamUrl:
      process.env.NEXT_PUBLIC_CAPACITACION_URL ||
      "https://capacitacion.shadevenezuela.com.ve",
    icon: GraduationCap,
    brandColor: "#C30DFF",
    embedMode: "shell",
    groupId: "procesos-medulares",
    navLinks: [
      {
        label: "Dashboard",
        path: "/dashboard/capacitacion",
        icon: LayoutDashboard,
        requiredPermissions: ["scapacitacion:all:access"],
      },
      {
        label: "Consulta de OSIs",
        path: "/consulta-osi",
        href: "/consulta-osi",
        icon: Search,
      },
      {
        label: "Verificar Cédula",
        path: "/verificar-cedula",
        href: "/verificar-cedula",
        icon: UserCheck,
      },
      {
        groupLabel: "Planificación y Ejecución",
        icon: Calendar,
        collapsible: "always",
        links: [
          {
            label: "Diseño de Servicios",
            path: "/nuevo-servicio",
            href: "/nuevo-servicio?dept=cap",
            icon: ClipboardList,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Seguimiento de Servicios",
            path: "/dashboard/capacitacion/seguimiento-servicios",
            icon: Calendar,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Gestión OSIs",
            path: "/dashboard/capacitacion/gestion-osi",
            icon: ClipboardList,
            requiredPermissions: ["scapacitacion:all:access"],
          },
        ],
      },
      {
        groupLabel: "Requisiciones",
        icon: ClipboardList,
        collapsible: "always",
        links: [
          // Shell nativo + ?from= (no iframe Cap): evita quedarse en Inventario
          // con URL de create por pushState.
          {
            label: "Mis Requisiciones",
            path: "/",
            href: "/requisiciones?from=capacitacion",
            icon: ClipboardList,
          },
          {
            label: "Nueva Requisición",
            path: "/create",
            href: "/requisiciones/create?from=capacitacion",
            icon: FilePlus2,
          },
          {
            label: "Inventario de insumos",
            path: "/depositos",
            href: inventarioHrefForApp("capacitacion"),
            icon: Package,
          },
          {
            label: "Inventario de servicios",
            path: "/depositos/servicios",
            href: inventarioServiciosHrefForApp("capacitacion")!,
            icon: Boxes,
          },
        ],
      },
      {
        groupLabel: "Reportes",
        icon: BarChart2,
        collapsible: "always",
        links: [
          {
            label: "KPI",
            path: "/dashboard/capacitacion/reportes",
            icon: BarChart2,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Indicadores",
            path: "/dashboard/capacitacion/indicadores",
            icon: Gauge,
            requiredPermissions: ["scapacitacion:all:access"],
          },
        ],
      },
      {
        groupLabel: "Certificados",
        icon: Award,
        collapsible: "always",
        links: [
          {
            label: "Generación",
            path: "/dashboard/capacitacion/generacion-certificado",
            icon: Award,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Gestión",
            path: "/dashboard/capacitacion/gestion-certificados",
            icon: FileStack,
            requiredPermissions: ["scapacitacion:all:access"],
          },
        ],
      },
      {
        groupLabel: "Cursos",
        icon: BookOpen,
        collapsible: "always",
        links: [
          {
            label: "Gestión",
            path: "/dashboard/capacitacion/gestion-cursos",
            icon: BookOpen,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Plantillas",
            path: "/dashboard/capacitacion/gestion-plantillas-cursos",
            icon: LayoutGrid,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Evaluaciones",
            path: "/dashboard/capacitacion/gestion-examenes",
            icon: ClipboardCheck,
            requiredPermissions: ["scapacitacion:all:access"],
          },
        ],
      },
      {
        groupLabel: "Facilitadores",
        icon: Users,
        collapsible: "always",
        links: [
          {
            label: "Gestión",
            path: "/dashboard/capacitacion/gestion-de-facilitadores",
            icon: Users,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Firmas",
            path: "/dashboard/capacitacion/gestion-de-firmas",
            icon: PenLine,
            requiredPermissions: ["scapacitacion:all:access"],
          },
          {
            label: "Asignaciones y Credenciales",
            path: "/dashboard/capacitacion/gestion-asignaciones",
            icon: KeyRound,
            requiredPermissions: ["scapacitacion:all:access"],
          },
        ],
      },
    ],
  }),
  build_app_config({
    id: "tareas",
    dbSlug: "sgestion",
    name: "Tareas",
    description: "Gestión de tareas personales y de equipo",
    basePath: "/tareas",
    upstreamUrl:
      process.env.NEXT_PUBLIC_NEGOCIOS_URL ||
      "https://gestion.shadevenezuela.com.ve",
    icon: SquareCheckBig,
    brandColor: "#088BE3",
    embedMode: "shell",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    dashboardOrder: 7,
    navLinks: [],
  }),
  build_app_config({
    id: "comentarios",
    dbSlug: "sgestion",
    name: "Comentarios",
    description: "Notas personales y comentarios de equipo",
    basePath: "/comentarios",
    upstreamUrl:
      process.env.NEXT_PUBLIC_NEGOCIOS_URL ||
      "https://negocios.shadevenezuela.com.ve",
    icon: MessageSquare,
    brandColor: "#14B8A6",
    embedMode: "shell",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    dashboardOrder: 8,
    navLinks: [],
  }),
  build_app_config({
    id: "drive",
    dbSlug: "sdrive",
    name: "Drive",
    description: "Almacenamiento y gestión de archivos",
    basePath: "/drive",
    upstreamUrl:
      process.env.NEXT_PUBLIC_DRIVE_URL ||
      "https://drive.shadevenezuela.com.ve",
    icon: Cloud,
    brandColor: "#19DEFF",
    embedMode: "shell",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    navLinks: [],
  }),
  build_app_config({
    id: "inventario",
    dbSlug: "sinventario",
    name: "Inventario de equipos",
    description: "Equipos y activos de la empresa (los insumos y su stock están en Requisiciones → Inventario de insumos)",
    basePath: "/inventario",
    upstreamUrl:
      process.env.NEXT_PUBLIC_INVENTARIO_URL ||
      "https://inventario.shadevenezuela.com.ve",
    icon: Package,
    brandColor: "#B61031",
    embedMode: "shell",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    navLinks: [],
  }),
  build_app_config({
    id: "servicios-tecnicos",
    dbSlug: "st",
    name: "Servicios Técnicos",
    description: "Gestión de servicios técnicos y control de equipos",
    basePath: "/servicios-tecnicos",
    defaultSubPath: "dashboard",
    upstreamUrl:
      process.env.NEXT_PUBLIC_SERVICIOS_URL ||
      "https://st.shadevenezuela.com.ve",
    icon: Wrench,
    brandColor: "#F5803E",
    embedMode: "shell",
    groupId: "procesos-medulares",
    dashboardOrder: 3,
    navLinks: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
      {
        label: "Diseño y Desarrollo de Servicios",
        path: "/nuevo-servicio",
        href: "/nuevo-servicio?dept=st",
        icon: ClipboardList,
      },
      { label: "Códigos QR LOTO", path: "/dashboard/loto-qr", icon: QrCode },
      { label: "Documentos Compartidos", path: "/dashboard/documentos", icon: FileStack },
      { label: "Control de Calibración", path: "/dashboard/control-calibracion", icon: Gauge },
      { label: "Entrada y Salida de Equipos", path: "/dashboard/entrada-salida-equipos", icon: ArrowLeftRight },
      { label: "Formulario de Novedades", path: "/dashboard/formulario-novedades", icon: FileText },
      buildRequisicionesNavGroup("servicios-tecnicos"),
    ],
  }),
  build_app_config({
    id: "tickets",
    name: "Tickets",
    description:
      "Sugerencias y soporte: cuéntanos qué mejorar o qué funciones agregar",
    basePath: "/tickets",
    icon: Ticket,
    brandColor: "#0C3F69",
    embedMode: "native",
    hiddenFromDashboard: true,
    dashboardOrder: 7,
    navLinks: [
      { label: "Nuevo ticket", path: "/", icon: Ticket },
      { label: "Mis tickets", path: "/mios", icon: ListOrdered },
    ],
  }),
  build_app_config({
    id: "osis",
    name: "OSIs",
    description: "Consulta y seguimiento de órdenes de servicio internas",
    basePath: "/consulta-osi",
    icon: FileCheck,
    brandColor: "#0EA5E9",
    embedMode: "native",
    hiddenFromDashboard: true,
    dashboardOrder: 7.5,
    navLinks: [
      {
        groupLabel: "Operación",
        links: [
          { label: "Consulta de OSIs", path: "/", icon: Search },
          { label: "Calendario de servicios", path: "/calendario", icon: Calendar },
        ],
      },
      {
        groupLabel: "Reportes",
        links: [
          { label: "Métricas por OSI", path: "/reportes", icon: BarChart2 },
          { label: "Pendientes y Control", path: "/reportes/pendientes", icon: AlertOctagon },
          {
            label: "Trazabilidad del dinero",
            path: "/trazabilidad",
            href: "/requisiciones/trazabilidad?modo=osi&from=osis",
            icon: ArrowLeftRight,
            requiresTrazabilidad: true,
          },
        ],
      },
    ],
  }),
  build_app_config({
    id: "credenciales-clientes",
    name: "Credenciales de Clientes",
    description: "Gestión de credenciales del portal de clientes",
    basePath: "/credenciales-clientes",
    icon: KeyRound,
    brandColor: "#0891B2",
    embedMode: "native",
    hiddenFromDashboard: true,
    navLinks: [],
  }),
  build_app_config({
    id: "directorio",
    name: "Directorio",
    description: "Directorio de usuarios: nombres, teléfonos y emails",
    basePath: "/directorio",
    icon: Users,
    brandColor: "#2563EB",
    embedMode: "native",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    dashboardOrder: 8,
    navLinks: [],
  }),
  build_app_config({
    id: "cedula",
    name: "Verificar Cédula",
    description: "Consulta y verificación oficial de identidad por cédula",
    basePath: "/verificar-cedula",
    icon: UserCheck,
    brandColor: "#0284C7",
    embedMode: "native",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    dashboardOrder: 9,
    navLinks: [],
  }),
  build_app_config({
    id: "visitantes",
    name: "Control de Visitantes",
    description: "Registro de visitantes por código QR, asignación de responsables y control de acceso",
    basePath: "/visitantes",
    icon: QrCode,
    brandColor: "#0D9488",
    embedMode: "native",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    dashboardOrder: 9.5,
    navLinks: [
      {
        label: "Lista de Visitantes",
        path: "/",
        icon: Users,
      },
      {
        label: "Formulario Público QR",
        path: "/registro-visitante",
        href: "/registro-visitante",
        icon: QrCode,
      },
    ],
  }),
  build_app_config({
    id: "satisfaccion-clientes",
    name: "Satisfacción de Clientes",
    description: "Encuestas de satisfacción post-servicio e indicadores de calidad",
    basePath: "/satisfaccion-clientes",
    icon: Star,
    brandColor: "#059669",
    embedMode: "native",
    hiddenFromDashboard: true,
    groupId: "utilidades",
    dashboardOrder: 10,
    navLinks: [],
  }),
  // Placeholders: módulos visibles en dashboard para completar el mapa de procesos
  build_app_config({
    id: "calidad",
    dbSlug: "scalidad",
    name: "Sistema Integrado de Gestión",
    description: "Políticas, manuales y control de procesos corporativos",
    basePath: "/calidad",
    dashboardOrder: 1,
    defaultSubPath: "dashboard/calidad",
    upstreamUrl:
      process.env.NEXT_PUBLIC_CALIDAD_URL ||
      "https://calidad.shadevenezuela.com.ve",
    icon: Landmark,
    brandColor: "#1e3a5f",
    embedMode: "shell",
    groupId: "procesos-estrategicos",
    navLinks: [
      {
        label: "Dashboard",
        path: "/dashboard/calidad",
        icon: LayoutDashboard,
        requiredPermissions: ["scalidad:all:access"],
      },
      {
        label: "Control Panel KPI",
        path: "/dashboard/calidad/kpi",
        icon: Gauge,
        requiredPermissions: ["scalidad:all:access"],
      },
      {
        label: "Hallazgos",
        path: "/dashboard/calidad/hallazgos",
        icon: AlertOctagon,
        requiredPermissions: ["scalidad:all:access"],
      },
      {
        label: "Diagrama Ishikawa",
        path: "/dashboard/calidad/ishikawa",
        icon: GitFork,
        requiredPermissions: ["scalidad:all:access"],
      },
      {
        label: "Documentos",
        path: "/dashboard/calidad/documentos",
        icon: FileText,
        requiredPermissions: ["scalidad:all:access"],
      },
      {
        label: "Gestión (Calidad)",
        path: "/dashboard/calidad/admin",
        icon: Shield,
        requiredPermissions: ["scalidad:all:access"],
      },
      {
        label: "Formularios",
        path: "/dashboard/calidad/formularios",
        icon: ClipboardList,
        requiredPermissions: ["scalidad:all:access"],
      },
      ...[buildRequisicionesNavGroup("calidad")],
    ],
  }),
  build_app_config({
    id: "direccion",
    name: "Dirección",
    description: "Objetivos estratégicos y seguimiento de dirección",
    basePath: "#",
    icon: Target,
    brandColor: "#1e3a5f",
    embedMode: "native",
    groupId: "procesos-estrategicos",
    dashboardOrder: 2,
    navLinks: [],
  }),
  build_app_config({
    id: "recursos-humanos",
    dbSlug: "srh",
    name: "Recursos Humanos",
    description: "Gestión de talento, asistencia y colaboradores",
    basePath: "/recursos-humanos",
    dashboardOrder: 3,
    defaultSubPath: "dashboard/rh",
    upstreamUrl:
      process.env.NEXT_PUBLIC_RH_URL ||
      "https://rh.shadevenezuela.com.ve",
    icon: Users,
    brandColor: "#f97316",
    embedMode: "shell",
    groupId: "procesos-de-apoyo",
    navLinks: [
      {
        label: "Inicio",
        path: "/",
        icon: LayoutDashboard,
        requiredPermissions: ["srh:all:access"],
      },
      {
        label: "Solicitudes",
        path: "/dashboard/rh/solicitudes",
        icon: UserPlus,
        requiredPermissions: ["srh:all:access"],
      },
      {
        label: "Directorio",
        path: "/dashboard/rh/directorio",
        icon: Users,
        requiredPermissions: ["srh:all:access"],
      },
      ...[buildRequisicionesNavGroup("recursos-humanos")],
    ],
  }),
  build_app_config({
    id: "gestion-ambiental",
    name: "Gestión Ambiental",
    description: "Control ambiental y sostenibilidad operativa",
    basePath: "#",
    icon: Cloud,
    brandColor: "#22c55e",
    embedMode: "native",
    groupId: "procesos-de-apoyo",
    dashboardOrder: 4,
    navLinks: [],
  }),
  build_app_config({
    id: "sst",
    dbSlug: "sst",
    name: "SST",
    description: "Seguridad y Salud en el Trabajo · PRISMA SST",
    basePath: "/sst",
    defaultSubPath: "dashboard",
    upstreamUrl:
      process.env.NEXT_PUBLIC_SST_URL ||
      "https://sst.shadevenezuela.com.ve",
    icon: Shield,
    brandColor: "#ef4444",
    embedMode: "shell",
    groupId: "procesos-de-apoyo",
    dashboardOrder: 5,
    navLinks: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
      { label: "Formato de Inspección", path: "/dashboard/inspeccion", icon: FileCheck },
      ...[buildRequisicionesNavGroup("sst")],
    ],
  }),
  build_app_config({
    id: "ted",
    dbSlug: "ted",
    name: "TED",
    description: "Tecnología, equipos y desarrollo",
    basePath: "/ted",
    icon: Code2,
    brandColor: "#7c3aed",
    embedMode: "native",
    groupId: "procesos-de-apoyo",
    dashboardOrder: 6,
    requiredRoles: ["ted", "gerencia"],
    navLinks: [
      {
        groupLabel: "Objetivos",
        icon: Target,
        collapsible: "always",
        links: [
          {
            label: "Objetivos",
            path: "/planificacion/objetivos",
            icon: Target,
            requiredPermissions: ["objetivos-ted:access-all"],
          },
          {
            label: "Bandeja",
            path: "/planificacion/tickets",
            icon: Ticket,
            requiredRoles: ["ted"],
            requiredPermissions: ["planificacion-ted:access-all"],
          },
          {
            label: "Mes",
            path: "/planificacion/mes",
            icon: GitBranch,
            requiredPermissions: ["objetivos-ted:access-all"],
          },
          {
            label: "Cierre",
            path: "/planificacion/cierre",
            icon: BarChart2,
            requiredPermissions: ["objetivos-ted:access-all"],
          },
        ],
      },
      {
        groupLabel: "Estructura",
        icon: LayoutList,
        collapsible: "always",
        links: [
          {
            label: "Apps y pendientes",
            path: "/planificacion/estructura",
            icon: LayoutList,
            requiredRoles: ["ted"],
            requiredPermissions: ["planificacion-ted:access-all"],
          },
          {
            label: "Versiones del plan",
            path: "/planificacion/versiones",
            icon: Tags,
            requiredRoles: ["ted"],
            requiredPermissions: ["planificacion-ted:access-all"],
          },
          {
            label: "Versiones de objetivos",
            path: "/planificacion/objetivos/versiones",
            icon: Tags,
            requiredRoles: ["ted"],
            requiredPermissions: ["objetivos-ted:access-all"],
          },
          {
            label: "Correos del plan",
            path: "/planificacion/objetivos/configuracion",
            icon: Settings,
            requiredRoles: ["ted"],
            requiredPermissions: ["objetivos-ted:access-all"],
          },
        ],
      },
      {
        groupLabel: "Usuarios",
        icon: UserPlus,
        collapsible: "always",
        links: [
          {
            label: "Manejo de usuarios",
            path: "/usuarios",
            icon: UserPlus,
            requiredRoles: ["ted"],
            requiredPermissions: ["gestion-usuarios-prisma:access-all"],
          },
          {
            label: "Accesos y roles",
            path: "/usuarios/accesos",
            icon: Shield,
            requiredRoles: ["ted"],
            requiredPermissions: ["gestion-usuarios-prisma:access-all"],
          },
        ],
      },
      {
        groupLabel: "Notificaciones",
        icon: Bell,
        collapsible: "always",
        links: [
          {
            label: "Catálogo de notificaciones",
            path: "/notificaciones",
            icon: Bell,
            requiredRoles: ["ted"],
          },
          {
            label: "Por usuario",
            path: "/notificaciones/usuarios",
            icon: Users,
            requiredRoles: ["ted"],
          },
          {
            label: "Control de asistencia",
            path: "/asistencia",
            icon: UserCheck,
            requiredRoles: ["ted"],
          },
        ],
      },
      buildRequisicionesNavGroup("ted"),
    ],
  }),
];

export function getAppByPath(
  pathname: string,
  fromApp?: string | null,
): AppConfig | undefined {
  if (pathname.startsWith("/requisiciones")) {
    const from = (fromApp || "").trim().toLowerCase();
    if (from && from !== "administracion") {
      const origin = apps.find((app) => app.id === from);
      if (origin) return origin;
    }
    return apps.find((app) => app.id === "administracion");
  }
  if (pathname.startsWith("/nuevo-servicio")) {
    const from = (fromApp || "").trim().toLowerCase();
    if (from === "cap" || from === "capacitacion") {
      return apps.find((app) => app.id === "capacitacion");
    }
    if (from === "st" || from === "servicios-tecnicos") {
      return apps.find((app) => app.id === "servicios-tecnicos");
    }
    if (from) {
      const origin = apps.find((app) => app.id === from);
      if (origin) return origin;
    }
    return apps.find((app) => app.id === "directorio");
  }
  return apps.find((app) => pathname.startsWith(app.basePath));
}

export function getAppById(id: string): AppConfig | undefined {
  return apps.find((app) => app.id === id);
}

export function getAppByDbSlug(slug: string): AppConfig | undefined {
  return apps.find((app) => (app.dbSlug ?? app.id) === slug || app.id === slug);
}
