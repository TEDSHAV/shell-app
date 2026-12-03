"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  asignar_sesion_requisicion,
  listar_sesiones_de_osi,
  type SesionOsiOpcion,
} from "@/actions/requisiciones-sesion";

function etiqueta(sesion: SesionOsiOpcion): string {
  const nro = sesion.nro_sesion ?? sesion.id;
  const dia = sesion.fecha ? sesion.fecha.slice(0, 10) : "";
  return dia ? `Sesión #${nro} — ${dia}` : `Sesión #${nro}`;
}

/** Muestra la sesión. Si no tiene, Administración puede asignarla una sola vez. */
export function ReqSesionCampo({
  requisicionId,
  idOsi,
  idSesion,
  puedeAsignar,
}: {
  requisicionId: number;
  idOsi: number | null;
  idSesion: number | null;
  puedeAsignar: boolean;
}) {
  const router = useRouter();
  const [sesiones, setSesiones] = useState<SesionOsiOpcion[]>([]);
  const [elegida, setElegida] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!idOsi) return;
    let vivo = true;
    void listar_sesiones_de_osi(idOsi).then((rows) => {
      if (vivo) setSesiones(rows);
    });
    return () => {
      vivo = false;
    };
  }, [idOsi]);

  if (!idOsi) return null;

  const actual = idSesion ? sesiones.find((row) => row.id === idSesion) : undefined;
  const texto = idSesion
    ? actual
      ? etiqueta(actual)
      : `Sesión #${idSesion}`
    : "Sin sesión";

  const guardar = async () => {
    const id = Number(elegida);
    if (!id) return;
    setPending(true);
    try {
      await asignar_sesion_requisicion(requisicionId, id);
      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo asignar la sesión");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid grid-cols-12 border-b border-gray-300">
      <div className="col-span-3 p-3 border-r border-gray-300 bg-gray-50 flex items-center font-bold text-sm">
        Sesión:
      </div>
      <div className="col-span-9 p-3 flex items-center gap-2 font-medium text-sm">
        {idSesion ? (
          texto
        ) : puedeAsignar && sesiones.length > 0 ? (
          <>
            <select
              value={elegida}
              onChange={(e) => setElegida(e.target.value)}
              disabled={pending}
              className="h-8 min-w-0 flex-1 rounded border border-gray-300 px-2 text-sm"
              aria-label="Sesión de la OSI"
            >
              <option value="">Sin sesión</option>
              {sesiones.map((row) => (
                <option key={row.id} value={row.id}>
                  {etiqueta(row)}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 shrink-0"
              title="Asignar sesión"
              aria-label="Asignar sesión"
              disabled={pending || !elegida}
              onClick={() => void guardar()}
            >
              <Save className="h-3.5 w-3.5" />
            </Button>
          </>
        ) : (
          <span className="text-amber-800">{texto}</span>
        )}
      </div>
    </div>
  );
}
