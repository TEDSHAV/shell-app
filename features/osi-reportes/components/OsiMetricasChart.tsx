"use client";

import type { AlcanceReporte, PeriodoBucketResumen } from "../types";

type Props = {
  periodos: PeriodoBucketResumen[];
  scope: AlcanceReporte;
  animKey: string;
};

export function OsiMetricasChart({ periodos, scope, animKey }: Props) {
  if (periodos.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-500 shadow-sm">
        Sin períodos disponibles en el rango seleccionado.
      </section>
    );
  }

  const W = Math.max(960, periodos.length * 100);
  const H = 265;
  const pL = 44;
  const pR = 20;
  const pT = 38;
  const pB = 46;
  const pw = W - pL - pR;
  const ph = H - pT - pB;
  const step = pw / periodos.length;
  const bw = Math.min(40, step * 0.3);

  if (scope === "all") {
    const maxVal = Math.max(
      ...periodos.map((m) =>
        Math.max(
          m.capEmitidasEfectivas,
          m.capEjecutadasEfectivas,
          m.stEmitidas,
          m.stEjecutadas,
        ),
      ),
      10,
    );
    const maxY = Math.ceil(maxVal / 5) * 5;
    const y = (v: number) => pT + ph - (v / maxY) * ph;

    return (
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              OSIs por Período: Capacitación vs. Servicios Técnicos
            </h2>
            <p className="text-xs text-slate-500">
              Cada barra muestra las emitidas (contorno claro) y las ejecutadas (relleno sólido) · formato{" "}
              <strong>Ejec / Emit</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm border border-violet-500 bg-violet-100" />
              CAP Emitidas
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm bg-violet-600" />
              CAP Ejecutadas
            </span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm border border-sky-500 bg-sky-100" />
              ST Emitidas
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm bg-sky-600" />
              ST Ejecutadas
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <svg
            key={animKey}
            viewBox={`0 0 ${W} ${H}`}
            className="h-64 w-full min-w-[540px]"
            role="img"
            aria-label="Gráfica de OSIs emitidas y ejecutadas por período"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = Math.round(maxY * t);
              const yy = y(maxY * t);
              return (
                <g key={t}>
                  <line x1={pL} y1={yy} x2={W - pR} y2={yy} stroke="#e2e8f0" strokeDasharray="3 3" />
                  <text x={pL - 8} y={yy + 4} textAnchor="end" fill="#64748b" fontSize="11">
                    {val}
                  </text>
                </g>
              );
            })}

            {periodos.map((m, i) => {
              const cx = pL + step * i + step / 2;
              const capO = m.capEmitidasEfectivas;
              const capE = m.capEjecutadasEfectivas;
              const stO = m.stEmitidas;
              const stE = m.stEjecutadas;
              const totO = capO + stO;
              const totE = capE + stE;
              const xCap = cx - bw - 5;
              const xSt = cx + 5;
              const capTop = Math.max(capO, capE);
              const stTop = Math.max(stO, stE);
              const hCapO = capO > 0 ? Math.max(4, (capO / maxY) * ph) : 2;
              const hCapE = capE > 0 ? Math.max(3, (capE / maxY) * ph) : 0;
              const hStO = stO > 0 ? Math.max(4, (stO / maxY) * ph) : 2;
              const hStE = stE > 0 ? Math.max(3, (stE / maxY) * ph) : 0;
              const d1 = `${i * 40}ms`;
              const d2 = `${i * 40 + 55}ms`;

              return (
                <g key={m.key}>
                  <rect x={cx - 56} y={6} width={112} height={19} rx={9.5} fill="#f1f5f9" stroke="#e2e8f0" />
                  <text x={cx} y={19} textAnchor="middle" fill="#334155" fontSize="10.5" fontWeight="700">
                    Total {totO} · Ejec {totE}
                  </text>

                  <rect
                    className="osi-svg-bar"
                    style={{ animationDelay: d1 }}
                    x={xCap}
                    y={y(capO)}
                    width={bw}
                    height={hCapO}
                    rx={5}
                    fill="#ede9fe"
                    stroke="#8b5cf6"
                    strokeWidth={1.5}
                  >
                    <title>{`${m.label} · CAP Emitidas (efec.): ${capO} (brutas: ${m.capEmitidasBrutas}) · Ejecutadas: ${capE}`}</title>
                  </rect>
                  {hCapE > 0 && (
                    <rect
                      className="osi-svg-bar"
                      style={{ animationDelay: d2 }}
                      x={xCap}
                      y={y(capE)}
                      width={bw}
                      height={hCapE}
                      rx={4}
                      fill="#7c3aed"
                    >
                      <title>{`${m.label} · CAP Ejecutadas (efec.): ${capE}`}</title>
                    </rect>
                  )}
                  <text x={xCap + bw / 2} y={y(capTop) - 6} textAnchor="middle" fill="#5b21b6" fontSize="11" fontWeight="700">
                    {capE}/{capO}
                  </text>
                  <text x={xCap + bw / 2} y={H - 27} textAnchor="middle" fill="#7c3aed" fontSize="10" fontWeight="700">
                    CAP
                  </text>

                  <rect
                    className="osi-svg-bar"
                    style={{ animationDelay: d1 }}
                    x={xSt}
                    y={y(stO)}
                    width={bw}
                    height={hStO}
                    rx={5}
                    fill="#e0f2fe"
                    stroke="#0ea5e9"
                    strokeWidth={1.5}
                  >
                    <title>{`${m.label} · ST Emitidas: ${stO} · Ejecutadas: ${stE}`}</title>
                  </rect>
                  {hStE > 0 && (
                    <rect
                      className="osi-svg-bar"
                      style={{ animationDelay: d2 }}
                      x={xSt}
                      y={y(stE)}
                      width={bw}
                      height={hStE}
                      rx={4}
                      fill="#0284c7"
                    >
                      <title>{`${m.label} · ST Ejecutadas: ${stE}`}</title>
                    </rect>
                  )}
                  <text x={xSt + bw / 2} y={y(stTop) - 6} textAnchor="middle" fill="#075985" fontSize="11" fontWeight="700">
                    {stE}/{stO}
                  </text>
                  <text x={xSt + bw / 2} y={H - 27} textAnchor="middle" fill="#0284c7" fontSize="10" fontWeight="700">
                    ST
                  </text>

                  <text x={cx} y={H - 8} textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="700">
                    {m.short}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>
    );
  }

  const isCap = scope === "cap";
  const emit = periodos.map((m) => (isCap ? m.capEmitidasEfectivas : m.stEmitidas));
  const exec = periodos.map((m) => (isCap ? m.capEjecutadasEfectivas : m.stEjecutadas));
  const maxY = Math.ceil(Math.max(...emit, ...exec, 10) / 5) * 5;
  const y = (v: number) => pT + ph - (v / maxY) * ph;
  const cEmit = isCap ? "#8b5cf6" : "#0ea5e9";

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            OSIs {isCap ? "Capacitación" : "Servicios Técnicos"}: Emitidas vs. Ejecutadas
          </h2>
          <p className="text-xs text-slate-500">
            Comparativa por período en la misma unidad (OSIs{isCap ? " efectivas agrupadas" : ""})
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: cEmit }} />
            Emitidas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Ejecutadas
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg key={animKey} viewBox={`0 0 ${W} ${H}`} className="h-64 w-full min-w-[540px]">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const yy = y(maxY * t);
            return (
              <g key={t}>
                <line x1={pL} y1={yy} x2={W - pR} y2={yy} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={pL - 8} y={yy + 4} textAnchor="end" fill="#64748b" fontSize="11">
                  {Math.round(maxY * t)}
                </text>
              </g>
            );
          })}

          {periodos.map((m, i) => {
            const cx = pL + step * i + step / 2;
            const d1 = `${i * 40}ms`;
            const d2 = `${i * 40 + 55}ms`;
            return (
              <g key={m.key}>
                <rect
                  className="osi-svg-bar"
                  style={{ animationDelay: d1 }}
                  x={cx - bw - 3}
                  y={y(emit[i])}
                  width={bw}
                  height={Math.max(2, ph - (y(emit[i]) - pT))}
                  rx={4}
                  fill={cEmit}
                >
                  <title>{`${m.label} · Emitidas: ${emit[i]}`}</title>
                </rect>
                <text x={cx - bw / 2 - 3} y={y(emit[i]) - 6} textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="700">
                  {emit[i]}
                </text>
                <rect
                  className="osi-svg-bar"
                  style={{ animationDelay: d2 }}
                  x={cx + 3}
                  y={y(exec[i])}
                  width={bw}
                  height={Math.max(2, ph - (y(exec[i]) - pT))}
                  rx={4}
                  fill="#10b981"
                >
                  <title>{`${m.label} · Ejecutadas: ${exec[i]}`}</title>
                </rect>
                <text x={cx + bw / 2 + 3} y={y(exec[i]) - 6} textAnchor="middle" fill="#047857" fontSize="11" fontWeight="700">
                  {exec[i]}
                </text>
                <text x={cx} y={H - 14} textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="700">
                  {m.short}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
