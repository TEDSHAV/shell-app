"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type {
  OSIListFilters,
  OSIListItem,
  OSIStatusOption,
  OSIListFilterOptions,
  OsiNota,
} from "@/types/osi";
import { getOSIList, getOSIListFilterOptions, updateOSIStatus, updateSessionStatus, setOSIHiddenForClient } from "@/actions/osi";
import OSIFilters from "./components/OSIFilters";
import OSITable from "./components/OSITable";
import OSIPagination from "./components/OSIPagination";
import OSICommentsSheet from "./components/OSICommentsSheet";
import { getOSIComentariosResumen } from "@/actions/osi-comentarios";
import { ConsultaOSILote } from "./components/ConsultaOSILote";
import { useSeleccion } from "@/features/osi-calendario/hooks/use-seleccion";
import { tiene_algun_permiso, SIN_PERMISOS } from "@/features/osi-calendario/lib/acciones";
import type { PermisosSesion } from "@/features/osi-calendario/lib/types";

interface ConsultaOSIClientProps {
  canChangeStatus: boolean;
  canHideForClient: boolean;
  canAccessSatisfaccion?: boolean;
  isDev?: boolean;
  initialNroOsi?: string;
  initialOsis?: OSIListItem[];
  initialTotalCount?: number;
  initialFilterOptions?: OSIListFilterOptions;
  /** Permisos de acciones sobre sesiones (lote por OSI). */
  permisosSesion?: PermisosSesion;
  hoy?: string;
}

// Cache key for a (filters, page, itemsPerPage) combination.
type CacheKey = string;

interface CacheEntry {
  osis: OSIListItem[];
  totalCount: number;
  timestamp: number;
}

const MAX_CACHE = 20;

function cacheKey(filters: OSIListFilters, page: number, itemsPerPage: number): CacheKey {
  return JSON.stringify({ ...filters, page, itemsPerPage });
}

const SESSION_STORAGE_KEY = "consulta_osi_filter_state";

interface SavedFilterState {
  filters: OSIListFilters;
  currentPage: number;
  itemsPerPage: number;
}

