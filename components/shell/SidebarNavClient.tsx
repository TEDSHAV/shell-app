"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Home, ChevronDown, ChevronRight, FileCheck } from "lucide-react";
import { useState } from "react";
import {
  apps,
  appGroups,
  getAppByPath,
  get_header_group_id,
  HOME_NAV_GROUP_IDS,
  HOME_SIDEBAR_APP_IDS,
  sort_header_group_apps,
} from "@/config/apps";
import { prefetchFramePath } from "@/lib/frame-url";
import {
  get_app_icon_style,
  get_sidebar_nav_style,
  opens_in_new_tab,
  uses_iframe_in_shell,
} from "@/lib/app-theme";
import { cn } from "@/lib/utils";
import { can_access_shell_app } from "@/lib/shell-app-access";
import { useMobileSidebar } from "./MobileSidebarContext";
import { useSidebarCollapse } from "./Sidebar";
import { NavLink, NavGroup, AppConfig, AppGroupConfig } from "@/types";
import {
  TED_PERM_USUARIOS,
  TED_ROLE_GERENCIA,
  TED_ROLE_OPERATOR,
} from "@/lib/ted-slugs";
import {
  is_modified_click,
  navigate_shell_iframe_href,
  useShellPathname,
} from "@/lib/shell-iframe-nav";

function isNavGroup(item: NavLink | NavGroup): item is NavGroup {
  return "groupLabel" in item;
}

function flatten_nav_paths(app: AppConfig): string[] {
  const paths: string[] = [];
  for (const item of app.navLinks) {
    const links = isNavGroup(item) ? item.links : [item];
    for (const link of links) {
      paths.push(
        link.href ??
          `${app.basePath}${link.path === "/" ? "" : link.path}`,
      );
    }
  }
  return paths;
}

function path_without_query(full_path: string): string {
  const cut = full_path.indexOf("?");
  return cut >= 0 ? full_path.slice(0, cut) : full_path;
}

function path_matches(pathname: string, full_path: string): boolean {
  const base = path_without_query(full_path);
  return pathname === base || pathname.startsWith(`${base}/`);
}

function is_nav_path_active(
  pathname: string,
  full_path: string,
  all_paths: string[],
): boolean {
  if (!path_matches(pathname, full_path)) return false;
  return !all_paths.some(
    (other) =>
      other !== full_path &&
      other.length > full_path.length &&
      path_matches(pathname, other),
  );
}

function group_has_active_link(
  group: NavGroup,
  pathname: string,
  app: AppConfig,
  nav_paths: string[],
): boolean {
  return group.links.some((link) => {
    const full_path =
      link.href ??
      `${app.basePath}${link.path === "/" ? "" : link.path}`;
    if (link.path === "/" && !link.href) {
      return (
        pathname === app.basePath || pathname === `${app.basePath}/`
      );
    }
    return is_nav_path_active(pathname, full_path, nav_paths);
  });
}

function is_group_collapsible(
  group: NavGroup,
  visible_labels: Set<string>,
): boolean {
  if (group.collapsible === "always") return true;
  if (group.collapsible === "when-peer") {
    const peers = group.peerGroupLabels ?? [];
    return peers.filter((label) => visible_labels.has(label)).length >= 2;
  }
  return false;
}

function resolve_reportes_department(
  pathname: string,
): "negocios" | "marketing" | "administracion" | "clientes" | "cierres" | null {
  if (pathname === "/reportes" || pathname === "/reportes/") return null;
  if (
    pathname === "/reportes/cierres" ||
    (pathname.startsWith("/reportes/cierres/") &&
      !pathname.startsWith("/reportes/cierres/manual"))
  ) {
    return "cierres";
  }
  if (
    pathname.startsWith("/reportes/cierre-kof-2026") ||
    pathname.startsWith("/reportes/clientes")
  ) {
    return "clientes";
  }
  if (pathname.startsWith("/reportes/marketing")) return "marketing";
  if (pathname.startsWith("/reportes/administracion")) return "administracion";
  if (
    pathname.startsWith("/reportes/presupuestos") ||
    pathname.startsWith("/reportes/metricas-clientes") ||
    pathname.startsWith("/reportes/cierres-presupuesto") ||
    pathname.startsWith("/reportes/cierres/manual") ||
    pathname.startsWith("/reportes/crm-ejecutivos") ||
    pathname.startsWith("/reportes/horas-dictadas")
  ) {
    return "negocios";
  }
  return null;
}

