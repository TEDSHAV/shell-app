import Link from "next/link";
import { redirect } from "next/navigation";

import { isRequisicionesAdmin } from "@/actions/requisiciones";
import { cargar_trazabilidad_requisiciones } from "@/features/requisiciones/actions/req-trazabilidad";
import { ReqTrazabilidadScreen } from "@/features/requisiciones/components/req-trazabilidad-screen";

export const metadata = {
  title: "Trazabilidad del dinero | PRISMA",
};

export default async function TrazabilidadRequisicionesPage() {
  const isAdmin = await isRequisicionesAdmin();
  if (!isAdmin) redirect("/requisiciones");

  const data = await cargar_trazabilidad_requisiciones();

  return (
    <div className="p-4 sm:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Link href="/requisiciones/gestion" className="hover:underline">
            Gestión
          </Link>
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">Trazabilidad del dinero</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-600">
          De la ECC y el presupuesto a la OSI y a cada requisición de curso o
          servicio. El nivel queda registrado; el último nivel (N0) se cuenta
          aquí, sin aprobación.
        </p>
      </div>
      <ReqTrazabilidadScreen data={data} />
    </div>
  );
}
