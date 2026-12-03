import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { canAccessTedApp, isTedMember } from "@/actions/ted";
import { MesFiltroProvider } from "@/features/planificacion/components/mes-filtro";
import { ObjetivosPeriodoBar } from "@/features/planificacion/components/objetivos-periodo-bar";

export default async function TedPlanificacionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ted, can_app] = await Promise.all([isTedMember(), canAccessTedApp()]);
  const back_href = ted
    ? "/ted"
    : can_app
      ? "/ted/planificacion/objetivos"
      : "/dashboard";
  const back_label = ted
    ? "Volver a TED"
    : can_app
      ? "Volver a objetivos"
      : "Volver al inicio";
  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#f4f5f7]">
      <div className="px-6 pt-5">
        <Link
          href={back_href}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {back_label}
        </Link>
      </div>
      <MesFiltroProvider>
        <Suspense fallback={null}>
          <ObjetivosPeriodoBar show_bandeja={ted} />
        </Suspense>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </MesFiltroProvider>
    </div>
  );
}
