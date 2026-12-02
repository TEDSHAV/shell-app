import { redirect } from "next/navigation";
import { isTedMember } from "@/actions/ted";
import { load_plan_workspace } from "@/features/planificacion/actions/list-plan";
import { load_cubrir_workspace } from "@/features/planificacion/actions/objetivo-actions";
import { EstructuraWorkspace } from "@/features/planificacion/components/estructura-workspace";
import { parse_plan_month } from "@/features/planificacion/lib/plan-month";

export const dynamic = "force-dynamic";

export default async function TedEstructuraPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const allowed = await isTedMember();
  if (!allowed) redirect("/dashboard");
  const params = await searchParams;
  const mes = parse_plan_month(params.mes);
  const [plan, cubrir] = await Promise.all([
    load_plan_workspace(),
    load_cubrir_workspace(mes, { unpublished_objetivos: "hide" }),
  ]);
  if (!plan.ok) {
    return (
      <div className="px-6 pb-6 pt-4">
        <p className="text-sm text-red-600">{plan.error}</p>
      </div>
    );
  }
  if (!cubrir.ok) {
    return (
      <div className="px-6 pb-6 pt-4">
        <p className="text-sm text-red-600">{cubrir.error}</p>
      </div>
    );
  }

  return (
    <div className="px-6 pb-6 pt-4">
      <EstructuraWorkspace
        apps={plan.data.apps}
        usuarios={plan.data.usuarios}
        cubrir={cubrir.data}
      />
    </div>
  );
}
