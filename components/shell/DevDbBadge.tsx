"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { switchDevDbTarget } from "@/features/ted/actions/switch-dev-db";
import {
  is_dev_db_switcher_enabled,
  sync_browser_dev_db_target,
  type DevDbTarget,
} from "@/lib/supabase/dev-db";

export function DevDbBadge() {
  const pathname = usePathname();
  const [target, setTarget] = useState<DevDbTarget | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!is_dev_db_switcher_enabled()) {
      setTarget(null);
      return;
    }
    setTarget(sync_browser_dev_db_target());
  }, [pathname]);

  if (!target) return null;

  const is_prod = target === "production";
  const nextTarget: DevDbTarget = is_prod ? "staging" : "production";

  const handleToggle = () => {
    const label = nextTarget === "production" ? "PRODUCCIÓN (o)" : "STAGING (g)";
    const ok = window.confirm(
      `¿Cambiar la base de datos activa a ${label}? Se recargará tu sesión para el nuevo entorno.`,
    );
    if (!ok) return;
    startTransition(async () => {
      try {
        await switchDevDbTarget(nextTarget);
      } catch (err) {
        window.alert(
          err instanceof Error
            ? err.message
            : "No se pudo cambiar de base de datos (requiere rol TED y variables DEV_SUPABASE_PROD_*).",
        );
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      title={`Entorno activo: ${is_prod ? "Producción" : "Staging"}. Clic para cambiar a ${nextTarget === "production" ? "Producción" : "Staging"} (TED).`}
      className={
        is_prod
          ? "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide bg-red-600 hover:bg-red-700 text-white cursor-pointer transition disabled:opacity-60"
          : "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition disabled:opacity-60"
      }
    >
      <span className="h-1.5 w-1.5 rounded-full bg-white" />
      {isPending ? "Cambiando..." : is_prod ? "BD: Prod (o) ⇄" : "BD: Staging (g) ⇄"}
    </button>
  );
}
