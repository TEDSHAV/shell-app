import type { NivelSalud } from "@/features/requisiciones/lib/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

export function usd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const amount = Number(value);
  return `$ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function nombre_nivel(nivel: NivelSalud): string {
  return NIVEL_SALUD_LABEL[nivel];
}

export function tono_nivel(nivel: NivelSalud): string {
  if (nivel === 3) return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (nivel === 2) return "border-amber-300 bg-amber-50 text-amber-950";
  if (nivel === 1) return "border-orange-300 bg-orange-50 text-orange-950";
  return "border-rose-300 bg-rose-50 text-rose-900";
}
