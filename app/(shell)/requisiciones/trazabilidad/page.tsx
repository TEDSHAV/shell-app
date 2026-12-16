import Link from "next/link";
import { redirect } from "next/navigation";

import { puede_ver_trazabilidad, cargar_trazabilidad_requisiciones } from "@/features/requisiciones/actions/req-trazabilidad";
import { ReqTrazabilidadScreen } from "@/features/requisiciones/components/req-trazabilidad-screen";

export const metadata = {
  title: "Trazabilidad del dinero | PRISMA",
};

import type { ModoCarpeta } from "@/features/requisiciones/lib/req-trazabilidad";

const MODOS_VALIDOS = new Set<ModoCarpeta>(["trato", "presupuesto", "ecc", "osi", "requisicion"]);

export default async function TrazabilidadRequisicionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await puede_ver_trazabilidad())) redirect("/requisiciones");

  const [params, data] = await Promise.all([
    searchParams,
    cargar_trazabilidad_requisiciones(),
  ]);
  const rawModo = typeof params.modo === "string" ? params.modo.toLowerCase() : "";
  const initialModo: ModoCarpeta = MODOS_VALIDOS.has(rawModo as ModoCarpeta)
    ? (rawModo as ModoCarpeta)
    : "ecc";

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
          Cada carpeta compara la ECC, la OSI y la requisición. El nivel se ve en
          las tres y, al final, cómo quedó.
        </p>
      </div>
      <ReqTrazabilidadScreen data={data} initialModo={initialModo} />
    </div>
  );
}
