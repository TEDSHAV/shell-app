"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  KeyRound,
  Loader2,
  Eye,
  EyeOff,
  Wand2,
  Search,
  AlertCircle,
} from "lucide-react";
import {
  createClienteCredentials,
  updateClienteCredentials,
  revealClientePasswordAction,
} from "@/actions/credenciales-clientes";
import type {
  City,
  ClienteCompanyOption,
  ClienteCredentialDirectoryRow,
  Sede,
} from "@/types/credenciales-clientes";

interface CredentialFormModalProps {
  open: boolean;
  editingCredential: ClienteCredentialDirectoryRow | null;
  defaultEmpresaId?: number | null;
  companies: ClienteCompanyOption[];
  cities: City[];
  sedes: Sede[];
  onClose: () => void;
  onSaved: (meta: {
    mode: "create" | "edit";
    username: string;
    password?: string;
    empresaNombre: string;
  }) => void;
}

function generateStrongPassword(length = 10): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$";
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join("");
}

export function CredentialFormModal({
  open,
  editingCredential,
  defaultEmpresaId = null,
  companies,
  cities,
  sedes,
  onClose,
  onSaved,
}: CredentialFormModalProps) {
  const isEdit = Boolean(editingCredential);
  const [empresaId, setEmpresaId] = useState<number | null>(null);
  const [companySearch, setCompanySearch] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingCurrentPassword, setLoadingCurrentPassword] = useState(false);
  const [currentPasswordHint, setCurrentPasswordHint] = useState<string | null>(null);
  const [cityId, setCityId] = useState<number | null>(null);
  const [sedeIds, setSedeIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowPassword(false);
    setCompanySearch("");

    if (editingCredential) {
      setEmpresaId(editingCredential.empresa_id);
      setUsername(editingCredential.username);
      setDisplayName(editingCredential.display_name || "");
      setPassword("");
      setCityId(editingCredential.id_ciudad ?? null);
      setSedeIds(editingCredential.id_sede || []);

      if (editingCredential.has_saved_password) {
        setLoadingCurrentPassword(true);
        setCurrentPasswordHint(null);
        revealClientePasswordAction(editingCredential.id)
          .then((res) => {
            if (res.password) {
              setCurrentPasswordHint(
                "La contraseña actual está guardada; déjala igual o modifícala si deseas cambiarla.",
              );
              setPassword(res.password);
            } else {
              setCurrentPasswordHint(
                "Deja este campo vacío para mantener la contraseña actual, o escribe una nueva.",
              );
            }
          })
          .finally(() => setLoadingCurrentPassword(false));
      } else {
        setLoadingCurrentPassword(false);
        setCurrentPasswordHint(
          "Esta cuenta fue creada antes del módulo de bóveda. Escribe una nueva contraseña para guardarla recuperable (o déjalo vacío para mantener la actual).",
        );
      }
    } else {
      setEmpresaId(defaultEmpresaId ?? null);
      setUsername("");
      setDisplayName("");
      setPassword("");
      setCityId(null);
      setSedeIds([]);
      setLoadingCurrentPassword(false);
      setCurrentPasswordHint(null);
    }
  }, [open, editingCredential, defaultEmpresaId]);

  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.razon_social.toLowerCase().includes(q) ||
        c.rif.toLowerCase().includes(q),
    );
  }, [companies, companySearch]);

  const empresaSedes = useMemo(
    () => (empresaId ? sedes.filter((s) => s.id_empresa === empresaId) : []),
    [sedes, empresaId],
  );

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === empresaId) || null,
    [companies, empresaId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isEdit && !empresaId) {
      setError("Selecciona una empresa cliente.");
      return;
    }
    if (!username.trim()) {
      setError("El nombre de usuario es requerido.");
      return;
    }
    if (!isEdit && !password) {
      setError("La contraseña es requerida para crear la credencial.");
      return;
    }

    setSaving(true);
    try {
      if (editingCredential) {
        const result = await updateClienteCredentials(editingCredential.id, {
          username: username.trim(),
          display_name: displayName.trim() || null,
          password: password || undefined,
          cityId: cityId || null,
          sedeIds: sedeIds.length > 0 ? sedeIds : null,
        });
        if (result.error) {
          setError(result.error);
          setSaving(false);
          return;
        }
        onSaved({
          mode: "edit",
          username: username.trim(),
          password: password || undefined,
          empresaNombre: editingCredential.empresa_nombre,
        });
      } else if (empresaId) {
        const result = await createClienteCredentials(
          empresaId,
          username.trim(),
          password,
          displayName.trim() || undefined,
          cityId || null,
          sedeIds.length > 0 ? sedeIds : null,
        );
        if (result.error) {
          setError(result.error);
          setSaving(false);
          return;
        }
        onSaved({
          mode: "create",
          username: username.trim(),
          password,
          empresaNombre: selectedCompany?.razon_social || "Empresa",
        });
      }
      onClose();
    } catch {
      setError("Error inesperado al guardar la credencial.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-cyan-600" />
            {isEdit ? "Editar Credencial" : "Nueva Credencial de Cliente"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Actualiza el acceso de ${editingCredential?.empresa_nombre}.`
              : "Crea una cuenta aislada para el Portal de Clientes."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isEdit ? (
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Empresa Cliente</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder="Filtrar empresas por nombre o RIF..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <select
                value={empresaId ?? ""}
                onChange={(e) => {
                  const nextId = e.target.value ? Number(e.target.value) : null;
                  setEmpresaId(nextId);
                  setSedeIds([]);
                }}
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
              >
                <option value="">Seleccionar empresa...</option>
                {filteredCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.razon_social} ({c.rif})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {editingCredential?.empresa_nombre}
              </span>{" "}
              ({editingCredential?.empresa_rif})
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cred-username" className="text-xs font-semibold">
                Usuario
              </Label>
              <Input
                id="cred-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ej: coca.cola.maracaibo"
                autoComplete="off"
                className="h-9 font-mono text-sm"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="cred-display-name" className="text-xs font-semibold">
                Nombre visible / Área (opcional)
              </Label>
              <Input
                id="cred-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ej: Seguridad Industrial"
                autoComplete="off"
                className="h-9 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="cred-password" className="text-xs font-semibold">
                Contraseña
              </Label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongPassword());
                  setShowPassword(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 hover:text-cyan-900"
              >
                <Wand2 className="h-3 w-3" />
                Generar clave segura
              </button>
            </div>
            <div className="relative">
              <Input
                id="cred-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  loadingCurrentPassword
                    ? "Cargando..."
                    : isEdit
                      ? "Dejar vacío para mantener la actual"
                      : "••••••••"
                }
                autoComplete="new-password"
                className="h-9 pr-10 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                tabIndex={-1}
                title={showPassword ? "Ocultar" : "Mostrar"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {currentPasswordHint && (
              <p className="text-[11px] text-slate-500">{currentPasswordHint}</p>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="cred-city" className="text-xs font-semibold">
              Ciudad (opcional)
            </Label>
            <select
              id="cred-city"
              value={cityId ?? ""}
              onChange={(e) =>
                setCityId(e.target.value ? Number(e.target.value) : null)
              }
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            >
              <option value="">Todas las ciudades</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.nombre_ciudad}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              Restringe certificados por ciudad si la empresa no usa sedes.
            </p>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Sedes (opcional)</Label>
            <MultiSelect
              options={empresaSedes.map((s) => ({
                id: s.id,
                label: s.nombre_sede,
              }))}
              selectedIds={sedeIds}
              onChange={setSedeIds}
              placeholder={
                empresaId
                  ? empresaSedes.length > 0
                    ? "Todas las sedes (empresa completa)"
                    : "Esta empresa no tiene sedes registradas"
                  : "Selecciona una empresa primero"
              }
              disabled={!empresaId || empresaSedes.length === 0}
            />
            <p className="text-[11px] text-slate-400">
              Si seleccionas sedes, la cuenta solo verá certificados y reportes
              de esas sedes.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-cyan-700 text-white hover:bg-cyan-800"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Guardando...
                </>
              ) : isEdit ? (
                "Guardar Cambios"
              ) : (
                "Crear Credencial"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
