import Link from "next/link";
import { redirect } from "next/navigation";

import { puede_ver_trazabilidad, cargar_trazabilidad_requisiciones } from "@/features/requisiciones/actions/req-trazabilidad";
import { ReqTrazabilidadScreen } from "@/features/requisiciones/components/req-trazabilidad-screen";

export const metadata = {
  title: "Trazabilidad del dinero | PRISMA",
};

export default async function TrazabilidadRequisicionesPage() {
  if (!(await puede_ver_trazabilidad())) redirect("/requisiciones");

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
          Cada carpeta es una ECC. Ábrela: arriba está su total, adentro cada
          OSI se compara con esa ECC y al final está la requisición.
        </p>
      </div>
      <ReqTrazabilidadScreen data={data} />
    </div>
  );
}
