import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canReadObjetivosArea, isPlanGerenciaUser, isTedMember } from "@/actions/ted";
import { load_informe_month } from "@/features/planificacion/actions/informe-actions";
import { InformeWorkspace } from "@/features/planificacion/components/informe-workspace";
import {
  PLAN_MES_COOKIE,
  explicit_plan_month,
  plan_month_href,
  resolve_plan_month,
} from "@/features/planificacion/lib/plan-month";

export const dynamic = "force-dynamic";

export default async function TedCierrePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const allowed = await canReadObjetivosArea();
  if (!allowed) redirect("/dashboard");
  const params = await searchParams;
  const jar = await cookies();
  const mes = resolve_plan_month(params.mes, jar.get(PLAN_MES_COOKIE)?.value);
  if (!explicit_plan_month(params.mes)) {
    redirect(plan_month_href("/ted/planificacion/cierre", params, mes));
  }
  const hide_draft = (await isTedMember()) && !(await isPlanGerenciaUser());
  const loaded = await load_informe_month(mes, {
    unpublished_objetivos: hide_draft ? "hide" : "include",
  });

  return (
    <div className="px-6 pb-6 pt-2">
      {loaded.ok ? (
        <InformeWorkspace data={loaded.data} abrir_en_mes />
      ) : (
        <p className="rounded-xl border border-red-100 bg-white px-4 py-3 text-sm text-red-600">
          {loaded.error}
        </p>
      )}
    </div>
  );
}
