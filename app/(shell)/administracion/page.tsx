import { redirect } from "next/navigation";

/** El inicio vive en la app de Administración (presupuesto mensual). */
export default function AdministracionDashboardPage() {
  redirect("/presupuesto-mensual");
}
