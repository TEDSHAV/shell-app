import { AumentoCostosDesglose } from "@/features/requisiciones/components/aumento-costos-desglose";
import { etiqueta_estado_costo } from "@/lib/osi-nivel-salud";

type Analisis = {
  extra?: number | null;
  level?: number | null;
  escala?: string | null;
  needs_approval?: boolean | null;
  needs_justification?: boolean | null;
  from_pool?: number | null;
  from_colchon?: number | null;
  from_gadmin?: number | null;
  perdida?: number | null;
};

/** Nivel de la externa, visible para quien abre el detalle. No pide sello. */
export function ReqNivelRegistrado({
  analisis,
  justificacion,
}: {
  analisis: Analisis | null | undefined;
  justificacion?: string | null;
}) {
  if (!analisis) return null;
  const extra = Number(analisis.extra ?? 0);
  const tiene_nivel = analisis.level != null || analisis.needs_approval === true;
  if (!tiene_nivel && extra <= 0) return null;

  return (
    <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Nivel registrado
      </p>
      <p className="mt-1 font-medium text-slate-900">
        {etiqueta_estado_costo(analisis)}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">
        Este nivel queda en el registro. La requisición sigue a Administración
        sin esperar un sello.
      </p>
      <div className="mt-2">
        <AumentoCostosDesglose analisis={analisis} />
      </div>
      {justificacion ? (
        <p className="mt-2 text-xs text-slate-700">Nota: {justificacion}</p>
      ) : null}
    </div>
  );
}
