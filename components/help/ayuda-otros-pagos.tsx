"use client";

export type FichaAyuda = {
  id: number;
  titulo: string;
  grupo: string;
  cuando: string;
  efecto: string;
  partes: string;
};

/** Lo que la pantalla de Otros pagos manda desde la base, para leerlo en el centro de ayuda. */
export function AyudaOtrosPagos(props: { fichas: FichaAyuda[] | null }) {
  if (!props.fichas) {
    return <p className="rounded-lg border border-dashed bg-muted/30 p-4 text-center text-sm text-muted-foreground">Cargando la ayuda de esta pantalla.</p>;
  }
  if (props.fichas.length === 0) {
    return <p className="rounded-lg border border-dashed bg-muted/30 p-4 text-center text-sm text-muted-foreground">No hay conceptos configurados para pagarse fuera del recibo.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {props.fichas.map((f) => (
        <li key={f.id} className="rounded-xl border bg-card p-3.5 shadow-sm">
          <p className="text-sm font-semibold text-foreground">{f.titulo}</p>
          {f.grupo ? <p className="mt-1 text-xs font-medium text-primary">{f.grupo}</p> : null}
          {f.cuando ? <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.cuando}</p> : <p className="mt-2 text-sm text-amber-700">Falta el texto de esta regla en la configuración.</p>}
          {f.partes ? <p className="mt-1 text-xs text-muted-foreground">En partes: {f.partes}.</p> : null}
          {f.efecto ? <p className="mt-2 text-sm leading-relaxed text-foreground">{f.efecto}</p> : null}
        </li>
      ))}
    </ul>
  );
}
