"use client";

import "./osi-reportes-styles.css";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  BarChart3,
  Calendar,
  Download,
  Filter,
  Loader2,
  Settings,
} from "lucide-react";
import { getOsiMetricasReport } from "../actions/osi-reportes-actions";
import { generarExcelReporteOsis } from "../lib/export-osi-report-xlsx";
import { OsiMetricasChart } from "./OsiMetricasChart";
import type {
  AlcanceReporte,
  OsiMetricasPayload,
  PeriodicidadReporte,
  SemaforoCounts,
  SemaforoKey,
} from "../types";

const SEM_ITEMS: Array<{
  key: SemaforoKey;
  bar: string;
  dot: string;
  pill: string;
}> = [
  { key: "Ejecutado", bar: "#10b981", dot: "bg-emerald-500", pill: "bg-emerald-100 text-emerald-800" },
  { key: "En Proceso", bar: "#0ea5e9", dot: "bg-sky-500", pill: "bg-sky-100 text-sky-800" },
  { key: "Pendiente", bar: "#f59e0b", dot: "bg-amber-500", pill: "bg-amber-100 text-amber-900" },
  { key: "Reagendado", bar: "#8b5cf6", dot: "bg-violet-500", pill: "bg-violet-100 text-violet-800" },
  { key: "No Ejecutada", bar: "#f43f5e", dot: "bg-rose-500", pill: "bg-rose-100 text-rose-800" },
];

const MESES_OPCIONES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function AnimatedNumber({
  value,
  suffix = "",
  decimals = 0,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;
    if (Math.abs(to - from) < 0.01) {
      setDisplay(to);
      return;
    }
    let raf = 0;
    const dur = 400;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (to - from) * ease);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : String(Math.round(display));
  return (
    <>
      {formatted}
      {suffix}
    </>
  );
}

