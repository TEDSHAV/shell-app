"use client";

import { useState, useRef, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Building2,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import {
  uploadEmpresaLogoAction,
  removeEmpresaLogoAction,
} from "@/actions/credenciales-clientes";
import { compressImage } from "@/lib/image-compression";
import type { ClienteCompanyOption } from "@/types/credenciales-clientes";
import { CompanyCombobox } from "./CompanyCombobox";

interface EmpresaLogoModalProps {
  open: boolean;
  initialEmpresaId: number | null;
  companies: ClienteCompanyOption[];
  onClose: () => void;
  onLogoUpdated: (empresaId: number, logoUrl: string | null) => void;
}

export function EmpresaLogoModal({
  open,
  initialEmpresaId,
  companies,
  onClose,
  onLogoUpdated,
}: EmpresaLogoModalProps) {
  const [selectedEmpresaId, setSelectedEmpresaId] = useState<number | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeEmpresaId = selectedEmpresaId ?? initialEmpresaId;
  const activeCompany = useMemo(
    () => companies.find((c) => c.id === activeEmpresaId) || null,
    [companies, activeEmpresaId],
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeCompany) return;
    setUploading(true);
    setError(null);
    try {
      const compressed = await compressImage(file, 200, 0.8);
      const result = await uploadEmpresaLogoAction(activeCompany.id, compressed);
      if (result.error) {
        setError(result.error);
      } else {
        onLogoUpdated(activeCompany.id, result.logoUrl ?? null);
      }
    } catch {
      setError("Error al procesar la imagen del logo.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    if (!activeCompany) return;
    setRemoving(true);
    setError(null);
    try {
      const result = await removeEmpresaLogoAction(activeCompany.id);
      if (result.error) {
        setError(result.error);
      } else {
        onLogoUpdated(activeCompany.id, null);
      }
    } catch {
      setError("Error al eliminar el logo.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setSelectedEmpresaId(null);
          setError(null);
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-lg overflow-visible">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-cyan-600" />
            Logos del Portal de Clientes
          </DialogTitle>
          <DialogDescription>
            El logo de la empresa se muestra en la pantalla de acceso rápido y
            en el panel del cliente.
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <CompanyCombobox
            companies={companies}
            value={activeEmpresaId}
            onChange={(id) => {
              setSelectedEmpresaId(id);
              setError(null);
            }}
            placeholder="Buscar empresa por nombre o RIF..."
            showLogoBadge
          />

          {activeCompany && (
            <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {activeCompany.logo_url ? (
                  <img
                    src={activeCompany.logo_url}
                    alt={activeCompany.razon_social}
                    className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1.5 shadow-xs"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                    <Building2 className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {activeCompany.razon_social}
                  </p>
                  <p className="text-xs text-slate-500">{activeCompany.rif}</p>
                </div>
              </div>

              <div className="flex flex-row gap-2 sm:flex-col">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 gap-1.5 text-xs"
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : activeCompany.logo_url ? (
                    <Upload className="h-3.5 w-3.5" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  {activeCompany.logo_url ? "Cambiar" : "Subir logo"}
                </Button>
                {activeCompany.logo_url && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={removing}
                    onClick={handleRemoveLogo}
                    className="flex-1 gap-1.5 border-red-200 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    {removing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Eliminar
                  </Button>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
