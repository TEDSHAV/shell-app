"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import {
  apps,
  appGroups,
  get_header_group_id,
  HOME_NAV_APP_IDS,
  HOME_NAV_GROUP_IDS,
  sort_header_group_apps,
} from "@/config/apps";
import { canAccessConsultaOSI } from "@/actions/osi";
import { AppConfig, AppGroupConfig } from "@/types";
import {
  get_app_icon_style,
  get_header_nav_active_style,
  get_header_nav_link_vars,
  opens_in_new_tab,
} from "@/lib/app-theme";
import { cn } from "@/lib/utils";
import { can_access_shell_app } from "@/lib/shell-app-access";
import { shell_app_id_from_query } from "@/lib/requisiciones-inventario-nav";

interface AppNavigationProps {
  userRolesByApp?: Record<string, string>;
  globalRole?: string;
  userDept?: string | null;
}

export const AppNavigation = ({ userRolesByApp = {}, globalRole, userDept }: AppNavigationProps) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const from_app_id = shell_app_id_from_query(
    pathname,
    searchParams.get("from"),
  );
  const [canAccessOsi, setCanAccessOsi] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void canAccessConsultaOSI().then((ok) => {
      if (!cancelled) setCanAccessOsi(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const badges: Record<string, number> = {};

  const canAccessApp = (app: AppConfig) =>
    can_access_shell_app(app, userRolesByApp, globalRole, userDept);

  const groupMap = new Map<string, AppConfig[]>();
  for (const app of apps.filter((a) => get_header_group_id(a) && canAccessApp(a))) {
    const header_group_id = get_header_group_id(app)!;
    const existing = groupMap.get(header_group_id) ?? [];
    existing.push(app);
    groupMap.set(header_group_id, existing);
  }

  const homeNavApps = HOME_NAV_APP_IDS.map((id) =>
    apps.find((app) => app.id === id),
  ).filter((app): app is AppConfig => {
    if (!app || !canAccessApp(app)) return false;
    if (app.id === "osis") return canAccessOsi;
    return true;
  });

  return (
    <nav className="hidden md:flex items-center gap-1 mr-2">
      {homeNavApps.map((app) => {
        const external = opens_in_new_tab(app);
        const is_active = from_app_id
          ? from_app_id === app.id
          : pathname.startsWith(app.basePath);
        const icon_style = get_app_icon_style(app.brandColor);
        const link_vars = get_header_nav_link_vars(app.brandColor);

        return external ? (
          <a
            key={app.id}
            href={app.upstreamUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm transition-all text-slate-600 hover:text-[#02334C] hover:bg-white/80 hover:shadow-[0_1px_4px_rgba(2,51,76,0.06)]"
          >
            <app.icon className="h-3.5 w-3.5" style={icon_style} />
            {app.name}
          </a>
        ) : (
          <Link
            key={app.id}
            href={app.basePath}
            style={{
              ...link_vars,
              ...(is_active
                ? get_header_nav_active_style(app.brandColor)
                : {}),
            }}
            className={cn(
              "header-app-nav-link inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm transition-all border",
              is_active
                ? "is-active font-semibold shadow-[0_2px_8px_-2px_rgba(2,51,76,0.08)]"
                : "border-transparent text-slate-600 hover:bg-white/75",
            )}
          >
            <app.icon className="h-3.5 w-3.5" style={icon_style} />
            {app.name}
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
          <GroupedNavDropdown
            key={group.id}
            group={group}
            apps={groupApps}
            pathname={pathname}
            from_app_id={from_app_id}
            badges={badges}
          />
        );
      })}
    </nav>
  );
};

function GroupedNavDropdown({
  group,
  apps: groupApps,
  pathname,
  from_app_id,
  badges,
}: {
  group: AppGroupConfig;
  apps: AppConfig[];
  pathname: string;
  from_app_id: string | null;
  /** Avisos por app (id de app → cantidad); 0 no muestra nada. */
  badges: Record<string, number>;
}) {
  const avisos_total = groupApps.reduce((n, app) => n + (badges[app.id] ?? 0), 0);
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const icon_style = get_app_icon_style(group.brandColor);
  const anyChildActive = groupApps.some((app) =>
    from_app_id
      ? from_app_id === app.id
      : pathname.startsWith(app.basePath),
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    const handleBlur = () => {
      // Handles clicking outside into an embedded iframe
      setIsOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleBlur);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleBlur);
    };
  }, [isOpen]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm transition-all border",
          anyChildActive
            ? "font-semibold text-[#02334C] bg-white shadow-[0_2px_8px_-2px_rgba(2,51,76,0.10),0_0_0_1px_rgba(2,51,76,0.06)] border-white"
            : "border-transparent text-slate-600 hover:text-[#02334C] hover:bg-white/75",
        )}
        aria-expanded={isOpen}
      >
        <group.icon className="h-3.5 w-3.5" style={icon_style} />
        {group.label}
        {avisos_total > 0 ? (
          <span
            className="h-2 w-2 rounded-full bg-rose-500"
            aria-label={`${avisos_total} aviso${avisos_total === 1 ? "" : "s"}`}
          />
        ) : null}
        <ChevronDown
          className={cn(
            "h-3 w-3 text-slate-400 transition-transform",
            isOpen && "rotate-180",
          )}
        />
      </button>
      {isOpen && (
        <div className="absolute top-full right-0 mt-2 min-w-[200px] rounded-2xl border border-[#02334C]/[0.09] bg-white/95 backdrop-blur-xl shadow-[0_18px_40px_-14px_rgba(2,51,76,0.2)] z-50 p-1.5">
          {groupApps.map((app) => {
            const external = opens_in_new_tab(app);
            const appIconStyle = get_app_icon_style(app.brandColor);
            const isActive = from_app_id
              ? from_app_id === app.id
              : pathname.startsWith(app.basePath);

            return external ? (
              <a
                key={app.id}
                href={app.upstreamUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-slate-600 hover:text-[#02334C] hover:bg-[#00B4D8]/[0.08] transition-colors"
              >
                <app.icon className="h-3.5 w-3.5" style={appIconStyle} />
                {app.headerLabel ?? app.name}
              </a>
            ) : (
              <Link
                key={app.id}
                href={app.headerHref ?? app.basePath}
                onClick={() => setIsOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors",
                  isActive
                    ? "text-[#02334C] font-semibold bg-[#00B4D8]/[0.10]"
                    : "text-slate-600 hover:text-[#02334C] hover:bg-[#00B4D8]/[0.08]",
                )}
              >
                <app.icon className="h-3.5 w-3.5" style={appIconStyle} />
                {app.headerLabel ?? app.name}
                {(badges[app.id] ?? 0) > 0 ? (
                  <span className="ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                    {badges[app.id]}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