function monthRangeToDates(
  year: number,
  fromMonth: number,
  toMonth: number,
): { desde: string; hasta: string } {
  const m1 = Math.min(fromMonth, toMonth);
  const m2 = Math.max(fromMonth, toMonth);
  const desde = `${year}-${String(m1).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, m2, 0)).getUTCDate();
  const hasta = `${year}-${String(m2).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { desde, hasta };
}

function formatPct(ejec: number, emit: number): string {
  if (emit <= 0) return ejec > 0 ? "—" : "0%";
  return `${Math.round((ejec / emit) * 100)}%`;
}

function SemaforoBar({
  counts,
  isActive,
}: {
  counts: SemaforoCounts;
  isActive: boolean;
}) {
  const tot = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const noExec =
    counts["En Proceso"] + counts.Pendiente + counts.Reagendado + counts["No Ejecutada"];

  return (
    <div className="space-y-1.5">
      <div
        className={`flex w-full overflow-hidden rounded-full bg-slate-100 ${
          isActive ? "h-3" : "h-2"
        }`}
      >
        {SEM_ITEMS.map((s) => (
          <div
            key={s.key}
            className="osi-bar-fill"
            style={{ width: `${(counts[s.key] / tot) * 100}%`, background: s.bar }}
            title={`${s.key}: ${counts[s.key]}`}
          />
        ))}
      </div>
      {isActive ? (
        <div className="osi-anim-reveal flex flex-wrap gap-1.5 pt-0.5">
          {SEM_ITEMS.map((s) => (
            <span
              key={s.key}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${s.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
              {s.key}: <strong>{counts[s.key]}</strong>
            </span>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between pt-0.5 text-[11px] tabular-nums text-slate-500">
          <span className="font-semibold text-emerald-700">Ejec: {counts.Ejecutado}</span>
          <span>En curso / Pend: {noExec}</span>
        </div>
      )}
    </div>
  );
}

export function OsiMetricasClient({
  initialData,
}: {
  initialData: OsiMetricasPayload;
}) {
  const [data, setData] = useState<OsiMetricasPayload>(initialData);
  const [isPending, startTransition] = useTransition();
  const [exporting, setExporting] = useState(false);

  const [scope, setScope] = useState<AlcanceReporte>("all");
  const [topMode, setTopMode] = useState<AlcanceReporte>("all");
  const [openPanel, setOpenPanel] = useState<"" | "filtros" | "config">("");
  const [showBrutoDetalle, setShowBrutoDetalle] = useState(false);

  const initYear = Number(initialData.desde.slice(0, 4)) || 2026;
  const [year, setYear] = useState(initYear);
  const [fromMonth, setFromMonth] = useState(Number(initialData.desde.slice(5, 7)) || 1);
  const [toMonth, setToMonth] = useState(Number(initialData.hasta.slice(5, 7)) || 3);
  const [periodicidad, setPeriodicidad] = useState<PeriodicidadReporte>(
    initialData.periodicidad,
  );
  const [exactDesde, setExactDesde] = useState(initialData.desde);
  const [exactHasta, setExactHasta] = useState(initialData.hasta);

  const [empresa, setEmpresa] = useState("");
  const [ejecutivo, setEjecutivo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [empSearch, setEmpSearch] = useState("");

  // Meses colapsados por defecto
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(() => new Set());
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(() => new Set());
  const [scrollPct, setScrollPct] = useState(0);

  // Barra de progreso de scroll + Spotlight pointer delegation
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      setScrollPct(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
    };
    const onMove = (e: PointerEvent) => {
      const card = (e.target as HTMLElement | null)?.closest(".osi-spotlight") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointermove", onMove);
    };
  }, []);

  const fetchReport = (opts: {
    desde: string;
    hasta: string;
    periodicidad: PeriodicidadReporte;
    empresa: string;
    ejecutivo: string;
    busqueda: string;
  }) => {
    setExactDesde(opts.desde);
    setExactHasta(opts.hasta);
    startTransition(async () => {
      const res = await getOsiMetricasReport(opts);
      if (res.ok) setData(res.data);
    });
  };

  const handleMonthChange = (newYear: number, newFrom: number, newTo: number) => {
    const safeTo = newTo < newFrom ? newFrom : newTo;
    setYear(newYear);
    setFromMonth(newFrom);
    setToMonth(safeTo);
    const { desde, hasta } = monthRangeToDates(newYear, newFrom, safeTo);
    fetchReport({ desde, hasta, periodicidad, empresa, ejecutivo, busqueda });
  };

  const handlePeriodicidadChange = (p: PeriodicidadReporte) => {
    setPeriodicidad(p);
    fetchReport({ desde: exactDesde, hasta: exactHasta, periodicidad: p, empresa, ejecutivo, busqueda });
  };

  const handleApplyExactDates = (d: string, h: string) => {
    if (!d || !h || h < d) return;
    setExactDesde(d);
    setExactHasta(h);
    fetchReport({ desde: d, hasta: h, periodicidad, empresa, ejecutivo, busqueda });
  };

  const handleFilterChange = (next: {
    empresa?: string;
    ejecutivo?: string;
    busqueda?: string;
  }) => {
    const emp = next.empresa ?? empresa;
    const ejec = next.ejecutivo ?? ejecutivo;
    const q = next.busqueda ?? busqueda;
    setEmpresa(emp);
    setEjecutivo(ejec);
    setBusqueda(q);
    fetchReport({ desde: exactDesde, hasta: exactHasta, periodicidad, empresa: emp, ejecutivo: ejec, busqueda: q });
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const bytes = await generarExcelReporteOsis(data);
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `reporte-osis-${data.desde}_a_${data.hasta}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  // Totales agregados del rango activo
  const totals = useMemo(() => {
    const capEmit = data.periodos.reduce((a, p) => a + p.capEmitidasEfectivas, 0);
    const capEmitBrutas = data.periodos.reduce((a, p) => a + p.capEmitidasBrutas, 0);
    const capEjec = data.periodos.reduce((a, p) => a + p.capEjecutadasEfectivas, 0);
    const capHoras = Math.round(data.periodos.reduce((a, p) => a + p.capHorasDictadas, 0) * 10) / 10;
    const capBrutasH = Math.round(data.periodos.reduce((a, p) => a + p.capHorasSinAgrupar, 0) * 10) / 10;
    const stEmit = data.periodos.reduce((a, p) => a + p.stEmitidas, 0);
    const stEjec = data.periodos.reduce((a, p) => a + p.stEjecutadas, 0);
    const stCampo = Math.round(data.periodos.reduce((a, p) => a + p.stDiasCampo, 0) * 10) / 10;
    const stInforme = Math.round(data.periodos.reduce((a, p) => a + p.stDiasInforme, 0) * 10) / 10;

    const sumSem = (which: "all" | "cap" | "st"): SemaforoCounts => {
      const o: SemaforoCounts = {
        Ejecutado: 0,
        "En Proceso": 0,
        Pendiente: 0,
        Reagendado: 0,
        "No Ejecutada": 0,
      };
      for (const p of data.periodos) {
        for (const k of Object.keys(o) as SemaforoKey[]) {
          if (which === "all") o[k] += p.capSem[k] + p.stSem[k];
          else if (which === "cap") o[k] += p.capSem[k];
          else o[k] += p.stSem[k];
        }
      }
      return o;
    };

    return {
      capEmit,
      capEmitBrutas,
      capAgrupadas: Math.max(0, capEmitBrutas - capEmit),
      capEjec,
      capHoras,
      capBrutasH,
      capAhorroH: Math.max(0, Math.round((capBrutasH - capHoras) * 10) / 10),
      stEmit,
      stEjec,
      stCampo,
      stInforme,
      allSem: sumSem("all"),
      capSem: sumSem("cap"),
      stSem: sumSem("st"),
    };
  }, [data.periodos]);

  const empresasFiltradas = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    const list = data.empresas.filter(
      (e) => !q || e.nombre.toLowerCase().includes(q) || e.ejecutivo.toLowerCase().includes(q),
    );
    return [...list].sort((a, b) =>
      topMode === "cap"
        ? b.capTotal - a.capTotal
        : topMode === "st"
          ? b.stTotal - a.stTotal
          : b.total - a.total,
    );
  }, [data.empresas, empSearch, topMode]);

  const top5 = empresasFiltradas.slice(0, 5);
  const maxEmpTotal = Math.max(...empresasFiltradas.map((e) => e.total), 1);

  const activeFiltersCount = [empresa, ejecutivo, busqueda].filter(Boolean).length;
  const nPeriodos = Math.max(1, data.periodos.length);
  const totEmit = totals.capEmit + totals.stEmit;
  const totEjec = totals.capEjec + totals.stEjec;

  const toggleMonth = (k: string) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const toggleAll = (prefix: "cap-" | "st-") => {
    const keys = data.periodos.map((p) => prefix + p.key);
    const allOpen = keys.every((k) => expandedMonths.has(k));
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (allOpen) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };

  const toggleCourse = (id: string) => {
    setExpandedCourses((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rankBadges = [
    "bg-amber-100 text-amber-900 border-amber-300",
    "bg-slate-100 text-slate-700 border-slate-300",
    "bg-orange-100 text-orange-900 border-orange-300",
    "bg-sky-50 text-sky-800 border-sky-200",
    "bg-sky-50 text-sky-800 border-sky-200",
  ];
  const spotAccent =
    topMode === "cap" ? "osi-spot-cap" : topMode === "st" ? "osi-spot-st" : "osi-spot-sha";

  const animKey = `${scope}-${data.desde}-${data.hasta}-${data.periodicidad}`;

  return (
    <>
      <div className="osi-scroll-progress" style={{ width: `${scrollPct.toFixed(1)}%` }} />

      <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
        {/* Cabecera limpia y armónica (Maqueta A v7) */}
        <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Fila 1: Título + Botones Filtros, Configuración, Exportar Excel */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0c3f69] via-sky-700 to-sky-500 text-white shadow-sm">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
                  Métricas por OSI y Horas Dictadas
                </h1>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  Seguimiento operativo de Capacitación y Servicios Técnicos
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {isPending && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Actualizando...
                </span>
              )}
              <button
                type="button"
                onClick={() => setOpenPanel(openPanel === "filtros" ? "" : "filtros")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <span>Filtros</span>
                {activeFiltersCount > 0 && (
                  <span className="rounded-full bg-sky-100 px-1.5 text-[10px] font-bold text-sky-800">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setOpenPanel(openPanel === "config" ? "" : "config")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Settings className="h-3.5 w-3.5 text-slate-500" />
                <span>Configuración</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0c3f69] px-3.5 py-2 font-semibold text-white shadow-sm transition hover:bg-[#0a344f] active:scale-[0.98] disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Exportar Excel</span>
              </button>
            </div>
          </div>

          {/* Fila 2: Todo el control de tiempo alineado a la derecha */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/75 px-4 py-2.5 text-xs sm:px-5">
            <span className="hidden font-medium text-slate-500 sm:inline">
              {data.periodos.length} {data.periodos.length === 1 ? "período" : "períodos"} · Agrupación{" "}
              {periodicidad}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-[#0c3f69]" />
                Período
              </span>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm transition hover:border-slate-300">
                <select
                  aria-label="Año"
                  value={year}
                  onChange={(e) => handleMonthChange(Number(e.target.value), fromMonth, toMonth)}
                  className="cursor-pointer bg-transparent font-semibold text-slate-800 outline-none"
                >
                  {[2024, 2025, 2026, 2027].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <span className="text-slate-300">|</span>
                <span className="font-medium text-slate-400">De</span>
                <select
                  aria-label="Mes desde"
                  value={fromMonth}
                  onChange={(e) => handleMonthChange(year, Number(e.target.value), toMonth)}
                  className="cursor-pointer bg-transparent font-semibold text-slate-800 outline-none"
                >
                  {MESES_OPCIONES.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <span className="px-0.5 text-slate-300">→</span>
                <span className="font-medium text-slate-400">a</span>
                <select
                  aria-label="Mes hasta"
                  value={toMonth}
                  onChange={(e) => handleMonthChange(year, fromMonth, Number(e.target.value))}
                  className="cursor-pointer bg-transparent font-semibold text-slate-800 outline-none"
                >
                  {MESES_OPCIONES.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Drawer animado de Filtros */}
          <div className={`osi-drawer border-t border-slate-100 bg-white ${openPanel === "filtros" ? "open" : ""}`}>
            <div className="osi-drawer-inner">
              <div className="grid gap-3 px-4 py-3.5 text-xs sm:grid-cols-4 sm:px-5">
                <div>
                  <label className="mb-1 block font-medium text-slate-500">Empresa</label>
                  <select
                    value={empresa}
                    onChange={(e) => handleFilterChange({ empresa: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="">Todas las empresas</option>
                    {data.filtrosDisponibles.empresas.map((emp) => (
                      <option key={emp} value={emp}>
                        {emp}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-500">Ejecutivo</label>
                  <select
                    value={ejecutivo}
                    onChange={(e) => handleFilterChange({ ejecutivo: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="">Todos los ejecutivos</option>
                    {data.filtrosDisponibles.ejecutivos.map((ej) => (
                      <option key={ej} value={ej}>
                        {ej}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-500">Servicio / Curso</label>
                  <input
                    value={busqueda}
                    onChange={(e) => handleFilterChange({ busqueda: e.target.value })}
                    type="text"
                    placeholder="Buscar servicio o curso..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => handleFilterChange({ empresa: "", ejecutivo: "", busqueda: "" })}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    Limpiar filtros
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Drawer animado de Configuración */}
          <div className={`osi-drawer border-t border-slate-100 bg-white ${openPanel === "config" ? "open" : ""}`}>
            <div className="osi-drawer-inner">
              <div className="grid gap-3 px-4 py-3.5 text-xs sm:grid-cols-2 sm:px-5">
                <div>
                  <p className="mb-1.5 font-medium text-slate-500">Periodicidad de tablas</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(["semanal", "mensual", "trimestral", "anual"] as PeriodicidadReporte[]).map(
                      (p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => handlePeriodicidadChange(p)}
                          className={`rounded-md border px-2.5 py-1 capitalize transition ${
                            periodicidad === p
                              ? "border-sky-300 bg-sky-50 font-semibold text-sky-800"
                              : "border-slate-200 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {p}
                        </button>
                      ),
                    )}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 font-medium text-slate-500">Rango exacto de fechas</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={exactDesde}
                      onChange={(e) => handleApplyExactDates(e.target.value, exactHasta)}
                      className="rounded-md border border-slate-200 px-2 py-1"
                    />
                    <span>–</span>
                    <input
                      type="date"
                      value={exactHasta}
                      onChange={(e) => handleApplyExactDates(exactDesde, e.target.value)}
                      className="rounded-md border border-slate-200 px-2 py-1"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* 3 Tarjetas Clicables con expansión horizontal fluida (flex spring) + Spotlight */}
        <section className="osi-scope-deck">
          {/* Global */}
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`osi-scope-card osi-spotlight osi-spot-sha flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 text-left sm:p-5 ${
              scope === "all"
                ? "is-active border-[#0c3f69] bg-gradient-to-br from-white to-slate-50 shadow-sm ring-2 ring-[#0c3f69]/20"
                : "border-slate-200 bg-white/85 opacity-90 hover:border-slate-300 hover:bg-white hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-bold uppercase tracking-wider ${
                  scope === "all" ? "text-[#0c3f69]" : "text-slate-500"
                }`}
              >
                Resumen Global
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {Math.round((totEjec / (totEmit || 1)) * 100)}% ejec.
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-baseline gap-6">
                <div>
                  <p className={`${scope === "all" ? "text-3xl" : "text-2xl"} font-bold tabular-nums text-slate-900`}>
                    <AnimatedNumber value={totEmit} />
                  </p>
                  <p className="text-xs text-slate-500">OSIs efectivas</p>
                </div>
                <div>
                  <p className={`${scope === "all" ? "text-2xl" : "text-xl"} font-bold tabular-nums text-emerald-700`}>
                    <AnimatedNumber value={totEjec} />
                  </p>
                  <p className="text-xs text-slate-500">Ejecutadas</p>
                </div>
              </div>
              {scope === "all" && (
                <div className="osi-anim-reveal flex items-center gap-2">
                  <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-1.5 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-600">CAP</p>
                    <p className="text-base font-bold leading-tight tabular-nums text-violet-800">
                      <AnimatedNumber value={totals.capEmit} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-600">ST</p>
                    <p className="text-base font-bold leading-tight tabular-nums text-sky-800">
                      <AnimatedNumber value={totals.stEmit} />
                    </p>
                  </div>
                </div>
              )}
            </div>
            <SemaforoBar counts={totals.allSem} isActive={scope === "all"} />
          </button>

          {/* Capacitación */}
          <button
            type="button"
            onClick={() => setScope("cap")}
            className={`osi-scope-card osi-spotlight osi-spot-cap flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 text-left sm:p-5 ${
              scope === "cap"
                ? "is-active border-violet-600 bg-gradient-to-br from-white to-violet-50/40 shadow-sm ring-2 ring-violet-500/20"
                : "border-slate-200 bg-white/85 opacity-90 hover:border-violet-300 hover:bg-white hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
                Capacitación
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {Math.round((totals.capEjec / (totals.capEmit || 1)) * 100)}% ejec.
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-baseline gap-6">
                <div
                  title={`Total bruto: ${totals.capEmitBrutas} OSIs · ${totals.capAgrupadas} agrupadas en cursos abiertos`}
                >
                  <p className={`${scope === "cap" ? "text-3xl" : "text-2xl"} font-bold tabular-nums text-slate-900`}>
                    <AnimatedNumber value={totals.capEmit} />
                  </p>
                  <p className="text-xs text-slate-500">OSIs CAP (agrup.)</p>
                </div>
                <div>
                  <p className={`${scope === "cap" ? "text-2xl" : "text-xl"} font-bold tabular-nums text-violet-700`}>
                    <AnimatedNumber value={totals.capHoras} suffix=" h" decimals={totals.capHoras % 1 ? 1 : 0} />
                  </p>
                  <p className="text-xs text-slate-500">Horas dictadas</p>
                </div>
              </div>
              {scope === "cap" && (
                <div className="osi-anim-reveal rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                    Ahorro c. abierto
                  </p>
                  <p className="text-base font-bold leading-tight tabular-nums text-emerald-800">
                    <AnimatedNumber value={totals.capAhorroH} suffix=" h" decimals={totals.capAhorroH % 1 ? 1 : 0} />
                  </p>
                </div>
              )}
            </div>
            <SemaforoBar counts={totals.capSem} isActive={scope === "cap"} />
          </button>

          {/* Servicios Técnicos */}
          <button
            type="button"
            onClick={() => setScope("st")}
            className={`osi-scope-card osi-spotlight osi-spot-st flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 text-left sm:p-5 ${
              scope === "st"
                ? "is-active border-sky-600 bg-gradient-to-br from-white to-sky-50/40 shadow-sm ring-2 ring-sky-500/20"
                : "border-slate-200 bg-white/85 opacity-90 hover:border-sky-300 hover:bg-white hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-700">
                Servicios Técnicos
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {Math.round((totals.stEjec / (totals.stEmit || 1)) * 100)}% ejec.
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-baseline gap-6">
                <div>
                  <p className={`${scope === "st" ? "text-3xl" : "text-2xl"} font-bold tabular-nums text-slate-900`}>
                    <AnimatedNumber value={totals.stEmit} />
                  </p>
                  <p className="text-xs text-slate-500">OSIs ST</p>
                </div>
                <div>
                  <p className={`${scope === "st" ? "text-2xl" : "text-xl"} font-bold tabular-nums text-sky-700`}>
                    <AnimatedNumber value={totals.stCampo} suffix=" d" />
                  </p>
                  <p className="text-xs text-slate-500">Días campo</p>
                </div>
              </div>
              {scope === "st" && (
                <div className="osi-anim-reveal rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Días informe
                  </p>
                  <p className="text-base font-bold leading-tight tabular-nums text-slate-800">
                    <AnimatedNumber value={totals.stInforme} suffix=" d" />
                  </p>
                </div>
              )}
            </div>
            <SemaforoBar counts={totals.stSem} isActive={scope === "st"} />
          </button>
        </section>

        {/* Detalle a demanda de OSIs brutas vs agrupadas (solo si hay agrupadas) */}
        {totals.capAgrupadas > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200/80 bg-violet-50/40 px-4 py-2 text-xs text-violet-900">
            <span>
              Mostrando <strong>OSIs efectivas (ya agrupadas)</strong> por cursos abiertos.
              {showBrutoDetalle && (
                <span className="ml-2 text-slate-700">
                  Total bruto CAP: <strong>{totals.capEmitBrutas}</strong> · Agrupadas en cursos abiertos:{" "}
                  <strong>{totals.capAgrupadas}</strong> · Efectivas: <strong>{totals.capEmit}</strong>
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setShowBrutoDetalle((v) => !v)}
              className="font-semibold text-violet-700 hover:underline"
            >
              {showBrutoDetalle ? "Ocultar desglose bruto" : `Ver desglose bruto (+${totals.capAgrupadas} agrupadas)`}
            </button>
          </div>
        )}

        {/* KPIs Agrupados para CAP o ST */}
        {scope === "cap" && (
          <section className="grid gap-4 md:grid-cols-2">
            <div className="osi-spotlight osi-spot-cap osi-anim-reveal space-y-3 rounded-2xl border border-slate-200 border-l-4 border-l-violet-500 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
                OSIs y Agrupación de Cursos Abiertos
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-slate-500">OSIs efectivas</p>
                  <p className="text-2xl font-bold tabular-nums text-violet-800">
                    <AnimatedNumber value={totals.capEmit} />
                  </p>
                  <p className="text-xs font-medium text-emerald-700">{totals.capEjec} ejecutadas</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">OSIs brutas</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-700">
                    <AnimatedNumber value={totals.capEmitBrutas} />
                  </p>
                  <p className="text-xs text-slate-500">Sin agrupar</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Agrupadas</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-700">
                    <AnimatedNumber value={totals.capAgrupadas} />
                  </p>
                  <p className="text-xs text-slate-500">En cursos abiertos</p>
                </div>
              </div>
            </div>

            <div className="osi-spotlight osi-spot-em osi-anim-reveal space-y-3 rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Horas Dictadas (Capacitación)
                </p>
                <span className="text-xs font-semibold text-emerald-700">
                  Ahorro: {totals.capAhorroH} h
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-slate-500">Dictadas reales</p>
                  <p className="text-2xl font-bold tabular-nums text-emerald-700">
                    <AnimatedNumber value={totals.capHoras} suffix=" h" decimals={totals.capHoras % 1 ? 1 : 0} />
                  </p>
                  <p className="text-xs text-slate-500">Solo ejecutadas</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Sin agrupar</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-500">
                    <AnimatedNumber value={totals.capBrutasH} suffix=" h" decimals={totals.capBrutasH % 1 ? 1 : 0} />
                  </p>
                  <p className="text-xs text-slate-500">Suma bruta</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Promedio / período</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-900">
                    <AnimatedNumber value={totals.capHoras / nPeriodos} decimals={1} suffix=" h" />
                  </p>
                  <p className="text-xs text-slate-500">{nPeriodos} períodos</p>
                </div>
              </div>
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="osi-bar-fill h-full rounded-full bg-emerald-500"
                    style={{
                      width: `${Math.round((totals.capHoras / (totals.capBrutasH || 1)) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Las horas dictadas reales representan el{" "}
                  <strong>{Math.round((totals.capHoras / (totals.capBrutasH || 1)) * 100)}%</strong>{" "}
                  de las horas brutas sin agrupar.
                </p>
              </div>
            </div>
          </section>
        )}

        {scope === "st" && (
          <section className="grid gap-4 md:grid-cols-2">
            <div className="osi-spotlight osi-spot-st osi-anim-reveal space-y-2 rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                Volumen y Ejecución ST
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-slate-500">OSIs ST</p>
                  <p className="text-2xl font-bold tabular-nums">
                    <AnimatedNumber value={totals.stEmit} />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Ejecutadas</p>
                  <p className="text-2xl font-bold tabular-nums text-emerald-700">
                    <AnimatedNumber value={totals.stEjec} />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tasa Ejec.</p>
                  <p className="text-2xl font-bold tabular-nums text-sky-700">
                    <AnimatedNumber value={Math.round((totals.stEjec / (totals.stEmit || 1)) * 100)} suffix="%" />
                  </p>
                </div>
              </div>
            </div>

            <div className="osi-spotlight osi-spot-sha osi-anim-reveal space-y-2 rounded-2xl border border-slate-200 border-l-4 border-l-[#0c3f69] bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Carga Operativa ST
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-slate-500">Días de campo</p>
                  <p className="text-2xl font-bold tabular-nums text-sky-800">
                    <AnimatedNumber value={totals.stCampo} suffix=" d" />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Días de informe</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-800">
                    <AnimatedNumber value={totals.stInforme} suffix=" d" />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Prom. campo</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-700">
                    <AnimatedNumber value={totals.stCampo / nPeriodos} decimals={1} suffix=" d" />
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Gráfica única de barras a ancho completo */}
        <OsiMetricasChart periodos={data.periodos} scope={scope} animKey={animKey} />

        {/* Resumen Mensual Comparable (3 columnas anchas) */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Resumen Mensual Comparable</h2>
              <p className="text-xs text-slate-500">
                OSIs emitidas (por emisión), ejecutadas (por ejecución) y tasa con desglose CAP / ST
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-violet-500" />
                CAP
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-500" />
                ST
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left">Período</th>
                  <th className="px-4 py-2.5 text-left">OSIs Emitidas</th>
                  <th className="px-4 py-2.5 text-left">OSIs Ejecutadas</th>
                  <th className="px-4 py-2.5 text-right">% Ejecución</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.periodos.map((m) => {
                  const tot = m.capEmitidasEfectivas + m.stEmitidas;
                  const totE = m.capEjecutadasEfectivas + m.stEjecutadas;
                  const pTotC = Math.round((m.capEmitidasEfectivas / (tot || 1)) * 100);
                  const pExeC = Math.round((m.capEjecutadasEfectivas / (totE || 1)) * 100);
                  const rAll = formatPct(totE, tot);
                  const rCap = formatPct(m.capEjecutadasEfectivas, m.capEmitidasEfectivas);
                  const rSt = formatPct(m.stEjecutadas, m.stEmitidas);
                  return (
                    <tr key={m.key} className="osi-row-lift">
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                        {m.label}
                      </td>
                      <td className="min-w-[200px] px-4 py-3">
                        <div className="mb-1 flex items-baseline justify-between">
                          <span className="text-sm font-bold tabular-nums">{tot} OSIs</span>
                          <span className="text-xs tabular-nums">
                            <span className="font-semibold text-violet-700">
                              CAP {m.capEmitidasEfectivas}
                            </span>{" "}
                            ·{" "}
                            <span className="font-semibold text-sky-700">ST {m.stEmitidas}</span>
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="osi-bar-fill bg-violet-500" style={{ width: `${tot ? pTotC : 0}%` }} />
                          <div className="osi-bar-fill bg-sky-500" style={{ width: `${tot ? 100 - pTotC : 0}%` }} />
                        </div>
                      </td>
                      <td className="min-w-[200px] px-4 py-3">
                        <div className="mb-1 flex items-baseline justify-between">
                          <span className="text-sm font-bold tabular-nums text-emerald-700">
                            {totE} Ejec.
                          </span>
                          <span className="text-xs tabular-nums">
                            <span className="font-semibold text-violet-700">
                              CAP {m.capEjecutadasEfectivas}
                            </span>{" "}
                            ·{" "}
                            <span className="font-semibold text-sky-700">ST {m.stEjecutadas}</span>
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="osi-bar-fill bg-violet-600" style={{ width: `${totE ? pExeC : 0}%` }} />
                          <div className="osi-bar-fill bg-sky-600" style={{ width: `${totE ? 100 - pExeC : 0}%` }} />
                        </div>
                      </td>
                      <td className="min-w-[170px] px-4 py-3 text-right tabular-nums">
                        <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-bold text-emerald-800">
                          {rAll}
                        </span>
                        <p className="mt-1 text-xs text-slate-500">
                          CAP <strong className="text-violet-700">{rCap}</strong> · ST{" "}
                          <strong className="text-sky-700">{rSt}</strong>
                        </p>
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-100/80 font-bold">
                  <td className="px-4 py-3 text-slate-900">TOTAL PERÍODO</td>
                  <td className="px-4 py-3">
                    <div className="mb-1 flex justify-between">
                      <span>{totEmit} OSIs</span>
                      <span className="text-xs">
                        <span className="text-violet-800">CAP {totals.capEmit}</span> ·{" "}
                        <span className="text-sky-800">ST {totals.stEmit}</span>
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="osi-bar-fill bg-violet-500"
                        style={{ width: `${totEmit ? Math.round((totals.capEmit / totEmit) * 100) : 0}%` }}
                      />
                      <div
                        className="osi-bar-fill bg-sky-500"
                        style={{ width: `${totEmit ? 100 - Math.round((totals.capEmit / totEmit) * 100) : 0}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="mb-1 flex justify-between">
                      <span className="text-emerald-800">{totEjec} Ejec.</span>
                      <span className="text-xs">
                        <span className="text-violet-800">CAP {totals.capEjec}</span> ·{" "}
                        <span className="text-sky-800">ST {totals.stEjec}</span>
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="osi-bar-fill bg-violet-600"
                        style={{ width: `${totEjec ? Math.round((totals.capEjec / totEjec) * 100) : 0}%` }}
                      />
                      <div
                        className="osi-bar-fill bg-sky-600"
                        style={{ width: `${totEjec ? 100 - Math.round((totals.capEjec / totEjec) * 100) : 0}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-sm text-white">
                      {formatPct(totEjec, totEmit)}
                    </span>
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      CAP {formatPct(totals.capEjec, totals.capEmit)} · ST{" "}
                      {formatPct(totals.stEjec, totals.stEmit)}
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Tablas continuas de desglose por período (colapsadas por defecto) */}
        <section className="space-y-4">
          {scope !== "st" && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-gradient-to-r from-violet-50/50 to-white px-4 py-3.5 sm:px-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Capacitación · Desglose por período
                  </h2>
                  <p className="text-xs text-slate-500">
                    Haz clic en cualquier período para desplegar sus cursos y en un curso abierto para ver sus OSIs
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAll("cap-")}
                    className="rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-xs font-semibold text-violet-700 transition hover:bg-violet-50"
                  >
                    {data.periodos.every((m) => expandedMonths.has("cap-" + m.key))
                      ? "Colapsar todos"
                      : "Expandir todos"}
                  </button>
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
                    CAP
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Curso / Servicio</th>
                      <th className="px-3 py-2.5 text-right">OSIs (agrup.)</th>
                      <th className="px-3 py-2.5 text-right">Horas dictadas</th>
                      <th className="px-4 py-2.5 text-right">Sin agrupar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.periodos.map((m) => {
                      const mKey = "cap-" + m.key;
                      const isOpen = expandedMonths.has(mKey);
                      return (
                        <FragmentBlock
                          key={mKey}
                          header={
                            <tr
                              onClick={() => toggleMonth(mKey)}
                              className="cursor-pointer border-y border-violet-100 bg-violet-50/70 transition hover:bg-violet-100/70"
                            >
                              <td className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-violet-900">
                                <span
                                  className={`mr-1.5 inline-block transition-transform duration-200 ${
                                    isOpen ? "rotate-90" : ""
                                  }`}
                                >
                                  ▸
                                </span>
                                {m.label}
                              </td>
                              <td className="px-3 py-2.5 text-right text-xs font-bold tabular-nums text-violet-900">
                                {m.capServicios.reduce((a, s) => a + s.osisEfectivas, 0)}
                                {m.capEmitidasBrutas > m.capEmitidasEfectivas && (
                                  <span className="ml-1 font-normal text-violet-600">
                                    ({m.capEmitidasBrutas} brutas)
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right text-xs font-bold tabular-nums text-violet-900">
                                {m.capHorasDictadas} h
                              </td>
                              <td className="px-4 py-2.5 text-right text-xs font-semibold tabular-nums text-violet-700">
                                {m.capHorasSinAgrupar} h
                              </td>
                            </tr>
                          }
                          body={
                            isOpen
                              ? m.capServicios.length === 0
                                ? (
                                  <tr>
                                    <td colSpan={4} className="px-8 py-3 text-xs text-slate-400">
                                      Sin cursos de capacitación en este período.
                                    </td>
                                  </tr>
                                )
                                : m.capServicios.map((s) => {
                                    const hasO = s.cursosAbiertos.length > 0;
                                    const isE = expandedCourses.has(s.id);
                                    return (
                                      <FragmentBlock
                                        key={s.id}
                                        header={
                                          <tr
                                            onClick={hasO ? () => toggleCourse(s.id) : undefined}
                                            className={`osi-row-lift-cap osi-anim-reveal ${
                                              hasO ? "cursor-pointer" : ""
                                            }`}
                                          >
                                            <td className="px-4 py-2.5 pl-8 font-semibold text-slate-900">
                                              {s.nombre}
                                              {hasO && (
                                                <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800">
                                                  {isE
                                                    ? "Ocultar OSIs ▴"
                                                    : `Ver OSIs curso abierto (+${s.osisAgrupadas}) ▾`}
                                                </span>
                                              )}
                                            </td>
                                            <td
                                              className="px-3 py-2.5 text-right tabular-nums font-semibold text-violet-800"
                                              title={`${s.osisBrutas} OSIs brutas · ${s.osisAgrupadas} agrupadas`}
                                            >
                                              {s.osisEfectivas}
                                            </td>
                                            <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                                              {s.horasDictadas} h
                                            </td>
                                            <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                                              {s.horasSinAgrupar} h
                                            </td>
                                          </tr>
                                        }
                                        body={
                                          hasO && isE ? (
                                            <tr className="osi-anim-reveal bg-slate-50">
                                              <td colSpan={4} className="space-y-2.5 px-8 py-3">
                                                {s.cursosAbiertos.map((ca) => (
                                                  <div
                                                    key={ca.key}
                                                    className="overflow-hidden rounded-xl border border-violet-200 bg-white shadow-sm"
                                                  >
                                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-100 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-900">
                                                      <span>{ca.titulo}</span>
                                                      <span>
                                                        {ca.horasReales} h reales vs. {ca.horasBrutas} h brutas
                                                      </span>
                                                    </div>
                                                    <table className="w-full text-xs">
                                                      <thead className="border-b border-slate-100 text-slate-500">
                                                        <tr>
                                                          <th className="px-3 py-1.5 text-left">Nro OSI</th>
                                                          <th className="px-3 py-1.5 text-left">Empresa</th>
                                                          <th className="px-3 py-1.5 text-left">Modalidad</th>
                                                          <th className="px-3 py-1.5 text-left">Fecha</th>
                                                          <th className="px-3 py-1.5 text-right">Horas</th>
                                                          <th className="px-3 py-1.5 text-left">Rol</th>
                                                        </tr>
                                                      </thead>
                                                      <tbody className="divide-y divide-slate-100">
                                                        {ca.osis.map((o) => (
                                                          <tr key={o.id_osi} className="osi-row-lift-cap">
                                                            <td className="px-3 py-1.5 font-semibold">{o.nro_osi}</td>
                                                            <td className="px-3 py-1.5">{o.empresa}</td>
                                                            <td className="px-3 py-1.5 text-slate-600">{o.modalidad}</td>
                                                            <td className="px-3 py-1.5 text-slate-500">{o.fecha || "—"}</td>
                                                            <td className="px-3 py-1.5 text-right tabular-nums">
                                                              {o.horas} h
                                                            </td>
                                                            <td className="px-3 py-1.5">
                                                              <span
                                                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                                                  o.rol === "Titular"
                                                                    ? "bg-violet-100 text-violet-800"
                                                                    : "bg-slate-100 text-slate-600"
                                                                }`}
                                                              >
                                                                {o.rol}
                                                              </span>
                                                            </td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                ))}
                                              </td>
                                            </tr>
                                          ) : null
                                        }
                                      />
                                    );
                                  })
                              : null
                          }
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {scope !== "cap" && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-gradient-to-r from-sky-50/60 to-white px-4 py-3.5 sm:px-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Servicios Técnicos · Desglose por período
                  </h2>
                  <p className="text-xs text-slate-500">
                    Haz clic en cualquier período para desplegar sus servicios
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAll("st-")}
                    className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-700 transition hover:bg-sky-50"
                  >
                    {data.periodos.every((m) => expandedMonths.has("st-" + m.key))
                      ? "Colapsar todos"
                      : "Expandir todos"}
                  </button>
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                    ST
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Servicio Técnico</th>
                      <th className="px-3 py-2.5 text-right">OSIs</th>
                      <th className="px-3 py-2.5 text-right">Días de campo</th>
                      <th className="px-4 py-2.5 text-right">Días de informe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.periodos.map((m) => {
                      const mKey = "st-" + m.key;
                      const isOpen = expandedMonths.has(mKey);
                      return (
                        <FragmentBlock
                          key={mKey}
                          header={
                            <tr
                              onClick={() => toggleMonth(mKey)}
                              className="cursor-pointer border-y border-sky-100 bg-sky-50/70 transition hover:bg-sky-100/70"
                            >
                              <td className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-sky-900">
                                <span
                                  className={`mr-1.5 inline-block transition-transform duration-200 ${
                                    isOpen ? "rotate-90" : ""
                                  }`}
                                >
                                  ▸
                                </span>
                                {m.label}
                              </td>
                              <td className="px-3 py-2.5 text-right text-xs font-bold tabular-nums text-sky-900">
                                {m.stEmitidas}
                              </td>
                              <td className="px-3 py-2.5 text-right text-xs font-bold tabular-nums text-sky-900">
                                {m.stDiasCampo} d
                              </td>
                              <td className="px-4 py-2.5 text-right text-xs font-semibold tabular-nums text-sky-700">
                                {m.stDiasInforme} d
                              </td>
                            </tr>
                          }
                          body={
                            isOpen
                              ? m.stServicios.length === 0
                                ? (
                                  <tr>
                                    <td colSpan={4} className="px-8 py-3 text-xs text-slate-400">
                                      Sin servicios técnicos en este período.
                                    </td>
                                  </tr>
                                )
                                : m.stServicios.map((s) => (
                                    <tr key={s.nombre} className="osi-row-lift-st osi-anim-reveal">
                                      <td className="px-4 py-2.5 pl-8 font-semibold text-slate-900">
                                        {s.nombre}
                                      </td>
                                      <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                                        {s.osis}
                                      </td>
                                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-sky-800">
                                        {s.diasCampo} d
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums">
                                        {s.diasInforme} d
                                      </td>
                                    </tr>
                                  ))
                              : null
                          }
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Top 5 Empresas + Tabla Empresas atendidas por período */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Top 5 Empresas y Desglose por Período
              </h2>
              <p className="text-xs text-slate-500">
                Ranking visual filtrable + evolución por empresa con mix proporcional CAP / ST
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs">
              {(
                [
                  ["all", "Top General"],
                  ["cap", "Top 5 CAP"],
                  ["st", "Top 5 ST"],
                ] as Array<[AlcanceReporte, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTopMode(id)}
                  className={`rounded-lg px-3 py-1 transition ${
                    topMode === id
                      ? "bg-white font-semibold text-slate-900 shadow-sm"
                      : "font-medium text-slate-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {top5.map((e, i) => {
              const pctC = Math.round((e.capTotal / (e.total || 1)) * 100);
              const mainVal =
                topMode === "cap"
                  ? `${e.capTotal} OSIs CAP`
                  : topMode === "st"
                    ? `${e.stTotal} OSIs ST`
                    : `${e.total} OSIs`;
              const subVal = `CAP ${e.capTotal} · ST ${e.stTotal}`;
              if (i === 4) {
                return (
                  <div
                    key={e.nombre}
                    className={`osi-spotlight ${spotAccent} flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-slate-50/70 to-white p-4 shadow-sm transition hover:border-slate-300 sm:col-span-2 lg:col-span-4`}
                  >
                    <div className="flex min-w-[200px] items-center gap-3">
                      <span
                        className={`inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${rankBadges[i]}`}
                      >
                        #5
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{e.nombre}</p>
                        <p className="text-xs text-slate-500">Ejecutivo: {e.ejecutivo}</p>
                      </div>
                    </div>
                    <div className="min-w-[180px] max-w-md flex-1 space-y-1">
                      <div className="flex justify-between text-xs tabular-nums text-slate-500">
                        <span>
                          Mix CAP {pctC}% · ST {100 - pctC}%
                        </span>
                        <span>{subVal}</span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="osi-bar-fill bg-violet-500" style={{ width: `${pctC}%` }} />
                        <div className="osi-bar-fill bg-sky-500" style={{ width: `${100 - pctC}%` }} />
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold tabular-nums text-slate-900">{mainVal}</p>
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={e.nombre}
                  className={`osi-spotlight ${spotAccent} space-y-2.5 rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/70 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-xs font-bold ${rankBadges[i]}`}
                    >
                      #{i + 1}
                    </span>
                    <span className="truncate text-[11px] font-medium text-slate-500">
                      {e.ejecutivo}
                    </span>
                  </div>
                  <p className="truncate text-sm font-bold text-slate-900" title={e.nombre}>
                    {e.nombre}
                  </p>
                  <div>
                    <p className="text-lg font-bold tabular-nums text-slate-900">{mainVal}</p>
                    <p className="text-xs tabular-nums text-slate-500">{subVal}</p>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="osi-bar-fill bg-violet-500" style={{ width: `${pctC}%` }} />
                    <div className="osi-bar-fill bg-sky-500" style={{ width: `${100 - pctC}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Empresas atendidas por período
                </p>
                <span className="flex items-center gap-1 text-xs text-slate-600">
                  <span className="inline-block h-2 w-2 rounded-full bg-violet-500" />
                  CAP
                </span>
                <span className="flex items-center gap-1 text-xs text-slate-600">
                  <span className="inline-block h-2 w-2 rounded-full bg-sky-500" />
                  ST
                </span>
              </div>
              <input
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                type="text"
                placeholder="Buscar empresa o ejecutivo..."
                className="w-64 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs outline-none transition focus:border-sky-400 focus:bg-white"
              />
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <div className="max-h-80 overflow-x-auto overflow-y-auto">
                <table className="w-full text-[13px]">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Empresa y Mix CAP / ST</th>
                      <th className="px-3 py-2.5 text-left">Ejecutivo</th>
                      {data.periodos.map((m) => (
                        <th key={m.key} className="px-3 py-2.5 text-right">
                          {m.short}
                        </th>
                      ))}
                      <th className="bg-slate-100 px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {empresasFiltradas.length === 0 ? (
                      <tr>
                        <td
                          colSpan={data.periodos.length + 3}
                          className="px-4 py-8 text-center text-xs text-slate-400"
                        >
                          Sin empresas para los filtros actuales.
                        </td>
                      </tr>
                    ) : (
                      empresasFiltradas.map((e) => {
                        const pctW = Math.round((e.total / maxEmpTotal) * 100);
                        const pctC = Math.round((e.capTotal / (e.total || 1)) * 100);
                        return (
                          <tr key={e.nombre} className="osi-row-lift">
                            <td className="min-w-[230px] px-4 py-3">
                              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                                <span className="truncate font-semibold text-slate-900">
                                  {e.nombre}
                                </span>
                                <span className="shrink-0 tabular-nums text-slate-500">
                                  CAP {pctC}% · ST {100 - pctC}%
                                </span>
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="osi-bar-fill flex h-full overflow-hidden rounded-full"
                                  style={{ width: `${pctW}%` }}
                                >
                                  <div className="bg-violet-500" style={{ width: `${pctC}%` }} />
                                  <div className="bg-sky-500" style={{ width: `${100 - pctC}%` }} />
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                              {e.ejecutivo}
                            </td>
                            {data.periodos.map((m, idx) => (
                              <td key={m.key} className="px-3 py-2.5 text-right tabular-nums">
                                <div className="font-semibold">
                                  {e.capPorPeriodo[idx] + e.stPorPeriodo[idx]}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  <span className="text-violet-700">C {e.capPorPeriodo[idx]}</span> ·{" "}
                                  <span className="text-sky-700">S {e.stPorPeriodo[idx]}</span>
                                </div>
                              </td>
                            ))}
                            <td className="whitespace-nowrap bg-slate-50 px-4 py-2.5 text-right font-bold tabular-nums">
                              {e.total} OSI
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function FragmentBlock({
  header,
  body,
}: {
  header: React.ReactNode;
  body: React.ReactNode;
}) {
  return (
    <>
      {header}
      {body}
    </>
  );
}
