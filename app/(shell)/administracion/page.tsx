import { InicioAdministracionFrame } from "@/features/administracion/components/inicio-administracion-frame";

/** Inicio de Administración. Sigue siendo esta app: Compras y Facturación quedan en el sidebar. */
export default function AdministracionDashboardPage() {
  return (
    <div className="h-full min-h-0">
      <InicioAdministracionFrame />
    </div>
  );
}
