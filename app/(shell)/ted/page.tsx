import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  ClipboardList,
  Code2,
  ExternalLink,
  LayoutList,
  Target,
  UserPlus,
} from "lucide-react";
import { canAccessTedApp, isTedMember, isPlanGerenciaUser } from "@/actions/ted";
import { cookies } from "next/headers";
import { TedDevDbSwitcher } from "@/features/ted/components/ted-dev-db-switcher";
import {
  DEV_DB_COOKIE,
  dev_db_snapshot,
  parse_dev_db_target,
} from "@/lib/supabase/dev-db";

export const dynamic = "force-dynamic";

export default async function TedPage() {
  const [operator, gerencia, can_app] = await Promise.all([
    isTedMember(),
    isPlanGerenciaUser(),
    canAccessTedApp(),
  ]);
  if (!can_app) {
    redirect("/dashboard");
  }
  if (!operator && gerencia) {
    redirect("/ted/planificacion/objetivos");
  }
  if (!operator) {
    redirect("/dashboard");
  }

  const resources = [
    {
      icon: Target,
      title: "Objetivos",
      description: "Bandeja, mes y cierre del periodo.",
      href: "/ted/planificacion/objetivos",
      external: false,
      disabled: false,
    },
    {
      icon: LayoutList,
      title: "Estructura",
      description: "Apps y pendientes, versiones y correos del plan.",
      href: "/ted/planificacion/estructura",
      external: false,
      disabled: false,
    },
    {
      icon: UserPlus,
      title: "Usuarios",
      description: "Cuentas, accesos y roles.",
      href: "/ted/usuarios",
      external: false,
      disabled: false,
    },
    {
      icon: Bell,
      title: "Notificaciones",
      description: "Catálogo, avisos por usuario y asistencia.",
      href: "/ted/notificaciones",
      external: false,
      disabled: false,
    },
    {
      icon: ClipboardList,
      title: "Requisiciones",
      description: "Nueva requisición, las mías e inventario.",
      href: "/requisiciones?from=ted",
      external: false,
      disabled: false,
    },
  ];

  return (
    <div className="p-8 w-full max-w-6xl mx-auto">
      <div className="mb-10">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
            <Code2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-foreground">TED</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Equipo de Tecnología y Desarrollo · Programadores
            </p>
          </div>
        </div>
      </div>

      <TedDevDbSwitcher
        snapshot={dev_db_snapshot(
          parse_dev_db_target((await cookies()).get(DEV_DB_COOKIE)?.value),
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {resources.map((r) => {
          const Icon = r.icon;
          const content = (
            <>
              <div
                className={
                  r.disabled
                    ? "absolute inset-x-0 top-0 h-1 rounded-t-xl bg-slate-200"
                    : "absolute inset-x-0 top-0 h-1 rounded-t-xl bg-gradient-to-r from-indigo-600 to-violet-500"
                }
              />
              <div className="flex items-start justify-between">
                <div
                  className={
                    r.disabled
                      ? "p-2.5 rounded-lg bg-slate-100 text-slate-400"
                      : "p-2.5 rounded-lg bg-indigo-50 text-indigo-600"
                  }
                >
                  <Icon className="h-5 w-5" />
                </div>
                {r.disabled ? (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                    Próximamente
                  </span>
                ) : r.external ? (
                  <ExternalLink className="h-4 w-4 text-muted-foreground/0 group-hover:text-muted-foreground transition-all" />
                ) : null}
              </div>
              <div>
                <h2
                  className={
                    r.disabled
                      ? "font-semibold text-slate-400 text-base"
                      : "font-semibold text-foreground text-base"
                  }
                >
                  {r.title}
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {r.description}
                </p>
              </div>
            </>
          );

          const className = r.disabled
            ? "relative flex flex-col gap-4 p-6 pt-7 rounded-xl border border-border/60 bg-slate-50/80 overflow-hidden opacity-70 cursor-not-allowed"
            : "group relative flex flex-col gap-4 p-6 pt-7 rounded-xl border border-border bg-white hover:bg-accent/40 hover:border-border/80 transition-all duration-150 overflow-hidden";

          if (r.disabled) {
            return (
              <div key={r.title} className={className} aria-disabled="true">
                {content}
              </div>
            );
          }

          return r.external ? (
            <a
              key={r.title}
              href={r.href}
              target="_blank"
              rel="noopener noreferrer"
              className={className}
            >
              {content}
            </a>
          ) : (
            <Link key={r.title} href={r.href} className={className}>
              {content}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
