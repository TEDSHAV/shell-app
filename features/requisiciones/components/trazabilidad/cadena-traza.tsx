import type { EccTrazaVista, OsiTrazaVista } from "@/features/requisiciones/actions/req-trazabilidad";
import type { ReqTraza } from "@/features/requisiciones/lib/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

import { ArchivoDoc, Flecha } from "./archivo-doc";
import { usd } from "./formato";

type Pieza = {
  ecc: EccTrazaVista;
  osi: OsiTrazaVista;
  reqs: ReqTraza[];
};

type Doc = {
  clave: string;
  tipo: string;
  codigo: string;
  monto: string | null;
  linea: string;
  href: string | null;
  tono?: string;
};

function linea_req(req: ReqTraza, hermanas: number): string {
  const sesion = req.sesion ?? (hermanas > 1 ? "Sin sesión" : null);
  const estado = req.cuenta_en_cierre ? NIVEL_SALUD_LABEL[req.nivel] : "Rechazada, no suma";
  return [req.solicitante, sesion, estado].filter(Boolean).join(" · ");
}

/** Trato → ECC → presupuesto → OSI → requisiciones, solo con lo que cabe en la carpeta. */
export function CadenaTraza({ piezas }: { piezas: Pieza[] }) {
  const tratos = new Map<string, Doc>();
  const eccs = new Map<string, Doc>();
  const presupuestos = new Map<string, Doc>();
  const osis = new Map<string, Doc>();
  const pedidos = new Map<number, { doc: Doc; nro: number }>();
  const hermanas = new Map<number, number>();

  for (const pieza of piezas) {
    hermanas.set(pieza.osi.id_osi, (hermanas.get(pieza.osi.id_osi) ?? 0) + pieza.reqs.length);
  }

  for (const pieza of piezas) {
    const { ecc, osi } = pieza;
    const trato = ecc.id_trato != null ? String(ecc.id_trato) : "sin";
    if (!tratos.has(trato)) {
      tratos.set(trato, {
        clave: trato,
        tipo: "Trato",
        codigo: ecc.id_trato != null ? `#${ecc.id_trato}` : "Sin trato",
        monto: null,
        linea: osi.empresa || "El trato de esta carpeta",
        href: null,
      });
    }

    const id_ecc = String(ecc.id_ecc ?? ecc.nro_ecc);
    if (!eccs.has(id_ecc)) {
      eccs.set(id_ecc, {
        clave: id_ecc,
        tipo: "ECC",
        codigo: `#${ecc.nro_ecc}`,
        monto: usd(ecc.total),
        linea: NIVEL_SALUD_LABEL[ecc.nivel],
        href: ecc.href_ecc,
      });
    }

    const id_ppto = ecc.id_presupuesto != null ? String(ecc.id_presupuesto) : "sin";
    if (!presupuestos.has(id_ppto)) {
      presupuestos.set(id_ppto, {
        clave: id_ppto,
        tipo: "Presupuesto",
        codigo: ecc.nro_presupuesto ? `#${ecc.nro_presupuesto}` : "Sin presupuesto",
        monto: ecc.total_presupuesto != null ? usd(ecc.total_presupuesto) : null,
        linea: `ECC ${ecc.nro_ecc}`,
        href: ecc.href_presupuesto,
      });
    }

    const id_osi = String(osi.id_osi);
    if (!osis.has(id_osi)) {
      osis.set(id_osi, {
        clave: id_osi,
        tipo: "OSI",
        codigo: `#${osi.nro_osi}`,
        monto: usd(osi.costo),
        linea: [osi.servicio, NIVEL_SALUD_LABEL[osi.nivel]].filter(Boolean).join(" · "),
        href: osi.href_osi,
      });
    }

    for (const req of pieza.reqs) {
      if (pedidos.has(req.id)) continue;
      pedidos.set(req.id, {
        nro: req.nro_sesion ?? 999,
        doc: {
          clave: String(req.id),
          tipo: "Requisición",
          codigo: `#${req.id}`,
          monto: usd(req.cost_req),
          linea: linea_req(req, hermanas.get(osi.id_osi) ?? 1),
          href: `/requisiciones/view/${req.id}`,
          tono: req.nivel === 0 ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white",
        },
      });
    }
  }

  const etapas = [
    [...tratos.values()],
    [...eccs.values()],
    [...presupuestos.values()],
    [...osis.values()],
    [...pedidos.values()]
      .sort((a, b) => a.nro - b.nro || Number(a.doc.clave) - Number(b.doc.clave))
      .map((item) => item.doc),
  ];

  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Armado · trato, ECC, presupuesto, OSI y requisición
      </p>
      <div className="flex items-start gap-1 overflow-x-auto pb-1">
        {etapas.map((etapa, index) => (
          <div key={etapa[0]?.tipo ?? index} className="flex items-start">
            {index > 0 ? (
              <span className="pt-16">
                <Flecha />
              </span>
            ) : null}
            <div className="flex max-h-[28rem] flex-col gap-2 overflow-y-auto pr-1">
              {etapa.map((doc) => (
                <ArchivoDoc
                  key={`${doc.tipo}-${doc.clave}`}
                  tipo={doc.tipo}
                  codigo={doc.codigo}
                  monto={doc.monto}
                  linea={doc.linea}
                  href={doc.href}
                  tono={doc.tono}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
