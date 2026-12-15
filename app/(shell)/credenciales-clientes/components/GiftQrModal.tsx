"use client";

import { useState, useEffect, useCallback } from "react";
import QRCode from "qrcode";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  QrCode,
  Download,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Printer,
  ShieldAlert,
  Loader2,
  Building2,
  FileCode2,
  Image as ImageIcon,
} from "lucide-react";
import { regenerateClienteQrTokenAction } from "@/actions/credenciales-clientes";
import type { ClienteCredentialDirectoryRow } from "@/types/credenciales-clientes";

interface GiftQrModalProps {
  credential: ClienteCredentialDirectoryRow | null;
  capacitacionBaseUrl: string;
  onClose: () => void;
  onTokenRegenerated: (credentialId: number, newToken: string) => void;
}

export function GiftQrModal({
  credential,
  capacitacionBaseUrl,
  onClose,
  onTokenRegenerated,
}: GiftQrModalProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const portalQrUrl = credential?.qr_token
    ? `${capacitacionBaseUrl}/portal/cliente/acceso/${credential.qr_token}`
    : "";

  useEffect(() => {
    let active = true;
    if (!portalQrUrl) {
      setSvgMarkup("");
      return;
    }

    QRCode.toString(portalQrUrl, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch((err) => {
        console.error("Error generating QR SVG:", err);
        if (active) setError("No se pudo generar la vista previa del QR.");
      });

    return () => {
      active = false;
    };
  }, [portalQrUrl]);

  const slugBase = credential
    ? `${credential.username}-${credential.empresa_rif}`
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
    : "cliente";

  const handleDownloadSvg = useCallback(async () => {
    if (!portalQrUrl) return;
    try {
      const svg = await QRCode.toString(portalQrUrl, {
        type: "svg",
        errorCorrectionLevel: "M",
        margin: 2,
        width: 1024,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });
      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `qr-portal-${slugBase}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Error al exportar el QR vectorial SVG.");
    }
  }, [portalQrUrl, slugBase]);

  const handleDownloadPng = useCallback(async () => {
    if (!portalQrUrl) return;
    try {
      const dataUrl = await QRCode.toDataURL(portalQrUrl, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 1200,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `qr-portal-${slugBase}-1200px.png`;
      a.click();
    } catch {
      setError("Error al exportar el QR en PNG.");
    }
  }, [portalQrUrl, slugBase]);

  const handleDownloadPrintCard = useCallback(async () => {
    if (!credential || !portalQrUrl) return;
    setDownloadingCard(true);
    setError(null);
    try {
      const qrDataUrl = await QRCode.toDataURL(portalQrUrl, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 720,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });

      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1520;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas no disponible");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

      ctx.fillStyle = "#059669";
      ctx.fillRect(24, 24, canvas.width - 48, 22);

      ctx.textAlign = "center";
      ctx.fillStyle = "#059669";
      ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "PORTAL DE CLIENTES · SHA DE VENEZUELA",
        canvas.width / 2,
        125,
      );

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 42px system-ui, -apple-system, sans-serif";
      const words = credential.empresa_nombre.split(/\s+/);
      const lines: string[] = [];
      let current = "";
      for (const w of words) {
        const test = current ? `${current} ${w}` : w;
        if (ctx.measureText(test).width > 980 && current) {
          lines.push(current);
          current = w;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
      const displayLines = lines.slice(0, 2);
      displayLines.forEach((line, idx) => {
        ctx.fillText(line, canvas.width / 2, 200 + idx * 52);
      });

      const subY = 200 + displayLines.length * 52 + 12;
      const scopeLabel =
        credential.display_name ||
        (credential.sedes.length > 0
          ? credential.sedes.map((s) => s.nombre_sede).join(" · ")
          : credential.ciudad_nombre || "Acceso Empresarial");
      ctx.fillStyle = "#475569";
      ctx.font = "500 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(scopeLabel.slice(0, 62), canvas.width / 2, subY);

      const qrBoxSize = 760;
      const qrX = (canvas.width - qrBoxSize) / 2;
      const qrY = 390;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(qrX - 30, qrY - 30, qrBoxSize + 60, qrBoxSize + 60);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 3;
      ctx.strokeRect(qrX - 30, qrY - 30, qrBoxSize + 60, qrBoxSize + 60);

      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = qrDataUrl;
      });
      ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 32px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Escanea para consultar tus documentos",
        canvas.width / 2,
        1255,
      );

      ctx.fillStyle = "#475569";
      ctx.font = "400 26px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Certificados · Carnets PVC · Informes Técnicos",
        canvas.width / 2,
        1305,
      );

      ctx.fillStyle = "#059669";
      ctx.font = "600 24px monospace";
      ctx.fillText(`Usuario: ${credential.username}`, canvas.width / 2, 1375);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "400 20px system-ui, -apple-system, sans-serif";
      ctx.fillText(portalQrUrl, canvas.width / 2, 1435);

      const cardUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = cardUrl;
      a.download = `tarjeta-qr-${slugBase}.png`;
      a.click();
    } catch {
      setError("No se pudo generar la tarjeta imprimible.");
    } finally {
      setDownloadingCard(false);
    }
  }, [credential, portalQrUrl, slugBase]);

  const handleCopyUrl = async () => {
    if (!portalQrUrl) return;
    await navigator.clipboard.writeText(portalQrUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleRegenerateToken = async () => {
    if (!credential) return;
    const confirmed = window.confirm(
      `¿Regenerar el enlace QR de "${credential.username}"?\n\nATENCIÓN: Los materiales o códigos QR ya impresos con el enlace anterior dejarán de funcionar inmediatamente.`,
    );
    if (!confirmed) return;

    setRegenerating(true);
    setError(null);
    const res = await regenerateClienteQrTokenAction(credential.id);
    setRegenerating(false);

    if (res.error) {
      setError(res.error);
    } else if (res.qrToken) {
      onTokenRegenerated(credential.id, res.qrToken);
    }
  };

  return (
    <Dialog open={Boolean(credential)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg overflow-x-hidden p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <QrCode className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>QR para Acceso Rápido al Portal de Clientes</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Enlace permanente independiente de la contraseña: si la clave
            cambia en el futuro, los QR impresos siguen funcionando.
          </DialogDescription>
        </DialogHeader>

        {credential && (
          <div className="min-w-0 w-full space-y-4">
            {/* Branded context strip */}
            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              {credential.empresa_logo_url ? (
                <img
                  src={credential.empresa_logo_url}
                  alt={credential.empresa_nombre}
                  className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                  <Building2 className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {credential.empresa_nombre}
                </p>
                <p className="truncate text-xs text-slate-500">
                  Usuario:{" "}
                  <span className="font-mono font-medium text-slate-700">
                    {credential.username}
                  </span>
                  {credential.display_name
                    ? ` · ${credential.display_name}`
                    : ""}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  credential.is_active
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {credential.is_active ? "Activo" : "Inactivo"}
              </span>
            </div>

            {!credential.is_active && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Esta cuenta está inactiva. Mientras permanezca inactiva, al
                  escanear el QR se mostrará como enlace deshabilitado.
                </span>
              </div>
            )}

            {/* Live QR SVG preview + wrapped URL bar */}
            <div className="flex min-w-0 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              {svgMarkup ? (
                <div
                  className="h-44 w-44 overflow-hidden rounded-xl border border-slate-100 bg-white p-2 shadow-xs sm:h-48 sm:w-48 [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center text-xs text-slate-400 sm:h-48 sm:w-48">
                  Generando código QR...
                </div>
              )}

              <div className="mt-4 flex w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <code className="min-w-0 flex-1 break-all text-[11px] leading-snug text-slate-700 sm:text-xs">
                  {portalQrUrl}
                </code>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200/70"
                    title="Copiar enlace"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="hidden sm:inline">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Copiar</span>
                      </>
                    )}
                  </button>
                  <a
                    href={portalQrUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                    title="Probar enlace en nueva pestaña"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Download options with crystal-clear explanations */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Elige el formato a descargar
              </p>

              <button
                type="button"
                onClick={handleDownloadSvg}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <FileCode2 className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                    QR Vector (SVG) —{" "}
                    <span className="font-normal text-blue-700">
                      Ideal para diseño e imprenta
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Solo el código QR en formato vectorial editable (no se
                    pixela al ampliar; para grabado láser, serigrafía o artes).
                  </p>
                </div>
                <Download className="h-4 w-4 shrink-0 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <ImageIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                    QR Alta Resolución (PNG) —{" "}
                    <span className="font-normal text-slate-600">
                      Imagen lista 1200×1200 px
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Solo el código QR como imagen nítida para pegar en Word,
                    Canva, presentaciones o correos.
                  </p>
                </div>
                <Download className="h-4 w-4 shrink-0 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleDownloadPrintCard}
                disabled={downloadingCard}
                className="flex w-full items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  {downloadingCard ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-emerald-950 sm:text-sm">
                    Tarjeta Lista para Imprimir (PNG)
                  </p>
                  <p className="text-[11px] text-emerald-800/80">
                    Arte completo listo con el nombre de la empresa, usuario,
                    QR e instrucciones de escaneo (sin editar nada adicional).
                  </p>
                </div>
                <Download className="h-4 w-4 shrink-0 text-emerald-700" />
              </button>
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-[11px] text-slate-400">
                Si un material impreso se extravía, puedes invalidar el enlace
                actual.
              </span>
              <button
                type="button"
                onClick={handleRegenerateToken}
                disabled={regenerating}
                className="inline-flex shrink-0 items-center gap-1 self-start font-medium text-amber-700 hover:text-amber-900 disabled:opacity-50 sm:self-auto"
              >
                {regenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Regenerar QR
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
