"use client";

import { useMemo } from "react";
import { buildFrameUrl } from "@/lib/frame-url";

/** El inicio de la app, dentro de Administración. No cambia de app en el Shell. */
export function InicioAdministracionFrame() {
  const src = useMemo(() => buildFrameUrl("presupuesto-mensual"), []);
  return (
    <iframe
      src={src}
      title="Inicio de Administración"
      className="absolute inset-0 h-full w-full border-0 bg-[#F4F6F8]"
    />
  );
}
