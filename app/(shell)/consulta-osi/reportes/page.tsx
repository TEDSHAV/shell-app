import { redirect } from "next/navigation";
import { canAccessConsultaOSI } from "@/actions/osi";
import { getOsiMetricasReport } from "@/features/osi-reportes/actions/osi-reportes-actions";
import { OsiMetricasClient } from "@/features/osi-reportes/components/OsiMetricasClient";

export const metadata = {
  title: "Métricas por OSI y Horas Dictadas | PRISMA",
};

export default async function OsiReportesPage() {
  const [canAccess, result] = await Promise.all([
    canAccessConsultaOSI(),
    getOsiMetricasReport(),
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

  return <OsiMetricasClient initialData={result.data} />;
}