export default function ConsultaOSIClient({
  canChangeStatus,
  canHideForClient,
  canAccessSatisfaccion = false,
  isDev,
  initialNroOsi,
  initialOsis,
  initialTotalCount,
  initialFilterOptions,
  permisosSesion = SIN_PERMISOS,
  hoy = "",
}: ConsultaOSIClientProps) {
  const router = useRouter();
  const seleccion = useSeleccion();
  const puede_lote = tiene_algun_permiso(permisosSesion);
  const [loading, setLoading] = useState(!initialOsis);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [osis, setOsis] = useState<OSIListItem[]>(initialOsis ?? []);
  const [totalCount, setTotalCount] = useState(initialTotalCount ?? 0);
  const [filters, setFilters] = useState<OSIListFilters>(
    initialNroOsi ? { nroOsi: initialNroOsi } : {}
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  const [companies, setCompanies] = useState<
    { id_empresa: number; nombre_empresa: string }[]
  >(initialFilterOptions?.companies ?? []);
  const [ejecutivos, setEjecutivos] = useState<string[]>(initialFilterOptions?.ejecutivos ?? []);
  const [cityOptions, setCityOptions] = useState<
    { id: number; nombre_ciudad: string }[]
  >(initialFilterOptions?.cityOptions ?? []);
  const [statuses, setStatuses] = useState<OSIStatusOption[]>(initialFilterOptions?.statuses ?? []);
  const [loadingFilters, setLoadingFilters] = useState(!initialFilterOptions);

  const [selectedOSI, setSelectedOSI] = useState<OSIListItem | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // --- Client-side page cache (stale-while-revalidate) ---
  const cacheRef = useRef<Map<CacheKey, CacheEntry>>(new Map());
  const filtersLoadedRef = useRef(Boolean(initialFilterOptions));
  const isFirstMountWithInitialData = useRef(Boolean(initialOsis));

  // --- Restore filters from sessionStorage on mount (if returning from preview or other route) ---
  const restoredFromStorageRef = useRef(false);

  useEffect(() => {
    if (restoredFromStorageRef.current || initialNroOsi) return;
    restoredFromStorageRef.current = true;

    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed: SavedFilterState = JSON.parse(saved);
        if (parsed && typeof parsed.filters === "object") {
          const normalizedFilters: OSIListFilters = { ...parsed.filters };
          if (normalizedFilters.executionDateFrom || normalizedFilters.executionDateTo) {
            normalizedFilters.dateFilterType = normalizedFilters.dateFilterType ?? "ejecutada";
            normalizedFilters.dateFrom =
              normalizedFilters.dateFrom ?? normalizedFilters.executionDateFrom;
            normalizedFilters.dateTo =
              normalizedFilters.dateTo ?? normalizedFilters.executionDateTo;
            delete normalizedFilters.executionDateFrom;
            delete normalizedFilters.executionDateTo;
          }
          if (!normalizedFilters.dateFrom && !normalizedFilters.dateTo) {
            delete normalizedFilters.dateFilterType;
          }
          delete (normalizedFilters as Record<string, unknown>).attachmentReceived;
          const hasAny = Object.values(normalizedFilters).some((v) => Boolean(v));
          if (hasAny || (parsed.currentPage && parsed.currentPage > 1)) {
            // Cancel initial server data bypass so fresh fetch occurs for restored filters
            isFirstMountWithInitialData.current = false;
            setFilters(normalizedFilters);
            if (parsed.currentPage && parsed.currentPage > 0) {
              setCurrentPage(parsed.currentPage);
            }
            if (parsed.itemsPerPage && parsed.itemsPerPage > 0) {
              setItemsPerPage(parsed.itemsPerPage);
            }
          }
        }
      }
    } catch (err) {
      console.warn("Failed to restore filter state from sessionStorage:", err);
    }
  }, [initialNroOsi]);

  // --- Persist filters to sessionStorage whenever filters or pagination change ---
  useEffect(() => {
    try {
      const hasAny = Object.values(filters).some((v) => Boolean(v));
      if (hasAny || currentPage > 1 || itemsPerPage !== 20) {
        sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({ filters, currentPage, itemsPerPage }),
        );
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch (err) {
      console.warn("Failed to save filter state to sessionStorage:", err);
    }
  }, [filters, currentPage, itemsPerPage]);
  // Monotonic id for the latest in-flight fetch. Only the most recent request
  // is allowed to clear loading/fetching in its finally — earlier cancelled
  // requests must NOT touch loading state, otherwise a cancelled request can
  // leave `loading` stuck true (its finally was skipped) or flip it false while
  // a newer request is still pending.
  const latestReqIdRef = useRef(0);
  // Scroll container ref so we can scroll to top on page change.
  const scrollRef = useRef<HTMLDivElement>(null);

  // Trigger manual or post-mutation refresh
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const refreshData = useCallback(() => {
    cacheRef.current.clear();
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  const getCached = useCallback((key: CacheKey): CacheEntry | null => {
    const entry = cacheRef.current.get(key);
    if (!entry) return null;
    return entry;
  }, []);

  const setCached = useCallback((key: CacheKey, entry: CacheEntry) => {
    cacheRef.current.set(key, entry);
    // Evict oldest entries if cache grows too large.
    if (cacheRef.current.size > MAX_CACHE) {
      const firstKey = cacheRef.current.keys().next().value;
      if (firstKey) cacheRef.current.delete(firstKey);
    }
  }, []);

  // --- Sync cache swap: runs before paint so cached data appears instantly ---
  useLayoutEffect(() => {
    const key = cacheKey(filters, currentPage, itemsPerPage);
    const cached = getCached(key);
    if (cached) {
      // No-op if the cached entry is identical to what's already displayed —
      // avoids spurious re-renders and prevents clobbering newer state.
      const sameData =
        cached.osis === osis && cached.totalCount === totalCount;
      if (sameData) return;

      setOsis(cached.osis);
      setTotalCount(cached.totalCount);
      setLoading(false);
      setFetching(true);
      if (!filtersLoadedRef.current) setLoadingFilters(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, currentPage, itemsPerPage, refreshTrigger]);

  // --- Async fetch: runs after paint, always revalidating with fresh server data ---
  useEffect(() => {
    let cancelled = false;
    const reqId = ++latestReqIdRef.current;

    const key = cacheKey(filters, currentPage, itemsPerPage);

    // Skip redundant network fetch on initial mount when server data was provided
    if (isFirstMountWithInitialData.current) {
      isFirstMountWithInitialData.current = false;
      if (initialOsis) {
        setCached(key, {
          osis: initialOsis,
          totalCount: initialTotalCount ?? 0,
          timestamp: Date.now(),
        });
      }
      return;
    }

    const cached = getCached(key);

    const isInitialLoad = !filtersLoadedRef.current;
    const hasExistingData = osis.length > 0;

    // Determine loading state.
    if (cached || hasExistingData) {
      // Data already shown by layout effect or previous fetch, revalidate in background.
      setLoading(false);
      setFetching(true);
    } else {
      // Very first load with no data — full spinner.
      setLoading(true);
      setFetching(false);
    }

    if (isInitialLoad) setLoadingFilters(true);

    const loadAll = async () => {
      setFetchError(null);
      try {
        const promises: Promise<any>[] = [
          getOSIList(filters, currentPage, itemsPerPage),
        ];

        if (isInitialLoad) {
          promises.push(getOSIListFilterOptions());
        }

        const results = await Promise.all(promises);

        if (cancelled) return;

        const dataResult = results[0];
        if (dataResult.error) {
          setFetchError(dataResult.error);
        } else {
          setOsis(dataResult.osis);
          setTotalCount(dataResult.totalCount);
          setCached(key, {
            osis: dataResult.osis,
            totalCount: dataResult.totalCount,
            timestamp: Date.now(),
          });
        }

        if (isInitialLoad && results[1]) {
          const options = results[1];
          setCompanies(options.companies);
          setEjecutivos(options.ejecutivos);
          setCityOptions(options.cityOptions);
          setStatuses(options.statuses);
          filtersLoadedRef.current = true;
        }
      } catch (error) {
        console.error("Error loading OSI data:", error);
        if (!cancelled) {
          setFetchError(
            error instanceof Error
              ? error.message
              : "No se pudo actualizar la consulta de OSIs",
          );
        }
      } finally {
        // Only the latest request is allowed to clear loading state. A
        // cancelled earlier request would otherwise either skip this finally
        // (leaving loading stuck) or flip it false while a newer request is
        // still pending.
        if (!cancelled && reqId === latestReqIdRef.current) {
          setLoading(false);
          setFetching(false);
          setLoadingFilters(false);
        }
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, currentPage, itemsPerPage, refreshTrigger]);

  // --- Prefetch next page in the background (only when not on last page) ---
  useEffect(() => {
    const totalPages = Math.ceil(totalCount / itemsPerPage);
    if (currentPage >= totalPages) return;
    const nextPage = currentPage + 1;
    const nextKey = cacheKey(filters, nextPage, itemsPerPage);
    if (getCached(nextKey)) return; // already cached

    let cancelled = false;
    // Small delay so the prefetch doesn't compete with the main fetch.
    const timer = setTimeout(async () => {
      if (cancelled) return;
      try {
        const result = await getOSIList(filters, nextPage, itemsPerPage);
        if (cancelled) return;
        setCached(nextKey, {
          osis: result.osis,
          totalCount: result.totalCount,
          timestamp: Date.now(),
        });
      } catch {
        // Prefetch failure is non-fatal.
      }
    }, 300);

    return () => { cancelled = true; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, totalCount, itemsPerPage, filters]);

  // --- Clamp currentPage to a valid range when the result set shrinks ---
  // e.g. applying a filter that reduces total pages below the current page.
  useEffect(() => {
    if (totalCount === 0) return;
    const totalPages = Math.ceil(totalCount / itemsPerPage);
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    } else if (currentPage < 1) {
      setCurrentPage(1);
    }
  }, [totalCount, itemsPerPage, currentPage]);

  const handleFiltersChange = useCallback((newFilters: OSIListFilters) => {
    setFilters(newFilters);
    setCurrentPage(1);
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage((prev) => {
      const total = Math.ceil(totalCount / itemsPerPage);
      const clamped = Math.max(1, Math.min(total || 1, page));
      // Scroll the table container to the top so the user sees the start of
      // the new page instead of staying scrolled down.
      if (clamped !== prev && scrollRef.current) {
        scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
      return clamped;
    });
  }, [totalCount, itemsPerPage]);

  const handleItemsPerPageChange = useCallback((newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
    if (scrollRef.current) scrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleCommentsClick = useCallback((osi: OSIListItem) => {
    setSelectedOSI(osi);
    setSidebarOpen(true);
  }, []);

  const handleSidebarClose = useCallback(() => {
    setSidebarOpen(false);
    const osiId = selectedOSI?.id_osi;
    if (!osiId) return;
    // Refresca la burbuja de comentarios de la OSI que se acaba de mirar.
    void getOSIComentariosResumen([osiId]).then((resumen) => {
      const total = resumen[osiId]?.total ?? 0;
      setOsis((prev) =>
        prev.map((o) => (o.id_osi === osiId ? { ...o, comentarios_count: total } : o)),
      );
    });
  }, [selectedOSI]);

  const handleStatusChange = useCallback(
    async (osi: OSIListItem, newStatusId: number) => {
      if (!osi.id_osi) return { success: false, error: "OSI inválido" };
      const result = await updateOSIStatus(osi.id_osi, newStatusId);
      if (result.success) {
        setOsis((prev) =>
          prev.map((o) => {
            if (o.id_osi === osi.id_osi) {
              const newStatus = statuses.find((s) => s.id === newStatusId);
              return {
                ...o,
                id_estatus: newStatusId,
                status_name: newStatus?.nombre_estado || "Desconocido",
                status_color: newStatus?.color_hex || "#9CA3AF",
              };
            }
            return o;
          }),
        );
        // Invalidate cache for current view since data changed.
        const key = cacheKey(filters, currentPage, itemsPerPage);
        cacheRef.current.delete(key);
      } else {
        console.error("Error changing OSI status:", result.error);
        if (result.error) {
          alert(result.error);
        }
      }
      return result;
    },
    [statuses, filters, currentPage, itemsPerPage],
  );

  const handleSessionStatusChange = useCallback(
    async (
      sessionId: number,
      newStatusId: number,
      execution?: {
        fecha_ejecutada: string;
        hora_ejecutada: string;
        ejecutada_en_fecha_planificada: boolean;
      },
    ) => {
      return await updateSessionStatus(sessionId, newStatusId, execution);
    },
    [],
  );

  const handleToggleHidden = useCallback(
    async (osi: OSIListItem, hidden: boolean) => {
      if (!osi.id_osi) return { success: false, error: "OSI inválido" };
      const result = await setOSIHiddenForClient(osi.id_osi, hidden);
      if (result.success) {
        setOsis((prev) =>
          prev.map((o) =>
            o.id_osi === osi.id_osi
              ? { ...o, oculto_para_cliente: hidden }
              : o,
          ),
        );
        // Invalidate cache for current view since data changed.
        const key = cacheKey(filters, currentPage, itemsPerPage);
        cacheRef.current.delete(key);
      } else {
        console.error("Error toggling OSI hidden state:", result.error);
      }
      return result;
    },
    [filters, currentPage, itemsPerPage],
  );

  const handleNotasUpdated = useCallback(
    (osiId: number, updatedNotas: OsiNota[]) => {
      setOsis((prev) =>
        prev.map((o) => (o.id_osi === osiId ? { ...o, notas: updatedNotas } : o)),
      );
      const key = cacheKey(filters, currentPage, itemsPerPage);
      const cached = cacheRef.current.get(key);
      if (cached) {
        cached.osis = cached.osis.map((o) =>
          o.id_osi === osiId ? { ...o, notas: updatedNotas } : o,
        );
      }
    },
    [filters, currentPage, itemsPerPage],
  );

  const totalPages = Math.ceil(totalCount / itemsPerPage);

  return (
    <div className="relative h-full min-h-0">
      <div ref={scrollRef} className="h-full overflow-y-auto overflow-x-hidden p-3 sm:p-4">
        <div className="mb-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-gray-900">Consulta de OSIs</h1>
              <p className="mt-0.5 text-sm text-gray-600">
                Visualiza y monitorea las Órdenes de Servicio Interna
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refreshData}
                disabled={fetching}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
                title="Actualizar lista de OSIs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetching ? "animate-spin text-blue-600" : "text-gray-500"}`} />
                <span className="hidden sm:inline">{fetching ? "Actualizando..." : "Actualizar"}</span>
              </button>
              {isDev && (
                <Link
                  href="/consulta-osi/backfill-ejecutadas"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-dashed border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors whitespace-nowrap"
                  title="Herramienta de desarrollo: marcar OSIs antiguas como ejecutadas"
                >
                  ⚙ Backfill ejecutadas
                </Link>
              )}
            </div>
          </div>
        </div>

        <OSIFilters
          filters={filters}
          onFiltersChange={handleFiltersChange}
          companies={companies}
          ejecutivos={ejecutivos}
          cityOptions={cityOptions}
          statuses={statuses}
          loading={loadingFilters}
          searching={fetching}
        />

        {fetchError && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <span>Error al filtrar OSIs: {fetchError}</span>
            <button
              type="button"
              onClick={refreshData}
              className="rounded border border-red-300 bg-white px-2 py-0.5 font-medium text-red-700 hover:bg-red-100 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        <OSITable
          osis={osis}
          loading={loading}
          fetching={fetching}
          onCommentsClick={handleCommentsClick}
          selectedOSI={selectedOSI}
          canChangeStatus={canChangeStatus}
          statuses={statuses}
          onStatusChange={handleStatusChange}
          onSessionStatusChange={canChangeStatus ? handleSessionStatusChange : undefined}
          canHideForClient={canHideForClient}
          onToggleHidden={canHideForClient ? handleToggleHidden : undefined}
          canAccessSatisfaccion={canAccessSatisfaccion}
          onNotasUpdated={handleNotasUpdated}
          seleccion={puede_lote ? seleccion : undefined}
        />

        <div className="mt-4">
          <OSIPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalCount={totalCount}
            itemsPerPage={itemsPerPage}
            onPageChange={handlePageChange}
            onItemsPerPageChange={handleItemsPerPageChange}
            loading={loading}
            fetching={fetching}
          />
        </div>
      </div>

      <OSICommentsSheet
        osi={selectedOSI}
        open={sidebarOpen}
        onClose={handleSidebarClose}
      />
      {puede_lote ? (
        <ConsultaOSILote seleccion={seleccion} permisos={permisosSesion} hoy={hoy} onDone={refreshData} />
      ) : null}
    </div>
  );
}
