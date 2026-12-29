"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { RoleFichaCard } from "./role-ficha-card";
import { sync_user_app_roles } from "../actions/assign-actions";
import type {
  AccesoApp,
  AccesoPermission,
  AccesoRole,
  AccesoUsuarioFicha,
} from "../lib/types";

export function RolePicker({
  ficha,
  app,
  roles,
  permissions,
  current_role_ids,
}: {
  ficha: AccesoUsuarioFicha;
  app: AccesoApp;
  roles: AccesoRole[];
  permissions: AccesoPermission[];
  current_role_ids: number[];
}) {
  const router = useRouter();
  const initialSet = useMemo(() => new Set(current_role_ids), [current_role_ids]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(
    () => new Set(current_role_ids),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const back = `/ted/usuarios/accesos?usuario=${ficha.id}`;

  const chosenRoles = roles.filter((r) => selectedIds.has(r.id));
  const combinedPermsCount = useMemo(() => {
    const s = new Set<string>();
    for (const r of chosenRoles) {
      for (const p of r.permission_slugs) s.add(p);
    }
    return s.size;
  }, [chosenRoles]);

  const hasChanges =
    selectedIds.size !== initialSet.size ||
    [...selectedIds].some((id) => !initialSet.has(id));

  const toggleRole = (roleId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  };

  async function confirm() {
    setBusy(true);
    setError(null);
    const result = await sync_user_app_roles({
      usuario_id: ficha.id,
      app_id: app.id,
      role_ids: [...selectedIds],
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(back);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Link
        href={back}
        className="inline-flex text-sm text-slate-500 hover:text-slate-800"
      >
        ← Volver a {ficha.nombre}
      </Link>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">
          {app.nombre}
        </p>
        <h1 className="text-2xl font-semibold text-slate-900">
          Elegir roles para {ficha.nombre}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Puedes combinar uno o varios roles en esta aplicación. Los permisos efectivos
          serán la suma de los roles marcados.
        </p>
      </div>

      {roles.length === 0 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {app.nombre} todavía no tiene roles. Créalos en Aplicaciones.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {roles.map((role) => (
            <RoleFichaCard
              key={role.id}
              role={role}
              permissions={permissions}
              app_nombre={app.nombre}
              current={initialSet.has(role.id)}
              selected={selectedIds.has(role.id)}
              onSelect={() => toggleRole(role.id)}
            />
          ))}
        </div>
      )}

      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-0 z-10 -mx-2 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white/95 px-2 py-4 backdrop-blur">
        {chosenRoles.length > 0 ? (
          <p className="mr-auto text-sm text-slate-700">
            <span className="font-semibold">
              {chosenRoles.map((r) => r.nombre).join(" + ")}
            </span>{" "}
            en {app.nombre}{" "}
            <span className="text-xs text-slate-500">
              ({combinedPermsCount} permiso{combinedPermsCount === 1 ? "" : "s"})
            </span>
          </p>
        ) : (
          <p className="mr-auto text-sm text-slate-500">
            Sin roles seleccionados (si guardas, se quitará el acceso a {app.nombre}).
          </p>
        )}
        <Button type="button" variant="outline" asChild>
          <Link href={back}>Cancelar</Link>
        </Button>
        <Button
          type="button"
          disabled={busy || !hasChanges}
          onClick={() => void confirm()}
        >
          {busy ? "Guardando..." : "Guardar roles"}
        </Button>
      </div>
    </div>
  );
}
