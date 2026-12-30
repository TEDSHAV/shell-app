"use client";

import { cn } from "@/lib/utils";
import { signInAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { useActionState, useState } from "react";

export function LoginForm({
  className,
  next,
  ...props
}: React.ComponentPropsWithoutRef<"form"> & { next?: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, isPending] = useActionState(signInAction, null);

  return (
    <form
      action={formAction}
      className={cn("flex flex-col gap-5", className)}
      {...props}
    >
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <div className="grid gap-2">
        <Label
          htmlFor="email"
          className="text-[13px] font-semibold text-[#02334C]"
        >
          Correo corporativo
        </Label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
            aria-hidden="true"
          />
          <Input
            id="email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="nombre@shavenezuela.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 rounded-xl border-slate-200 bg-[#F8FAFC] pl-10 pr-3.5 text-sm text-[#090B10] placeholder:text-slate-400 shadow-none transition-all focus-visible:bg-white focus-visible:border-[#02334C] focus-visible:ring-2 focus-visible:ring-[#00B4D8]/20 focus-visible:ring-offset-0"
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label
          htmlFor="password"
          className="text-[13px] font-semibold text-[#02334C]"
        >
          Contraseña
        </Label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
            aria-hidden="true"
          />
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            name="password"
            autoComplete="current-password"
            placeholder="••••••••"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 rounded-xl border-slate-200 bg-[#F8FAFC] pl-10 pr-10 text-sm text-[#090B10] placeholder:text-slate-400 shadow-none transition-all focus-visible:bg-white focus-visible:border-[#02334C] focus-visible:ring-2 focus-visible:ring-[#00B4D8]/20 focus-visible:ring-offset-0"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-[#02334C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B4D8]/30"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="flex justify-end pt-0.5">
          <Link
            href="/auth/forgot-password"
            className="text-xs font-semibold text-[#02334C] hover:text-[#00B4D8] transition-colors"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
      </div>

      {state?.error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200/80 bg-red-50/90 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-500" />
          <span>{state.error}</span>
        </div>
      ) : null}

      <div className="relative mt-1 group">
        {/* Soft diffused prismatic neon halo behind glass button */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-0.5 rounded-[14px] opacity-35 blur-md transition-all duration-300 group-hover:opacity-65 group-focus-within:opacity-60"
          style={{
            background:
              "linear-gradient(105deg, #00B4D8 0%, #7C3AED 52%, #F472B6 100%)",
          }}
        />

        {/* Crisp 1.5px prismatic glass border rim */}
        <div
          className="relative rounded-xl p-[1.5px] transition-transform duration-200 group-hover:-translate-y-[1px] group-active:translate-y-0 group-active:scale-[0.99]"
          style={{
            background:
              "linear-gradient(110deg, rgba(0,180,216,0.9) 0%, rgba(124,58,237,0.58) 50%, rgba(244,114,182,0.85) 100%)",
          }}
        >
          <Button
            type="submit"
            variant="ghost"
            disabled={isPending}
            className="relative h-[46px] w-full overflow-hidden rounded-[10.5px] border-0 bg-transparent bg-gradient-to-b from-white/95 to-[#F1FAFD]/85 backdrop-blur-xl text-sm font-semibold text-[#02334C] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(2,51,76,0.06)] transition-all duration-300 hover:bg-transparent hover:from-white hover:to-[#E8F8FC]/95 hover:text-[#02334C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B4D8]/35 focus-visible:ring-offset-0 disabled:opacity-75"
          >
            {/* Diagonal glass light sweep on hover */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/70 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
            />
            <span className="relative z-10 inline-flex items-center gap-2">
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#00B4D8]" />
                  Iniciando sesión…
                </>
              ) : (
                "Iniciar sesión"
              )}
            </span>
          </Button>
        </div>
      </div>
    </form>
  );
}
