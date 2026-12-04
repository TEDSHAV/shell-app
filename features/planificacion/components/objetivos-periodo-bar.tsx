"use client";

import { BarChart2, Columns3, Target, Ticket } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { MesFiltroControl } from "./mes-filtro";
import { PlanMonthPicker } from "./plan-month-picker";
import {
  PLAN_MES_COOKIE,
  current_ve_month,
  explicit_plan_month,
} from "../lib/plan-month";
import { cn } from "@/lib/utils";

const RUTAS = [
  { href: "/ted/planificacion/objetivos", label: "Objetivos", icon: Target },
  { href: "/ted/planificacion/tickets", label: "Bandeja", icon: Ticket, ted: true },
  { href: "/ted/planificacion/mes", label: "Mes", icon: Columns3 },
  { href: "/ted/planificacion/cierre", label: "Cierre", icon: BarChart2 },
] as const;

export function ObjetivosPeriodoBar({ show_bandeja }: { show_bandeja: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const visible = RUTAS.some((ruta) => ruta.href === pathname);
  const mes = explicit_plan_month(params.get("mes") ?? undefined) ?? current_ve_month();
  const tabs = RUTAS.filter((ruta) => !("ted" in ruta) || show_bandeja);

  useEffect(() => {
    if (!visible) return;
    document.cookie = `${PLAN_MES_COOKIE}=${mes}; Path=/; Max-Age=2592000; SameSite=Lax`;
  }, [mes, visible]);

  if (!visible) return null;

  return (
    <div className="sticky top-0 z-20 border-b border-slate-200/80 bg-[#f4f5f7]/95 px-6 py-2.5 backdrop-blur">
      <div className="flex items-center gap-3">
        <nav className="inline-flex shrink-0 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {tabs.map((ruta) => {
            const Icon = ruta.icon;
            const active = pathname === ruta.href;
            return (
              <Link
                key={ruta.href}
                href={`${ruta.href}?mes=${mes}`}
                prefetch
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm font-semibold",
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <Icon className="h-4 w-4" />
                {ruta.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {pathname === "/ted/planificacion/mes" ||
          pathname === "/ted/planificacion/cierre" ? (
            <MesFiltroControl />
          ) : null}
          <PlanMonthPicker mes={mes} />
        </div>
      </div>
    </div>
  );
}
