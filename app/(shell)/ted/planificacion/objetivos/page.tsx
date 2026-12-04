import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canReadObjetivosArea, canWriteObjetivos, isTedMember } from "@/actions/ted";
import { load_objetivos_month } from "@/features/planificacion/actions/objetivo-actions";
import { ObjetivosWorkspace } from "@/features/planificacion/components/objetivos-workspace";
import {
  PLAN_MES_COOKIE,
  explicit_plan_month,
  plan_month_href,
  resolve_plan_month,
} from "@/features/planificacion/lib/plan-month";

export const dynamic = "force-dynamic";

export default async function TedObjetivosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const allowed = await canReadObjetivosArea();
  if (!allowed) redirect("/dashboard");
  const can_write = await canWriteObjetivos();
  const is_ted = await isTedMember();

  const params = await searchParams;
  const jar = await cookies();
  const mes = resolve_plan_month(params.mes, jar.get(PLAN_MES_COOKIE)?.value);
  if (!explicit_plan_month(params.mes)) {
    redirect(plan_month_href("/ted/planificacion/objetivos", params, mes));
  }
  const loaded = await load_objetivos_month(mes);

  return (
    <div className="px-6 pb-6 pt-2">
      {loaded.ok ? (
        <ObjetivosWorkspace
          mes={loaded.mes}
          plan_mes={loaded.plan_mes}
          objetivos={loaded.objetivos}
          apps={loaded.apps}
          usuarios={loaded.usuarios}
          equipo={loaded.equipo}
          can_write={can_write}
          show_mail_config={is_ted}
        />
      ) : (
        <p className="rounded-xl border border-red-100 bg-white px-4 py-3 text-sm text-red-600">
          {loaded.error}
        </p>
      )}
    </div>
  );
}
