import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getGestionRequisiciones,
  isRequisicionesAdmin,
  getOsiNumbersForLookup,
} from "@/actions/requisiciones";
import { getRequisicionAccess } from "@/actions/requisiciones-access-context";
import { puede_ver_trazabilidad } from "@/features/requisiciones/actions/req-trazabilidad";
import { is_requisicion_manual_tester } from "@/lib/requisiciones-dept-context";
import { createAdminClient } from "@/lib/supabase/server";
import RequisicionesTable from "../components/RequisicionesTable";

export const metadata = {
  title: "Gestión de Requisiciones | PRISMA",
};

/** Las que esperan sello de líder o coordinador: la lista de Gestión no las incluye hasta que lo reciban. */
async function contar_en_sellos(): Promise<number> {
  try {
    const admin = await createAdminClient();
    const { count } = await admin
      .from("requisiciones")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .or("lider_estatus.eq.pendiente,coordinador_estatus.eq.pendiente");
    return count ?? 0;
  } catch {
    return 0;
  }
}

export default async function GestionRequisicionesPage() {
  const isAdminView = await isRequisicionesAdmin();
  if (!isAdminView) {
    redirect("/requisiciones");
  }

  const [records, osiPairs, access, enSellos, ve_trazabilidad] = await Promise.all([
    getGestionRequisiciones(),
    getOsiNumbersForLookup(),
    getRequisicionAccess(),
    contar_en_sellos(),
    puede_ver_trazabilidad(),
  ]);

  const osiLookup = new Map<number, string>();
  (osiPairs || []).forEach(({ id_osi, nro_osi }) => {
    if (id_osi && nro_osi) {
      osiLookup.set(id_osi, nro_osi);
    }
  });

  return (
    <div className="p-4 sm:p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Gestión de Requisiciones
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Listado de todas las requisiciones recibidas por Administración.
          {ve_trazabilidad ? (
            <>
              {" "}
              <Link href="/requisiciones/trazabilidad" className="font-medium text-blue-700 underline">
                Ver trazabilidad del dinero
              </Link>
            </>
          ) : null}
        </p>
      </div>

      <div className="flex items-center gap-2 border-b border-gray-200 mb-6">
        <Link
          href="/requisiciones"
          className="px-4 py-2.5 text-sm font-medium text-gray-500 hover:text-gray-700 hover:border-gray-300 border-b-2 border-transparent -mb-px transition-colors"
        >
          Mis Requisiciones
        </Link>
        <Link
          href="/requisiciones/gestion"
          className="px-4 py-2.5 text-sm font-semibold border-b-2 border-blue-600 text-blue-600 -mb-px"
        >
          Gestión de Requisiciones
        </Link>
      </div>

      <RequisicionesTable
        records={records || []}
        isAdminView
        listMode="gestion"
        osiLookup={osiLookup}
        enSellos={
          is_requisicion_manual_tester(access.roles_by_app) ? 0 : enSellos
        }
      />
    </div>
  );
}
