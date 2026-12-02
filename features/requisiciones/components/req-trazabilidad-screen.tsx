"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";

import type { TrazabilidadVista } from "@/features/requisiciones/actions/req-trazabilidad";
import type { NivelSalud } from "@/features/requisiciones/lib/req-trazabilidad";
import { NIVEL_SALUD_LABEL } from "@/lib/osi-nivel-salud";

function usd(value: number | null | undefined): string {
  const amount = Number(value ?? 0);
  return `$ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Enlace({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return <span className="font-semibold text-slate-900">{children}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-sky-700 underline decoration-sky-300 underline-offset-2"
    >
      {children}
    </a>
  );
}

const NIVELES: NivelSalud[] = [3, 2, 1, 0];

export function ReqTrazabilidadScreen({ data }: { data: TrazabilidadVista }) {
  const [solo_ultimo, setSoloUltimo] = useState(false);
  const tarjetas = useMemo(
    () => (solo_ultimo ? data.tarjetas.filter((tarjeta) => tarjeta.tiene_ultimo_nivel) : data.tarjetas),
    [data.tarjetas, solo_ultimo],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {NIVELES.map((nivel) => (
          <span
            key={nivel}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              nivel === 0 ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-700"
            }`}
          >
            {NIVEL_SALUD_LABEL[nivel]}: {data.conteo[nivel]}
          </span>
        ))}
        <button
          type="button"
          onClick={() => setSoloUltimo((prev) => !prev)}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            solo_ultimo ? "bg-rose-700 text-white" : "bg-white text-rose-800 ring-1 ring-rose-200"
          }`}
        >
          {solo_ultimo ? "Viendo último nivel" : "Solo último nivel"}
        </button>
        <Link href="/requisiciones/gestion" className="ml-auto text-sm text-slate-500 underline">
          Volver a gestión
        </Link>
      </div>

      {data.error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {data.error}
        </p>
      ) : null}

      {tarjetas.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600">
          No hay requisiciones de curso o servicio para mostrar.
        </p>
      ) : null}

      <div className="space-y-4">
        {tarjetas.map((tarjeta) => (
          <article
            key={tarjeta.id_ecc ?? `sin-${tarjeta.osis[0]?.id_osi ?? "x"}`}
            className="rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="flex flex-col gap-1 border-l-2 border-sky-200 pl-3">
              <p className="text-sm">
                <span className="mr-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">ECC</span>
                <Enlace href={tarjeta.href_ecc}>{tarjeta.nro_ecc}</Enlace>
                <span className="ml-3 text-xs text-slate-500">
                  Utilidad {tarjeta.utilidad == null ? "—" : usd(tarjeta.utilidad)}
                  {" · "}
                  Gasto admin. {tarjeta.gadmin == null ? "—" : usd(tarjeta.gadmin)}
                </span>
              </p>
              <p className="text-sm">
                <span className="mr-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">PPTO</span>
                <Enlace href={tarjeta.href_presupuesto}>
                  {tarjeta.nro_presupuesto || "Sin presupuesto"}
                </Enlace>
              </p>
              <div className="mt-2 space-y-3 border-l border-slate-200 pl-3">
                {tarjeta.osis.map((osi) => (
                  <div key={osi.id_osi}>
                    <p className="text-sm">
                      <span className="mr-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">OSI</span>
                      <Enlace href={osi.href_osi}>{osi.nro_osi}</Enlace>
                      <span className="ml-3 text-xs text-slate-500">
                        Extra vivo {usd(osi.cierre.extra)}
                      </span>
                    </p>
                    <ul className="mt-1 space-y-2">
                      {osi.reqs.map((req) => (
                        <li key={req.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">REQ</span>
                            <Link href={`/requisiciones/view/${req.id}`} className="font-semibold text-sky-700 underline">
                              {req.id}
                            </Link>
                            <span className="text-slate-700">{req.solicitante}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                req.nivel === 0 ? "bg-rose-100 text-rose-800" : "bg-white text-slate-600"
                              }`}
                            >
                              {NIVEL_SALUD_LABEL[req.nivel]}
                            </span>
                            <span className="text-xs uppercase text-slate-400">{req.estatus_admin}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            Jornada {usd(req.cost_osi)} · Pedido {usd(req.cost_req)} · Extra {usd(req.extra)}
                            {" · "}utilidad {usd(req.from_pool)}
                            {" · "}diferencial {usd(req.from_colchon)}
                            {" · "}gasto admin. {usd(req.from_gadmin)}
                            {" · "}pérdida {usd(req.perdida)}
                          </p>
                          {req.justificacion ? (
                            <p className="mt-1 text-xs text-slate-500">Nota: {req.justificacion}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <p className="pt-1 text-xs text-slate-600">
                Cierre de esta ECC: extra {usd(tarjeta.cierre.extra)}
                {" · "}de la utilidad {usd(tarjeta.cierre.desde_utilidad)}
                {" · "}del diferencial {usd(tarjeta.cierre.desde_diferencial)}
                {" · "}del gasto admin. {usd(tarjeta.cierre.desde_gadmin)}
                {" · "}en pérdida {usd(tarjeta.cierre.perdida)}
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