function resolve_ted_area(
  pathname: string,
): "hub" | "planificacion" | "objetivos" | null {
  if (!pathname.startsWith("/ted")) return null;
  if (
    pathname.startsWith("/ted/planificacion/objetivos") ||
    pathname.startsWith("/ted/planificacion/cubrir") ||
    pathname.startsWith("/ted/planificacion/mes") ||
    pathname.startsWith("/ted/planificacion/informe") ||
    pathname.startsWith("/ted/planificacion/cierre")
  ) {
    return "objetivos";
  }
  if (pathname.startsWith("/ted/planificacion")) return "planificacion";
  return "hub";
}

interface SidebarNavClientProps {
  userPermsByApp: Record<string, string[]>;
  userRolesByApp: Record<string, string>;
  globalRole?: string;
  userDept?: string | null;
  canAccessConsultaOSI?: boolean;
  canAccessRequisicionesGestion?: boolean;
  otrosPagosPendientes?: boolean;
}

const default_link_class =
  "relative flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all sidebar-link text-slate-600 hover:text-[#02334C] hover:bg-white/75";

export function SidebarNavClient({
  userPermsByApp,
  userRolesByApp,
  globalRole,
  userDept,
  canAccessConsultaOSI,
  canAccessRequisicionesGestion = false,
  otrosPagosPendientes = false,
}: SidebarNavClientProps) {
  const pathname = useShellPathname();
  const searchParams = useSearchParams();
  const currentApp = getAppByPath(
    pathname,
    searchParams.get("from") ?? searchParams.get("dept"),
  );
  const { onClose } = useMobileSidebar();
  const { isCollapsed } = useSidebarCollapse();

  const [group_toggles, set_group_toggles] = useState<Record<string, boolean>>(
    {},
  );
  const toggleGroup = (label: string, next_open: boolean) => {
    set_group_toggles((prev) => ({ ...prev, [label]: next_open }));
  };

  const home_href =
    currentApp?.id === "negocios" ? currentApp.basePath : "/dashboard";
  const home_active =
    currentApp?.id === "negocios"
      ? pathname === currentApp.basePath ||
        pathname === `${currentApp.basePath}/`
      : pathname === "/dashboard";

  const homeLink = (
    <Link
      href={home_href}
      prefetch={false}
      onClick={(event) => {
        onClose();
        if (
          currentApp &&
          uses_iframe_in_shell(currentApp) &&
          home_href !== "/dashboard" &&
          !is_modified_click(event)
        ) {
          event.preventDefault();
          navigate_shell_iframe_href(home_href);
        }
      }}
      className={cn(
        "flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all sidebar-link",
        home_active
          ? "bg-white text-[#02334C] font-semibold shadow-[0_2px_10px_-2px_rgba(2,51,76,0.12),0_0_0_1px_rgba(2,51,76,0.06)]"
          : "text-slate-600 hover:text-[#02334C] hover:bg-white/75",
        isCollapsed ? "justify-center" : "",
      )}
      title={isCollapsed ? "Inicio" : undefined}
    >
      <Home className={cn("h-4 w-4 shrink-0", home_active && "text-[#00B4D8]")} />
      {!isCollapsed && "Inicio"}
    </Link>
  );

  const canAccessApp = (app: AppConfig) =>
    can_access_shell_app(app, userRolesByApp, globalRole, userDept);

  const consultaOsiLink = (
    <Link
      href="/consulta-osi"
      onClick={onClose}
      className={cn(
        "flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all sidebar-link",
        pathname.startsWith("/consulta-osi")
          ? "bg-white text-[#02334C] font-semibold shadow-[0_2px_10px_-2px_rgba(2,51,76,0.12),0_0_0_1px_rgba(2,51,76,0.06)]"
          : "text-slate-600 hover:text-[#02334C] hover:bg-white/75",
        isCollapsed ? "justify-center" : "",
      )}
      title={isCollapsed ? "Consulta de OSIs" : undefined}
    >
      <FileCheck
        className={cn(
          "h-4 w-4 shrink-0",
          pathname.startsWith("/consulta-osi") && "text-[#00B4D8]",
        )}
      />
      {!isCollapsed && "Consulta de OSIs"}
    </Link>
  );

  if (!currentApp) {
    const homeNavApps = HOME_SIDEBAR_APP_IDS.map((id) =>
      apps.find((app) => app.id === id),
    ).filter((app): app is AppConfig => !!app && canAccessApp(app));
    const groupMap = new Map<string, AppConfig[]>();
    for (const app of apps.filter((a) => get_header_group_id(a) && canAccessApp(a))) {
      const header_group_id = get_header_group_id(app)!;
      const existing = groupMap.get(header_group_id) ?? [];
      existing.push(app);
      groupMap.set(header_group_id, existing);
    }

    return (
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1 sidebar-scrollbar">
        {homeLink}
        {canAccessConsultaOSI && consultaOsiLink}
        {isCollapsed ? (
          <div className="my-2 border-t border-slate-200" />
        ) : (
          <div className="pt-2 pb-1 px-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Aplicaciones
            </span>
          </div>
        )}
        {homeNavApps
          .filter((app) => app.id !== "osis")
          .map((app) => {
          const external = opens_in_new_tab(app);
          const icon_style = get_app_icon_style(app.brandColor);

          return external ? (
            <a
              key={app.id}
              href={app.upstreamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                default_link_class,
                isCollapsed ? "justify-center" : "",
              )}
              title={isCollapsed ? app.name : undefined}
            >
              <app.icon className="h-4 w-4 shrink-0" style={icon_style} />
              {!isCollapsed && app.name}
            </a>
          ) : (
            <Link
              key={app.id}
              href={app.headerHref ?? app.basePath}
              onClick={onClose}
              className={cn(
                default_link_class,
                isCollapsed ? "justify-center" : "",
              )}
              title={isCollapsed ? app.name : undefined}
            >
              <app.icon className="h-4 w-4 shrink-0" style={icon_style} />
              {!isCollapsed && app.name}
            </Link>
          );
        })}
        {HOME_NAV_GROUP_IDS.map((groupId) => {
          const group = appGroups.find((g) => g.id === groupId);
          const groupApps = sort_header_group_apps(
            groupId,
            groupMap.get(groupId) ?? [],
          );
          if (!group || !groupApps.length) return null;
          return (
            <GroupedSidebarItem
              key={group.id}
              group={group}
              apps={groupApps}
              isCollapsed={isCollapsed}
              pathname={pathname}
              onClose={onClose}
            />
          );
        })}
      </nav>
    );
  }

  const sidebar_theme_style = get_sidebar_nav_style(currentApp.brandColor);

  const nav_paths = flatten_nav_paths(currentApp);

  const renderNavLink = (link: NavLink) => {
    const fullPath =
      link.href ??
      `${currentApp.basePath}${link.path === "/" ? "" : link.path}`;
    const inventario_base = path_without_query(fullPath);
    const from_ok =
      (searchParams.get("from") || "").toLowerCase() === currentApp.id;
    const is_inventario_depto =
      link.label === "Inventario" &&
      inventario_base.includes("/requisiciones/depositos") &&
      !inventario_base.includes("/ejecutante/");
    const is_inventario_servicios =
      link.label === "Inventario de servicios" &&
      inventario_base.includes("/ejecutante/");
    const isActive =
      link.path === "/" && !link.href
        ? pathname === currentApp.basePath ||
          pathname === currentApp.basePath + "/"
        : is_nav_path_active(pathname, fullPath, nav_paths) ||
          (is_inventario_depto &&
            from_ok &&
            pathname.startsWith("/requisiciones/depositos/departamento/")) ||
          (is_inventario_servicios &&
            from_ok &&
            pathname.startsWith("/requisiciones/depositos/ejecutante/"));

    const external = opens_in_new_tab(currentApp);
    const externalHref = external
      ? `${currentApp.upstreamUrl}${link.path === "/" ? "" : link.path}`
      : null;

    const frameSubPath =
      link.path === "/" ? undefined : link.path.replace(/^\//, "");

    const prefetchFrame = () => {
      if (link.href || external || !uses_iframe_in_shell(currentApp)) {
        return;
      }
      prefetchFramePath(currentApp.id, frameSubPath);
    };

    const link_class = cn(
      "sidebar-link-item relative flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all sidebar-link",
      isActive && "is-active",
      isCollapsed ? "justify-center" : "",
    );

    return external ? (
      <a
        key={link.path}
        href={externalHref!}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(link_class, !isActive && default_link_class)}
        title={isCollapsed ? link.label : undefined}
      >
        <link.icon className="h-3.5 w-3.5 shrink-0" />
        {!isCollapsed && link.label}
      </a>
    ) : (
      <Link
        key={link.path}
        href={fullPath || currentApp.basePath}
        prefetch={false}
        onClick={(event) => {
          onClose();
          if (link.href || !uses_iframe_in_shell(currentApp)) return;
          if (is_modified_click(event)) return;
          event.preventDefault();
          navigate_shell_iframe_href(fullPath || currentApp.basePath);
        }}
        onMouseEnter={prefetchFrame}
        onFocus={prefetchFrame}
        className={link_class}
        title={isCollapsed ? link.label : undefined}
      >
        <link.icon className="h-3.5 w-3.5 shrink-0" />
        {!isCollapsed && <span className="truncate">{link.label}</span>}
        {link.path === "/apu/otros-pagos" && otrosPagosPendientes ? (
          <span
            aria-label="Hay otros pagos pendientes este mes"
            title="Toca pagar otros pagos este mes"
            className={cn(
              "inline-block h-2 w-2 shrink-0 rounded-full bg-red-500 ring-2 ring-red-100",
              !isCollapsed && "ml-auto",
            )}
          />
        ) : null}
      </Link>
    );
  };

  const userPerms =
    currentApp.id === "reportes"
      ? [
          ...new Set([
            ...(userPermsByApp["reportes"] ?? []),
            ...(userPermsByApp["sgestion"] ?? []),
          ]),
        ]
      : (userPermsByApp[currentApp.id] ?? []);
  const userRole =
    currentApp.id === "reportes"
      ? (userRolesByApp["reportes"] ?? userRolesByApp["sgestion"])
      : userRolesByApp[currentApp.dbSlug ?? currentApp.id];

  const canAccess = (link: NavLink): boolean => {
    if (link.href === "/consulta-osi" && !canAccessConsultaOSI) {
      return false;
    }
    if (link.requiresRequisicionesGestion && !canAccessRequisicionesGestion) {
      return false;
    }
    if (link.requiresTrazabilidad) {
      const ted_role = (userRolesByApp["ted"] ?? "").toLowerCase();
      const ted_perms = userPermsByApp["ted"] ?? [];
      const ve =
        userPerms.includes("reportes:administracion:access") ||
        ted_role === TED_ROLE_GERENCIA ||
        ted_role === TED_ROLE_OPERATOR ||
        ted_perms.includes(TED_PERM_USUARIOS);
      if (!ve) return false;
    }
    const lowerRole = userRole?.toLowerCase() || globalRole?.toLowerCase();
    if (
      link.excludeRoles?.some(
        (r) =>
          r.toLowerCase() === lowerRole ||
          r.toLowerCase() === globalRole?.toLowerCase(),
      )
    ) {
      return false;
    }
    // Privilegios admin/superadmin: permitir atajo SOLO cuando la ruta no
    // declare reglas de permisos/roles explícitas.
    const isPrivileged = lowerRole === "admin" || lowerRole === "superadmin";
    const hasExplicitRules =
      (link.requiredRoles?.length ?? 0) > 0 || (link.requiredPermissions?.length ?? 0) > 0;
    if (isPrivileged && !hasExplicitRules) return true;

    // Special clause: Negocios analistas and coordinadores can view Facilitadores Gestión in Capacitación
    if (link.path === "/dashboard/capacitacion/gestion-de-facilitadores") {
      const negRole = userRolesByApp["snegocios"]?.toLowerCase();
      if (negRole === "analista" || negRole === "coordinador") {
        return true;
      }
    }

    // Check roles first if defined
    if (link.requiredRoles && link.requiredRoles.length > 0) {
      if (!lowerRole || !link.requiredRoles.some(r => r.toLowerCase() === lowerRole)) {
        return false;
      }
    }

    if (!link.requiredPermissions || link.requiredPermissions.length === 0) {
      return true;
    }
    return link.requiredPermissions.some((p) => userPerms.includes(p));
  };

  const reportes_department =
    currentApp.id === "reportes"
      ? resolve_reportes_department(pathname)
      : null;
  const ted_area =
    currentApp.id === "ted" ? resolve_ted_area(pathname) : null;

  const filteredItems = currentApp.navLinks
    .map((item) => {
      if (isNavGroup(item)) {
        if (
          currentApp.id === "reportes" &&
          item.department &&
          item.department !== reportes_department
        ) {
          return { ...item, links: [] as NavLink[] };
        }
        if (
          currentApp.id === "ted" &&
          item.tedArea &&
          ted_area !== "hub" &&
          item.tedArea !== ted_area
        ) {
          return { ...item, links: [] as NavLink[] };
        }
        const filteredGroupLinks = item.links.filter(canAccess);
        return { ...item, links: filteredGroupLinks };
      }
      return item;
    })
    .filter((item) => {
      if (isNavGroup(item)) return item.links.length > 0;
      return canAccess(item);
    });

  const visible_group_labels = new Set(
    filteredItems.filter(isNavGroup).map((group) => group.groupLabel),
  );

  return (
    <nav
      className="sidebar-app-themed flex-1 overflow-y-auto py-4 px-3 space-y-1 sidebar-scrollbar"
      style={sidebar_theme_style}
    >
      {homeLink}
      {isCollapsed ? (
        <div className="my-2 border-t border-slate-200" />
      ) : (
        <div className="pt-2 pb-1 px-3">
          <span
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: currentApp.brandColor }}
          >
            {currentApp.name}
            {reportes_department === "negocios"
              ? " · Negocios"
              : reportes_department === "marketing"
                ? " · Marketing"
                : reportes_department === "administracion"
                  ? " · Administración"
                  : reportes_department === "clientes"
                    ? " · Reportes Clientes"
                    : reportes_department === "cierres"
                      ? " · Cierres"
                      : ""}
          </span>
        </div>
      )}
      {filteredItems.map((item, index) => {
        if (isNavGroup(item)) {
          const isFirstGroup = index === 0;
          const group_key = `${item.department ?? "all"}-${item.groupLabel}-${index}`;
          const collapsible = is_group_collapsible(item, visible_group_labels);
          const has_active = group_has_active_link(
            item,
            pathname,
            currentApp,
            nav_paths,
          );
          const isExpanded = group_toggles[item.groupLabel] ?? has_active;

          if (collapsible) {
            const GroupIcon = item.icon;
            return (
              <div key={group_key}>
                <button
                  onClick={() => toggleGroup(item.groupLabel, !isExpanded)}
                  title={item.groupLabel}
                  className={cn(
                    "sidebar-link-item w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-xl transition-colors",
                    has_active
                      ? "is-active"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100",
                    isCollapsed && "justify-center",
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {GroupIcon && (
                      <GroupIcon className="h-4 w-4 flex-shrink-0" />
                    )}
                    <span
                      className={cn(
                        "truncate",
                        isCollapsed && "hidden",
                      )}
                    >
                      {item.groupLabel}
                    </span>
                    {item.groupLabel === "Nómina" &&
                      !isExpanded &&
                      otrosPagosPendientes && (
                        <span
                          aria-label="Hay otros pagos pendientes este mes"
                          title="Toca pagar otros pagos este mes"
                          className="inline-block h-2 w-2 shrink-0 rounded-full bg-red-500 ring-2 ring-red-100"
                        />
                      )}
                  </div>
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 transition-transform flex-shrink-0 text-slate-400",
                      isExpanded && "rotate-180",
                      isCollapsed && "hidden",
                    )}
                  />
                </button>
                {isExpanded &&
                  !isCollapsed && (
                    <div className="ml-2 border-l border-slate-200 pl-2 space-y-1 mt-1">
                      {item.links.map((link) => renderNavLink(link))}
                    </div>
                  )}
              </div>
            );
          }

          return (
            <div key={group_key}>
              {isCollapsed ? (
                !isFirstGroup && (
                  <div className="my-2 border-t border-slate-200" />
                )
              ) : (
                <div className="pt-3 pb-1 px-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {item.groupLabel}
                  </span>
                </div>
              )}
              {item.links.map((link) => renderNavLink(link))}
            </div>
          );
        }
        return renderNavLink(item);
      })}
    </nav>
  );
}

