import { redirect } from "next/navigation";
import {
  canReadObjetivosArea,
  canWritePlanTareas,
  isPlanGerenciaUser,
  isTedMember,
} from "@/actions/ted";
import { load_cubrir_workspace } from "@/features/planificacion/actions/objetivo-actions";
import { MesWorkspace } from "@/features/planificacion/components/mes-workspace";
import { parse_plan_month } from "@/features/planificacion/lib/plan-month";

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
  const mes = parse_plan_month(params.mes);
  const tarea_raw = Array.isArray(params.tarea) ? params.tarea[0] : params.tarea;
  const open_tarea_id = Number(tarea_raw);
  const loaded = await load_cubrir_workspace(mes, {
    unpublished_objetivos: hide_draft ? "hide" : "include",
  });

  return (
    <div className="px-6 pb-6 pt-2">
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
