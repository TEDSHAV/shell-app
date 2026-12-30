"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X, Zap } from "lucide-react";
import { apps } from "@/config/apps";
import { get_app_icon_style, hex_to_rgba } from "@/lib/app-theme";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface DashboardAppItem {
  id: string;
  href: string;
  external: boolean;
  isLocked: boolean;
  shortcuts: string[];
}

export interface DashboardGroupItem {
  id: string;
  label: string;
  description?: string;
  apps: DashboardAppItem[];
}

interface DashboardExplorerProps {
  groups: DashboardGroupItem[];
}

const APP_MAP = new Map(apps.map((app) => [app.id, app]));

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function DashboardExplorer({ groups }: DashboardExplorerProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [shortcutLabel, setShortcutLabel] = useState("⌘K");

  useEffect(() => {
    const isApple =
      typeof navigator !== "undefined" &&
      /Mac|iPod|iPhone|iPad/i.test(navigator.platform);
    setShortcutLabel(isApple ? "⌘K" : "Ctrl K");
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const normalizedQuery = normalizeSearch(query);

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return groups;

    return groups
      .map((group) => {
        const groupMatches =
          normalizeSearch(group.label).includes(normalizedQuery) ||
          normalizeSearch(group.description ?? "").includes(normalizedQuery);

        if (groupMatches) return group;

        const matchingApps = group.apps.filter((item) => {
          const app = APP_MAP.get(item.id);
          if (!app) return false;
          if (normalizeSearch(app.name).includes(normalizedQuery)) return true;
          if (normalizeSearch(app.description).includes(normalizedQuery)) return true;
          return item.shortcuts.some((label) =>
            normalizeSearch(label).includes(normalizedQuery),
          );
        });

        return { ...group, apps: matchingApps };
      })
      .filter((group) => group.apps.length > 0);
  }, [groups, normalizedQuery]);

  const quickAccessItems = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{
      item: DashboardAppItem;
      name: string;
      brandColor: string;
      Icon: (typeof apps)[number]["icon"];
    }> = [];

    for (const group of groups) {
      for (const item of group.apps) {
        if (item.isLocked || seen.has(item.id)) continue;
        const app = APP_MAP.get(item.id);
        if (!app) continue;
        seen.add(item.id);
        items.push({
          item,
          name: app.name,
          brandColor: app.brandColor,
          Icon: app.icon,
        });
      }
    }
    return items;
  }, [groups]);

  return (
    <>
      {/* Top workspace header matching the PRISMA mockup */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-10">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold tracking-[-0.025em] text-[#02334C] leading-tight">
            Espacio de trabajo
          </h1>
          <p className="mt-1 text-sm sm:text-[15px] text-[#475569]">
            Accede a todos los procesos de SHA de Venezuela
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          {/* Frosted live search bar */}
          <div className="relative flex-1 sm:w-[290px] sm:flex-initial">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
              placeholder="Buscar proceso o módulo..."
              aria-label="Buscar proceso o módulo"
              className="h-10 w-full rounded-xl border border-[#02334C]/[0.09] bg-white/80 backdrop-blur-md pl-10 pr-16 text-sm text-[#02334C] placeholder:text-slate-400 shadow-[0_2px_10px_-4px_rgba(2,51,76,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] transition-all focus:outline-none focus:bg-white focus:border-[#00B4D8]/60 focus:ring-2 focus:ring-[#00B4D8]/20"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-[#02334C] transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-[#02334C]/[0.08] bg-slate-50/90 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-400">
                {shortcutLabel}
              </kbd>
            )}
          </div>

          {/* Azul Abisal quick-access launcher button */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#02334C] px-4 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(2,51,76,0.45),inset_0_1px_0_rgba(255,255,255,0.14)] transition-all duration-200 hover:bg-[#034263] hover:-translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B4D8]/40"
              >
                <Zap className="h-3.5 w-3.5 text-[#00B4D8]" />
                Acceso rápido
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-64 rounded-2xl border border-[#02334C]/[0.09] bg-white/95 backdrop-blur-xl p-1.5 shadow-[0_18px_40px_-14px_rgba(2,51,76,0.2)]"
            >
              <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                Ir directo a un módulo
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-[#02334C]/[0.06]" />
              {quickAccessItems.length === 0 ? (
                <div className="px-2.5 py-3 text-xs text-slate-500">
                  Sin módulos disponibles
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto">
                  {quickAccessItems.map(({ item, name, brandColor, Icon }) => {
                    const iconBoxStyle: CSSProperties = {
                      backgroundColor: hex_to_rgba(brandColor, 0.14),
                      borderColor: hex_to_rgba(brandColor, 0.24),
                    };

                    const row = (
                      <span className="flex w-full items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                          style={iconBoxStyle}
                        >
                          <Icon
                            className="h-3.5 w-3.5"
                            style={get_app_icon_style(brandColor)}
                          />
                        </span>
                        <span className="truncate font-medium text-[#02334C]">
                          {name}
                        </span>
                        <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-300" />
                      </span>
                    );

                    if (item.external) {
                      return (
                        <DropdownMenuItem
                          key={item.id}
                          asChild
                          className="cursor-pointer rounded-xl px-2 py-2 focus:bg-[#00B4D8]/[0.08]"
                        >
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {row}
                          </a>
                        </DropdownMenuItem>
                      );
                    }

                    return (
                      <DropdownMenuItem
                        key={item.id}
                        asChild
                        className="cursor-pointer rounded-xl px-2 py-2 focus:bg-[#00B4D8]/[0.08]"
                      >
                        <Link href={item.href}>{row}</Link>
                      </DropdownMenuItem>
                    );
                  })}
                </div>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Sections & Cards */}
      {filteredGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[20px] border border-white/90 bg-white/75 backdrop-blur-xl px-6 py-16 text-center shadow-[0_8px_24px_-12px_rgba(2,51,76,0.08),0_0_0_1px_rgba(2,51,76,0.06)]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00B4D8]/12 border border-[#00B4D8]/25 text-[#02334C] mb-4">
            <Search className="h-5 w-5" />
          </div>
          <p className="text-base font-semibold text-[#02334C]">
            No encontramos módulos para «{query.trim()}»
          </p>
          <p className="mt-1 text-sm text-[#475569]">
            Intenta con otro término o limpia el filtro para ver todos los procesos.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-[#02334C]/[0.1] bg-white px-4 py-2 text-xs font-semibold text-[#02334C] shadow-sm transition-colors hover:border-[#00B4D8]/40 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            Mostrar todos los módulos
          </button>
        </div>
      ) : (
        <div className="space-y-9">
          {filteredGroups.map((group) => (
            <section key={group.id}>
              {/* Refined frosted eyebrow pill + description + fading hairline */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 mb-4">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/80 backdrop-blur-md border border-white/95 px-3.5 py-1.5 shadow-[0_1px_2px_rgba(2,51,76,0.04),0_0_0_1px_rgba(2,51,76,0.06)]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-[#00B4D8] shadow-[0_0_8px_rgba(0,180,216,0.75)]"
                  />
                  <h2 className="text-[11px] font-bold text-[#02334C] tracking-[0.14em] uppercase">
                    {group.label}
                  </h2>
                </div>
                {group.description && (
                  <p className="text-[13px] font-medium text-[#475569]">
                    {group.description}
                  </p>
                )}
                <div
                  aria-hidden="true"
                  className="hidden sm:block h-px flex-1 min-w-[40px]"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(2,51,76,0.12) 0%, rgba(2,51,76,0.03) 75%, rgba(2,51,76,0) 100%)",
                  }}
                />
              </div>

              <div
                className={cn(
                  "gap-4",
                  group.id === "procesos-estrategicos"
                    ? "grid grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(280px,1fr))] justify-items-stretch"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
                )}
              >
                {group.apps.map((item) => {
                  const app = APP_MAP.get(item.id);
                  if (!app) return null;

                  const iconStyle = get_app_icon_style(app.brandColor);
                  const badgeStyle: CSSProperties = {
                    backgroundColor: hex_to_rgba(app.brandColor, 0.13),
                    borderColor: hex_to_rgba(app.brandColor, 0.22),
                    boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.65)",
                  };
                  const cardStyle: CSSProperties = {
                    ["--app-card-glow" as string]: hex_to_rgba(app.brandColor, 0.24),
                    ["--app-card-border" as string]: hex_to_rgba(app.brandColor, 0.38),
                    ["--app-card-accent" as string]: app.brandColor,
                  };
                  const Icon = app.icon;

                  const cardContent = (
                    <>
                      {/* Inline jewel icon badge + bold title + subtle corner arrow */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105"
                            style={badgeStyle}
                          >
                            <Icon className="h-[19px] w-[19px]" style={iconStyle} />
                          </div>
                          <h3 className="font-semibold text-[#02334C] text-[15.5px] tracking-[-0.015em] leading-snug truncate">
                            {app.name}
                          </h3>
                        </div>
                        {!item.isLocked && (
                          <ArrowUpRight className="prisma-app-card-arrow h-4 w-4 shrink-0 text-slate-300 opacity-0 -translate-x-0.5 translate-y-0.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0" />
                        )}
                      </div>

                      <p className="text-[13.5px] leading-relaxed text-[#475569] line-clamp-2">
                        {app.description}
                      </p>

                      {item.shortcuts.length > 0 && (
                        <div className="flex gap-1.5 flex-wrap mt-auto pt-1">
                          {item.shortcuts.slice(0, 3).map((label, idx) => (
                            <span
                              key={`${label}-${idx}`}
                              className="inline-flex items-center text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-white/80 border border-[#02334C]/[0.08] text-[#334155] transition-colors group-hover:bg-white"
                            >
                              {label}
                            </span>
                          ))}
                          {item.shortcuts.length > 3 && (
                            <span className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-white/80 border border-[#02334C]/[0.08] text-[#64748B] transition-colors group-hover:bg-white">
                              +{item.shortcuts.length - 3} más
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  );

                  const cardClassName =
                    "prisma-app-card group relative flex flex-col gap-3.5 p-5 sm:p-6 rounded-[20px] border backdrop-blur-xl hover:-translate-y-0.5 transition-all duration-200 overflow-hidden min-h-[162px] w-full";

                  if (item.isLocked) {
                    return (
                      <div
                        key={item.id}
                        style={cardStyle}
                        className={cn(cardClassName, "opacity-60 pointer-events-none")}
                      >
                        {cardContent}
                      </div>
                    );
                  }

                  if (item.external) {
                    return (
                      <a
                        key={item.id}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={cardStyle}
                        className={cardClassName}
                      >
                        {cardContent}
                      </a>
                    );
                  }

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      style={cardStyle}
                      className={cardClassName}
                    >
                      {cardContent}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
