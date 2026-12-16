import { redirect } from "next/navigation";
import { canAccessConsultaOSI } from "@/actions/osi";
import { getOsiPendientesControl } from "@/features/osi-reportes/actions/osi-reportes-actions";
import { OsiPendientesClient } from "@/features/osi-reportes/components/OsiPendientesClient";

export const metadata = {
  title: "Pendientes y Control de OSIs | PRISMA",
};

export default async function OsiPendientesControlPage() {
  const [canAccess, result] = await Promise.all([
    canAccessConsultaOSI(),
    getOsiPendientesControl(),
  ]);

  if (!canAccess) redirect("/dashboard");

  if (!result.ok) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {result.error}
        </p>
      </div>
    );
  }

  return <OsiPendientesClient data={result.data} />;
}
