import type { ReactNode } from "react";
import { Calculator, FileText, ReceiptText, Wrench } from "lucide-react";

const ICONO = {
  ppto: ReceiptText,
  ecc: Calculator,
  osi: Wrench,
  req: FileText,
} as const;

/** Tarjeta de documento, del mismo tamaño que las de Archivos en Negocios. */
export function ArchivoDoc({
  tipo,
  codigo,
  monto,
  linea,
  href,
  tono = "border-slate-200 bg-white",
}: {
  tipo: string;
  codigo: string;
  monto: string | null;
  linea: string;
  href: string | null;
  tono?: string;
}) {
  const Icon = ICONO[tipo === "Presupuesto" ? "ppto" : tipo === "ECC" ? "ecc" : tipo === "OSI" ? "osi" : "req"];
  const cuerpo = (
    <>
      <div className="flex items-start justify-between">
        <span className="rounded-md border border-slate-200 bg-slate-50 p-1.5">
          <Icon className="h-4 w-4 text-slate-600" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-[9px] font-bold uppercase tracking-wide text-slate-500">{tipo}</p>
      <p className="font-mono text-sm font-bold leading-tight text-slate-900">{codigo}</p>
      <p className="mt-1 text-xs font-semibold tabular-nums text-emerald-800">{monto || "—"}</p>
      <p className="mt-auto line-clamp-2 text-[10px] leading-snug text-slate-600">{linea}</p>
    </>
  );
  const clase = `flex h-[168px] w-[148px] shrink-0 flex-col rounded-lg border p-2.5 shadow-sm ${tono}`;
  if (!href) return <div className={clase}>{cuerpo}</div>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${clase} hover:border-sky-400 hover:shadow-md`}>
      {cuerpo}
    </a>
  );
}

export function Flecha() {
  return <span className="px-0.5 text-lg text-slate-300" aria-hidden>→</span>;
}

export function Marco({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-1 overflow-x-auto pb-1">{children}</div>;
}