function GroupedSidebarItem({
  group,
  apps: groupApps,
  isCollapsed,
  pathname,
  onClose,
}: {
  group: AppGroupConfig;
  apps: AppConfig[];
  isCollapsed: boolean;
  pathname: string;
  onClose: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const icon_style = get_app_icon_style(group.brandColor);
  const anyChildActive = groupApps.some((app) =>
    pathname.startsWith(app.basePath),
  );

  if (isCollapsed) {
    return (
      <div className="space-y-1">
        {groupApps.map((app) => {
          const external = opens_in_new_tab(app);
          const appIconStyle = get_app_icon_style(app.brandColor);
          return external ? (
            <a
              key={app.id}
              href={app.upstreamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(default_link_class, "justify-center")}
              title={isCollapsed ? (app.headerLabel ?? app.name) : undefined}
            >
              <app.icon className="h-4 w-4 shrink-0" style={appIconStyle} />
            </a>
          ) : (
            <Link
              key={app.id}
              href={app.headerHref ?? app.basePath}
              onClick={onClose}
              className={cn(default_link_class, "justify-center")}
              title={app.headerLabel ?? app.name}
            >
              <app.icon className="h-4 w-4 shrink-0" style={appIconStyle} />
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        onClick={() => setIsOpen((v) => !v)}
        className={cn(
          "sidebar-link-item w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all sidebar-link",
          anyChildActive
            ? "is-active"
            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100",
        )}
      >
        <group.icon className="h-4 w-4 shrink-0" style={icon_style} />
        <span className="flex-1 text-left">{group.label}</span>
        {isOpen ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
      </button>
      {isOpen && (
        <div className="ml-4 space-y-0.5">
          {groupApps.map((app) => {
            const external = opens_in_new_tab(app);
            const appIconStyle = get_app_icon_style(app.brandColor);
            const isActive = pathname.startsWith(app.basePath);

            return external ? (
              <a
                key={app.id}
                href={app.upstreamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  default_link_class,
                  isActive && "text-slate-900 font-medium",
                )}
              >
                <app.icon className="h-3.5 w-3.5 shrink-0" style={appIconStyle} />
                {app.headerLabel ?? app.name}
              </a>
            ) : (
              <Link
                key={app.id}
                href={app.headerHref ?? app.basePath}
                onClick={onClose}
                className={cn(
                  default_link_class,
                  isActive && "text-slate-900 font-medium",
                )}
              >
                <app.icon className="h-3.5 w-3.5 shrink-0" style={appIconStyle} />
                {app.headerLabel ?? app.name}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
