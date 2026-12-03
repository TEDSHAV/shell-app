import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  canReadObjetivosArea,
  canWritePlanTareas,
  isPlanGerenciaUser,
  isTedMember,
} from "@/actions/ted";
import { load_cubrir_workspace } from "@/features/planificacion/actions/objetivo-actions";
import { MesWorkspace } from "@/features/planificacion/components/mes-workspace";
import {
  PLAN_MES_COOKIE,
  explicit_plan_month,
  plan_month_href,
  resolve_plan_month,
} from "@/features/planificacion/lib/plan-month";

export const dynamic = "force-dynamic";

export default async function TedMesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const allowed = await canReadObjetivosArea();
  if (!allowed) redirect("/dashboard");
  const can_write = await canWritePlanTareas();
  const hide_draft = (await isTedMember()) && !(await isPlanGerenciaUser());
  const params = await searchParams;
  const jar = await cookies();
  const mes = resolve_plan_month(params.mes, jar.get(PLAN_MES_COOKIE)?.value);
  if (!explicit_plan_month(params.mes)) {
    redirect(plan_month_href("/ted/planificacion/mes", params, mes));
  }
  const tarea_raw = Array.isArray(params.tarea) ? params.tarea[0] : params.tarea;
  const open_tarea_id = Number(tarea_raw);
  const loaded = await load_cubrir_workspace(mes, {
    unpublished_objetivos: hide_draft ? "hide" : "include",
  });

  return (
    <div className="flex h-full min-h-0 flex-col px-6 pb-4 pt-2">
      {loaded.ok ? (
        <MesWorkspace
          data={loaded.data}
          can_write={can_write}
          open_tarea_id={Number.isInteger(open_tarea_id) ? open_tarea_id : null}
        />
      ) : (
        <p className="rounded-xl border border-red-100 bg-white px-4 py-3 text-sm text-red-600">
          {loaded.error}
        </p>
      )}
    </div>
  );
}
