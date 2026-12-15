"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  KeyRound,
  Plus,
  Search,
  Building2,
  MapPin,
  Eye,
  EyeOff,
  Copy,
  Check,
  QrCode,
  Pencil,
  Power,
  Trash2,
  Loader2,
  RefreshCw,
  ImagePlus,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Lock,
} from "lucide-react";
import {
  getCredentialsDirectoryAction,
  revealClientePasswordAction,
  updateClienteCredentials,
  deleteClienteCredentials,
} from "@/actions/credenciales-clientes";
import type {
  City,
  ClienteCompanyOption,
  ClienteCredentialDirectoryRow,
  Sede,
} from "@/types/credenciales-clientes";
import { GiftQrModal } from "./components/GiftQrModal";
import { CredentialFormModal } from "./components/CredentialFormModal";
import { EmpresaLogoModal } from "./components/EmpresaLogoModal";

interface CredencialesClientProps {
  capacitacionBaseUrl: string;
}

type StatusFilter = "todos" | "activos" | "inactivos";

export default function CredencialesClient({
  capacitacionBaseUrl,
}: CredencialesClientProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<{
    message: string;
    copyBlock?: string;
  } | null>(null);

  const [credentials, setCredentials] = useState<ClienteCredentialDirectoryRow[]>([]);
  const [companies, setCompanies] = useState<ClienteCompanyOption[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [sedes, setSedes] = useState<Sede[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState<number | "all">("all");
  const [scopeFilter, setScopeFilter] = useState<string>("all"); // "all" | "full" | "sede:<id>" | "city:<id>"
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");

  // Revealed passwords cache (explicitly loaded per row on staff click)
  const [revealedPasswords, setRevealedPasswords] = useState<Record<number, string>>({});
  const [revealingId, setRevealingId] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Modals
  const [qrCredential, setQrCredential] =
    useState<ClienteCredentialDirectoryRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCredential, setEditingCredential] =
    useState<ClienteCredentialDirectoryRow | null>(null);
  const [logoModalEmpresaId, setLogoModalEmpresaId] = useState<number | null>(
    null,
  );
  const [logoModalOpen, setLogoModalOpen] = useState(false);

  const loadDirectory = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);

    const res = await getCredentialsDirectoryAction();
    if (res.error || !res.data) {
      setError(res.error || "No se pudo cargar el directorio de credenciales.");
    } else {
      setCredentials(res.data.credentials);
      setCompanies(res.data.companies);
      setCities(res.data.cities);
      setSedes(res.data.sedes);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadDirectory(true);
  }, [loadDirectory]);

  // Companies that currently have credentials (for quick dropdown filtering)
  const companiesWithCreds = useMemo(() => {
    const map = new Map<number, { id: number; razon_social: string; rif: string }>();
    for (const c of credentials) {
      if (!map.has(c.empresa_id)) {
        map.set(c.empresa_id, {
          id: c.empresa_id,
          razon_social: c.empresa_nombre,
          rif: c.empresa_rif,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.razon_social.localeCompare(b.razon_social, "es"),
    );
  }, [credentials]);

  // Distinct sede & city options present on existing credentials
  const scopeOptions = useMemo(() => {
    const sedeOpts = new Map<number, string>();
    const cityOpts = new Map<number, string>();
    for (const c of credentials) {
      if (companyFilter !== "all" && c.empresa_id !== companyFilter) continue;
      for (const s of c.sedes) {
        sedeOpts.set(s.id, s.nombre_sede);
      }
      if (c.id_ciudad && c.ciudad_nombre) {
        cityOpts.set(c.id_ciudad, c.ciudad_nombre);
      }
    }
    return {
      sedes: Array.from(sedeOpts.entries())
        .map(([id, label]) => ({ id, label }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
      cities: Array.from(cityOpts.entries())
        .map(([id, label]) => ({ id, label }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    };
  }, [credentials, companyFilter]);

  const filteredCredentials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return credentials.filter((c) => {
      if (statusFilter === "activos" && !c.is_active) return false;
      if (statusFilter === "inactivos" && c.is_active) return false;

      if (companyFilter !== "all" && c.empresa_id !== companyFilter) {
        return false;
      }

      if (scopeFilter === "full") {
        if ((c.id_sede && c.id_sede.length > 0) || c.id_ciudad) return false;
      } else if (scopeFilter.startsWith("sede:")) {
        const sid = Number(scopeFilter.slice(5));
        if (!c.id_sede?.includes(sid)) return false;
      } else if (scopeFilter.startsWith("city:")) {
        const cid = Number(scopeFilter.slice(5));
        if (c.id_ciudad !== cid) return false;
      }

      if (q) {
        const haystack = [
          c.username,
          c.display_name || "",
          c.empresa_nombre,
          c.empresa_rif,
          c.ciudad_nombre || "",
          ...c.sedes.map((s) => s.nombre_sede),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [credentials, searchQuery, companyFilter, scopeFilter, statusFilter]);

  const stats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    const empSet = new Set<number>();
    for (const c of credentials) {
      empSet.add(c.empresa_id);
      if (c.is_active) active++;
      else inactive++;
    }
    return {
      total: credentials.length,
      empresas: empSet.size,
      active,
      inactive,
    };
  }, [credentials]);

  const hasFilters =
    Boolean(searchQuery.trim()) ||
    companyFilter !== "all" ||
    scopeFilter !== "all" ||
    statusFilter !== "todos";

  const resetFilters = () => {
    setSearchQuery("");
    setCompanyFilter("all");
    setScopeFilter("all");
    setStatusFilter("todos");
  };

  const markCopied = (key: string) => {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const handleToggleRevealPassword = async (cred: ClienteCredentialDirectoryRow) => {
    if (revealedPasswords[cred.id] !== undefined) {
      setRevealedPasswords((prev) => {
        const next = { ...prev };
        delete next[cred.id];
        return next;
      });
      return;
    }

    setRevealingId(cred.id);
    setError(null);
    const res = await revealClientePasswordAction(cred.id);
    setRevealingId(null);

    if (res.error) {
      setError(res.error);
    } else if (res.password !== undefined) {
      setRevealedPasswords((prev) => ({ ...prev, [cred.id]: res.password! }));
    } else if (res.unavailable) {
      setError(
        `La contraseña de "${cred.username}" aún no es recuperable (se guardará al editarla o cuando el cliente inicie sesión).`,
      );
    }
  };

  const handleCopyPassword = async (cred: ClienteCredentialDirectoryRow) => {
    let pwd = revealedPasswords[cred.id];
    if (pwd === undefined) {
      setRevealingId(cred.id);
      const res = await revealClientePasswordAction(cred.id);
      setRevealingId(null);
      if (res.error || !res.password) {
        setError(
          res.error ||
            `La contraseña de "${cred.username}" no está guardada aún. Edita la cuenta para establecer una.`,
        );
        return;
      }
      pwd = res.password;
      setRevealedPasswords((prev) => ({ ...prev, [cred.id]: pwd! }));
    }
    await navigator.clipboard.writeText(pwd);
    markCopied(`pwd-${cred.id}`);
  };

  const handleCopyAccessBundle = async (cred: ClienteCredentialDirectoryRow) => {
    let pwd = revealedPasswords[cred.id];
    if (pwd === undefined && cred.has_saved_password) {
      setRevealingId(cred.id);
      const res = await revealClientePasswordAction(cred.id);
      setRevealingId(null);
      if (res.password) {
        pwd = res.password;
        setRevealedPasswords((prev) => ({ ...prev, [cred.id]: pwd! }));
      }
    }

    const portalUrl = cred.qr_token
      ? `${capacitacionBaseUrl}/portal/cliente/acceso/${cred.qr_token}`
      : `${capacitacionBaseUrl}/portal/cliente/login`;

    const lines = [
      `Portal de Clientes — ${cred.empresa_nombre}`,
      `Usuario: ${cred.username}`,
      ...(pwd ? [`Contraseña: ${pwd}`] : []),
      `Acceso directo: ${portalUrl}`,
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    markCopied(`bundle-${cred.id}`);
  };

  const handleToggleActive = async (cred: ClienteCredentialDirectoryRow) => {
    setTogglingId(cred.id);
    setError(null);
    const res = await updateClienteCredentials(cred.id, {
      is_active: !cred.is_active,
    });
    setTogglingId(null);
    if (res.error) {
      setError(res.error);
    } else {
      setCredentials((prev) =>
        prev.map((item) =>
          item.id === cred.id ? { ...item, is_active: !cred.is_active } : item,
        ),
      );
      if (qrCredential?.id === cred.id) {
        setQrCredential((prev) =>
          prev ? { ...prev, is_active: !cred.is_active } : null,
        );
      }
    }
  };

  const handleDelete = async (cred: ClienteCredentialDirectoryRow) => {
    const confirmed = window.confirm(
      `¿Eliminar permanentemente la credencial "${cred.username}" (${cred.empresa_nombre})?\n\nEl cliente perderá acceso inmediato y sus QRs dejarán de funcionar.`,
    );
    if (!confirmed) return;

    setError(null);
    const res = await deleteClienteCredentials(cred.id);
    if (res.error) {
      setError(res.error);
    } else {
      setCredentials((prev) => prev.filter((item) => item.id !== cred.id));
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-700 text-white shadow-xs">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Credenciales de Clientes
              </h1>
              <p className="text-sm text-slate-500">
                Directorio aislado del Portal de Clientes · gestión de
                contraseñas y QR para acceso rápido al portal de clientes.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadDirectory(false)}
            disabled={refreshing}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Actualizar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLogoModalEmpresaId(
                companyFilter !== "all" ? companyFilter : null,
              );
              setLogoModalOpen(true);
            }}
            className="gap-1.5"
          >
            <ImagePlus className="h-3.5 w-3.5 text-cyan-700" />
            Logos de Empresas
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingCredential(null);
              setFormOpen(true);
            }}
            className="gap-1.5 bg-cyan-700 text-white hover:bg-cyan-800"
          >
            <Plus className="h-4 w-4" />
            Nueva Credencial
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Cuentas</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            En {stats.empresas} {stats.empresas === 1 ? "empresa" : "empresas"}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4 shadow-xs">
          <p className="text-xs font-medium text-emerald-700">Activas</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">
            {stats.active}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-600/80">
            Con acceso habilitado
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Inactivas</p>
          <p className="mt-1 text-2xl font-bold text-slate-700">
            {stats.inactive}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Suspendidas temporalmente
          </p>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-medium text-red-700 hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{bannerSuccess.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {bannerSuccess.copyBlock && (
              <Button
                type="button"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(bannerSuccess.copyBlock!);
                  markCopied("banner");
                }}
                className="h-7 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
              >
                {copiedKey === "banner" ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar credenciales
                  </>
                )}
              </Button>
            )}
            <button
              type="button"
              onClick={() => setBannerSuccess(null)}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search input */}
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por usuario, área, empresa, RIF o sede..."
              className="h-9 pl-9 text-sm"
            />
          </div>

          {/* Company filter */}
          <div className="md:col-span-4">
            <select
              value={companyFilter}
              onChange={(e) => {
                const next =
                  e.target.value === "all" ? "all" : Number(e.target.value);
                setCompanyFilter(next);
                setScopeFilter("all");
              }}
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            >
              <option value="all">
                Todas las empresas ({companiesWithCreds.length})
              </option>
              {companiesWithCreds.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.razon_social} ({c.rif})
                </option>
              ))}
            </select>
          </div>

          {/* Sede / City filter */}
          <div className="md:col-span-3">
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            >
              <option value="all">Todas las sedes / ciudades</option>
              <option value="full">Empresa completa (sin restricción)</option>
              {scopeOptions.sedes.length > 0 && (
                <optgroup label="Por Sede">
                  {scopeOptions.sedes.map((s) => (
                    <option key={`sede-${s.id}`} value={`sede:${s.id}`}>
                      Sede: {s.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {scopeOptions.cities.length > 0 && (
                <optgroup label="Por Ciudad">
                  {scopeOptions.cities.map((c) => (
                    <option key={`city-${c.id}`} value={`city:${c.id}`}>
                      Ciudad: {c.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todos", label: `Todos (${stats.total})` },
                { id: "activos", label: `Activos (${stats.active})` },
                { id: "inactivos", label: `Inactivos (${stats.inactive})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === pill.id
                    ? "border-cyan-300 bg-cyan-50 text-cyan-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>
              Mostrando{" "}
              <strong className="text-slate-800">
                {filteredCredentials.length}
              </strong>{" "}
              de {credentials.length} credenciales
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-medium text-cyan-700 hover:text-cyan-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-700" />
            <p className="mt-2 text-sm text-slate-500">
              Cargando directorio de credenciales...
            </p>
          </div>
        ) : filteredCredentials.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <KeyRound className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {credentials.length === 0
                ? "Aún no hay credenciales creadas"
                : "No hay credenciales que coincidan con los filtros"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {credentials.length === 0
                ? "Crea la primera cuenta de cliente con el botón Nueva Credencial."
                : "Prueba limpiando la búsqueda o cambiando los filtros."}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredCredentials.map((cred) => {
                const revealed = revealedPasswords[cred.id];
                const isRevealing = revealingId === cred.id;

                return (
                  <div
                    key={cred.id}
                    className={`space-y-3 p-4 ${
                      !cred.is_active ? "bg-slate-50/60 opacity-80" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setLogoModalEmpresaId(cred.empresa_id);
                            setLogoModalOpen(true);
                          }}
                          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white"
                          title="Gestionar logo de empresa"
                        >
                          {cred.empresa_logo_url ? (
                            <img
                              src={cred.empresa_logo_url}
                              alt={cred.empresa_nombre}
                              className="h-full w-full object-contain p-0.5"
                            />
                          ) : (
                            <Building2 className="h-4 w-4 text-slate-400" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {cred.empresa_nombre}
                          </p>
                          <p className="text-xs text-slate-500">
                            {cred.empresa_rif}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          cred.is_active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {cred.is_active ? "Activo" : "Inactivo"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-slate-900">
                          {cred.username}
                        </span>
                        {cred.display_name && (
                          <p className="truncate text-[11px] text-slate-500">
                            {cred.display_name}
                          </p>
                        )}
                      </div>
                      {cred.sedes.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] text-blue-700">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {cred.sedes.length === 1
                            ? cred.sedes[0].nombre_sede
                            : `${cred.sedes.length} sedes`}
                        </span>
                      ) : cred.ciudad_nombre ? (
                        <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {cred.ciudad_nombre}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Todas las sedes
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {cred.has_saved_password ? (
                        <div className="flex min-w-0 items-center gap-1">
                          <code className="truncate rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800">
                            {revealed !== undefined ? revealed : "••••••••••"}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleToggleRevealPassword(cred)}
                            disabled={isRevealing}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                            title={revealed !== undefined ? "Ocultar" : "Mostrar"}
                          >
                            {isRevealing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : revealed !== undefined ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyPassword(cred)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                            title="Copiar contraseña"
                          >
                            {copiedKey === `pwd-${cred.id}` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCredential(cred);
                            setFormOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800"
                        >
                          <Lock className="h-3 w-3" />
                          Definir o esperar login
                        </button>
                      )}

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyAccessBundle(cred)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                          title="Copiar acceso"
                        >
                          {copiedKey === `bundle-${cred.id}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-slate-500" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrCredential(cred)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700"
                          title="QR para acceso rápido a portal de clientes"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          QR
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCredential(cred);
                            setFormOpen(true);
                          }}
                          className="rounded-md p-1.5 text-blue-600 hover:bg-blue-50"
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cred)}
                          disabled={togglingId === cred.id}
                          className="rounded-md p-1.5 hover:bg-slate-100"
                          title={cred.is_active ? "Desactivar" : "Activar"}
                        >
                          <Power
                            className={`h-4 w-4 ${
                              cred.is_active ? "text-emerald-600" : "text-slate-400"
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(cred)}
                          className="rounded-md p-1.5 text-red-500 hover:bg-red-50"
                          title="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Usuario / Área</th>
                  <th className="px-4 py-3">Alcance (Sede / Ciudad)</th>
                  <th className="px-4 py-3">Contraseña</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCredentials.map((cred) => {
                  const revealed = revealedPasswords[cred.id];
                  const isRevealing = revealingId === cred.id;

                  return (
                    <tr
                      key={cred.id}
                      className={`transition-colors hover:bg-slate-50/70 ${
                        !cred.is_active ? "bg-slate-50/40 opacity-75" : ""
                      }`}
                    >
                      {/* Empresa */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setLogoModalEmpresaId(cred.empresa_id);
                              setLogoModalOpen(true);
                            }}
                            title="Gestionar logo de empresa"
                            className="group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs hover:border-cyan-400"
                          >
                            {cred.empresa_logo_url ? (
                              <img
                                src={cred.empresa_logo_url}
                                alt={cred.empresa_nombre}
                                className="h-full w-full object-contain p-0.5"
                              />
                            ) : (
                              <Building2 className="h-4 w-4 text-slate-400 group-hover:text-cyan-600" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {cred.empresa_nombre}
                            </p>
                            <p className="text-xs text-slate-500">
                              {cred.empresa_rif}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Usuario */}
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {cred.username}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              cred.is_active
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {cred.is_active ? "Activo" : "Inactivo"}
                          </span>
                        </div>
                        {cred.display_name && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {cred.display_name}
                          </p>
                        )}
                      </td>

                      {/* Alcance */}
                      <td className="px-4 py-3 align-top">
                        {cred.sedes.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {cred.sedes.slice(0, 2).map((s) => (
                              <span
                                key={s.id}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                              >
                                <MapPin className="h-3 w-3 shrink-0" />
                                {s.nombre_sede}
                              </span>
                            ))}
                            {cred.sedes.length > 2 && (
                              <span
                                title={cred.sedes
                                  .map((s) => s.nombre_sede)
                                  .join(", ")}
                                className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                              >
                                +{cred.sedes.length - 2} más
                              </span>
                            )}
                          </div>
                        ) : cred.ciudad_nombre ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {cred.ciudad_nombre}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Todas las sedes
                          </span>
                        )}
                      </td>

                      {/* Contraseña */}
                      <td className="whitespace-nowrap px-4 py-3 align-top">
                        {cred.has_saved_password ? (
                          <div className="flex items-center gap-1.5">
                            <code className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800">
                              {revealed !== undefined ? revealed : "••••••••••"}
                            </code>
                            <button
                              type="button"
                              onClick={() => handleToggleRevealPassword(cred)}
                              disabled={isRevealing}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                              title={
                                revealed !== undefined
                                  ? "Ocultar contraseña"
                                  : "Mostrar contraseña"
                              }
                            >
                              {isRevealing ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : revealed !== undefined ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPassword(cred)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title="Copiar contraseña"
                            >
                              {copiedKey === `pwd-${cred.id}` ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCredential(cred);
                              setFormOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                            title="Se guarda automáticamente cuando el cliente inicie sesión o al asignar una contraseña aquí."
                          >
                            <Lock className="h-3 w-3" />
                            Pendiente (definir o esperar login)
                          </button>
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopyAccessBundle(cred)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Copiar usuario, contraseña y enlace directo"
                          >
                            {copiedKey === `bundle-${cred.id}` ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-slate-500" />
                                Acceso
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQrCredential(cred)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                            title="QR para acceso rápido a portal de clientes"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            QR
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCredential(cred);
                              setFormOpen(true);
                            }}
                            className="rounded-md p-1.5 text-blue-600 hover:bg-blue-50"
                            title="Editar credencial"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(cred)}
                            disabled={togglingId === cred.id}
                            className="rounded-md p-1.5 hover:bg-slate-100 disabled:opacity-50"
                            title={cred.is_active ? "Desactivar" : "Activar"}
                          >
                            <Power
                              className={`h-4 w-4 ${
                                cred.is_active
                                  ? "text-emerald-600"
                                  : "text-slate-400"
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cred)}
                            className="rounded-md p-1.5 text-red-500 hover:bg-red-50"
                            title="Eliminar permanentemente"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Modals */}
      <GiftQrModal
        credential={qrCredential}
        capacitacionBaseUrl={capacitacionBaseUrl}
        onClose={() => setQrCredential(null)}
        onTokenRegenerated={(credId, newToken) => {
          setCredentials((prev) =>
            prev.map((c) => (c.id === credId ? { ...c, qr_token: newToken } : c)),
          );
          setQrCredential((prev) =>
            prev && prev.id === credId ? { ...prev, qr_token: newToken } : prev,
          );
          setBannerSuccess({
            message: "Enlace QR regenerado correctamente.",
          });
        }}
      />

      <CredentialFormModal
        open={formOpen}
        editingCredential={editingCredential}
        defaultEmpresaId={companyFilter !== "all" ? companyFilter : null}
        companies={companies}
        cities={cities}
        sedes={sedes}
        onClose={() => setFormOpen(false)}
        onSaved={({ mode, username, password, empresaNombre }) => {
          const loginUrl = `${capacitacionBaseUrl}/portal/cliente/login`;
          const copyBlock = password
            ? `Portal de Clientes — ${empresaNombre}\nUsuario: ${username}\nContraseña: ${password}\nURL: ${loginUrl}`
            : undefined;
          setBannerSuccess({
            message:
              mode === "create"
                ? `Credencial "${username}" creada para ${empresaNombre}.`
                : `Credencial "${username}" actualizada.`,
            copyBlock,
          });
          setRevealedPasswords({});
          loadDirectory(false);
        }}
      />

      <EmpresaLogoModal
        open={logoModalOpen}
        initialEmpresaId={logoModalEmpresaId}
        companies={companies}
        onClose={() => setLogoModalOpen(false)}
        onLogoUpdated={(empId, logoUrl) => {
          setCompanies((prev) =>
            prev.map((c) => (c.id === empId ? { ...c, logo_url: logoUrl } : c)),
          );
          setCredentials((prev) =>
            prev.map((c) =>
              c.empresa_id === empId ? { ...c, empresa_logo_url: logoUrl } : c,
            ),
          );
          setBannerSuccess({
            message: logoUrl
              ? "Logo de empresa actualizado."
              : "Logo de empresa eliminado.",
          });
        }}
      />
    </div>
  );
}
