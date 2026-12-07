"use client";

import { useState, useEffect, useRef } from "react";
import type { OSIDateFilterType, OSIListFilters, OSIStatusOption } from "@/types/osi";
import { resolveEffectiveDateFilter } from "@/lib/consulta-osi-dates";
import { Search, X, Filter, ChevronDown, Loader2 } from "lucide-react";

interface OSIFiltersProps {
  filters: OSIListFilters;
  onFiltersChange: (filters: OSIListFilters) => void;
  companies: { id_empresa: number; nombre_empresa: string }[];
  ejecutivos: string[];
  cityOptions: { id: number; nombre_ciudad: string }[];
  statuses: OSIStatusOption[];
  loading?: boolean;
  searching?: boolean;
}

const DATE_TYPE_LABELS: Record<OSIDateFilterType, string> = {
  planificada: "F. Planificada",
  reagendada: "F. Reagendada",
  ejecutada: "F. Ejecutada",
};

export default function OSIFilters({
  filters,
  onFiltersChange,
  companies,
  ejecutivos,
  cityOptions,
  statuses,
  loading = false,
  searching = false,
}: OSIFiltersProps) {
  const [expanded, setExpanded] = useState(true);
  const [localNroOsi, setLocalNroOsi] = useState(filters.nroOsi || "");

  const effectiveDate = resolveEffectiveDateFilter(filters);
  const [localDateType, setLocalDateType] = useState<OSIDateFilterType>(
    effectiveDate.type,
  );

  // Keep latest filters & callback in refs so the debounced N° OSI effect
  // never overwrites concurrent changes to other filters.
  const latestFiltersRef = useRef(filters);
  latestFiltersRef.current = filters;
  const onFiltersChangeRef = useRef(onFiltersChange);
  onFiltersChangeRef.current = onFiltersChange;

  // Last value this component pushed up via onFiltersChange. The server-driven
  // `filters.nroOsi` echo of that value must NOT overwrite what the user is
  // typing right now (it lags behind by one debounce + one fetch).
  const lastEmittedNroOsiRef = useRef((filters.nroOsi || "").trim());

  useEffect(() => {
    const incoming = (filters.nroOsi || "").trim();
    // Only sync from outside for genuine external changes (Limpiar, restored
    // session state), never for our own echoed value.
    if (incoming !== lastEmittedNroOsiRef.current) {
      lastEmittedNroOsiRef.current = incoming;
      setLocalNroOsi(incoming);
    }
  }, [filters.nroOsi]);

  useEffect(() => {
    if (filters.dateFilterType || filters.executionDateFrom || filters.executionDateTo) {
      setLocalDateType(effectiveDate.type);
    }
  }, [
    filters.dateFilterType,
    filters.executionDateFrom,
    filters.executionDateTo,
    effectiveDate.type,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const current = latestFiltersRef.current;
      const trimmedLocal = localNroOsi.trim();
      const trimmedCurrent = (current.nroOsi || "").trim();
      if (trimmedCurrent !== trimmedLocal) {
        lastEmittedNroOsiRef.current = trimmedLocal;
        onFiltersChangeRef.current({
          ...current,
          nroOsi: trimmedLocal || undefined,
        });
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [localNroOsi]);

  const handleFilterChange = <K extends keyof OSIListFilters>(
    key: K,
    value: OSIListFilters[K],
  ) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const handleDateTypeChange = (nextType: OSIDateFilterType) => {
    setLocalDateType(nextType);
    if (effectiveDate.from || effectiveDate.to) {
      const updated: OSIListFilters = {
        ...filters,
        dateFilterType: nextType,
        dateFrom: effectiveDate.from,
        dateTo: effectiveDate.to,
      };
      delete updated.executionDateFrom;
      delete updated.executionDateTo;
      onFiltersChange(updated);
    }
  };

  const handleServiceDateBoundChange = (
    bound: "dateFrom" | "dateTo",
    value: string,
  ) => {
    const nextFrom = bound === "dateFrom" ? value || undefined : effectiveDate.from;
    const nextTo = bound === "dateTo" ? value || undefined : effectiveDate.to;
    const updated: OSIListFilters = {
      ...filters,
      dateFilterType: nextFrom || nextTo ? localDateType : undefined,
      dateFrom: nextFrom,
      dateTo: nextTo,
    };
    delete updated.executionDateFrom;
    delete updated.executionDateTo;
    onFiltersChange(updated);
  };

  const clearFilters = () => {
    setLocalNroOsi("");
    lastEmittedNroOsiRef.current = "";
    setLocalDateType("planificada");
    onFiltersChange({});
  };

  const hasActiveFilters = Boolean(
    filters.nroOsi?.trim() ||
      filters.companyName ||
      filters.tipoServicio ||
      filters.ciudad ||
      filters.ejecutivo ||
      filters.status ||
      filters.issueDateFrom ||
      filters.issueDateTo ||
      effectiveDate.from ||
      effectiveDate.to,
  );

  const selectedDateLabel = DATE_TYPE_LABELS[localDateType];

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-4">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-200">
        <div className="flex items-center gap-2.5">
          <Filter className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-sm text-gray-900">Filtros</h3>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1 bg-blue-50 px-2 py-0.5 rounded-md cursor-pointer"
            >
              <X className="w-3 h-3" />
              Limpiar
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="p-1.5 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
        >
          <ChevronDown
            className={`w-4 h-4 text-gray-500 transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {expanded && (
        <div className="p-3">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            <div className="relative">
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                N° OSI
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Buscar..."
                  value={localNroOsi}
                  onChange={(e) => setLocalNroOsi(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const trimmed = localNroOsi.trim();
                      if ((filters.nroOsi || "").trim() !== trimmed) {
                        lastEmittedNroOsiRef.current = trimmed;
                        onFiltersChange({
                          ...filters,
                          nroOsi: trimmed || undefined,
                        });
                      }
                    }
                  }}
                  className="w-full pl-8 pr-8 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  autoComplete="off"
                />
                {searching && (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 flex h-3.5 w-3.5 items-center justify-center">
                    <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin" />
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                Empresa
              </label>
              <select
                value={filters.companyName || ""}
                onChange={(e) =>
                  handleFilterChange("companyName", e.target.value || undefined)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                disabled={loading}
              >
                <option value="">Todas</option>
                {companies.map((company) => (
                  <option
                    key={company.nombre_empresa}
                    value={company.nombre_empresa}
                  >
                    {company.nombre_empresa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                Tipo de Servicio
              </label>
              <select
                value={filters.tipoServicio || ""}
                onChange={(e) =>
                  handleFilterChange(
                    "tipoServicio",
                    (e.target.value || undefined) as OSIListFilters["tipoServicio"],
                  )
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                disabled={loading}
              >
                <option value="">Todos</option>
                <option value="capacitacion">Capacitación</option>
                <option value="servicios_tecnicos">Servicios Técnicos</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                Ciudad
              </label>
              <select
                value={filters.ciudad || ""}
                onChange={(e) =>
                  handleFilterChange("ciudad", e.target.value || undefined)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                disabled={loading}
              >
                <option value="">Todas</option>
                {cityOptions.map((city) => (
                  <option key={city.id} value={city.id.toString()}>
                    {city.nombre_ciudad}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                Ejecutivo
              </label>
              <select
                value={filters.ejecutivo || ""}
                onChange={(e) =>
                  handleFilterChange("ejecutivo", e.target.value || undefined)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                disabled={loading}
              >
                <option value="">Todos</option>
                {ejecutivos.map((ejecutivo) => (
                  <option key={ejecutivo} value={ejecutivo}>
                    {ejecutivo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                Estado
              </label>
              <select
                value={filters.status || ""}
                onChange={(e) =>
                  handleFilterChange("status", e.target.value || undefined)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                disabled={loading}
              >
                <option value="">Todos</option>
                {statuses.map((status) => (
                  <option key={status.id} value={status.id.toString()}>
                    {status.nombre_estado}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                F. Emisión Desde
              </label>
              <input
                type="date"
                value={filters.issueDateFrom || ""}
                onChange={(e) =>
                  handleFilterChange("issueDateFrom", e.target.value || undefined)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                F. Emisión Hasta
              </label>
              <input
                type="date"
                value={filters.issueDateTo || ""}
                onChange={(e) =>
                  handleFilterChange("issueDateTo", e.target.value || undefined)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                Fecha de Servicio
              </label>
              <select
                value={localDateType}
                onChange={(e) =>
                  handleDateTypeChange(e.target.value as OSIDateFilterType)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                disabled={loading}
              >
                <option value="planificada">F. Planificada</option>
                <option value="reagendada">F. Reagendada</option>
                <option value="ejecutada">F. Ejecutada</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                {selectedDateLabel} Desde
              </label>
              <input
                type="date"
                value={effectiveDate.from || ""}
                onChange={(e) =>
                  handleServiceDateBoundChange("dateFrom", e.target.value)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">
                {selectedDateLabel} Hasta
              </label>
              <input
                type="date"
                value={effectiveDate.to || ""}
                onChange={(e) =>
                  handleServiceDateBoundChange("dateTo", e.target.value)
                }
                className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                disabled={loading}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
