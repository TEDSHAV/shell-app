import { LoginForm } from "@/components/login-form";
import { PrismaLogo } from "@/components/auth/prisma-logo";
import { PrismaParticleField } from "@/components/auth/prisma-particle-field";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safe_internal_next_path } from "@/lib/auth/safe-next-path";
import {
  DEV_DB_COOKIE,
  is_dev_db_switcher_enabled,
  parse_dev_db_target,
} from "@/lib/supabase/dev-db";
import { Crosshair, LayoutGrid, Zap } from "lucide-react";

const PILLARS = [
  {
    icon: Zap,
    title: "Automatización Operativa",
    iconBoxClass: "bg-[#00B4D8]/[0.12] border-[#00B4D8]/20 text-[#02334C]",
  },
  {
    icon: Crosshair,
    title: "Precisión Analítica",
    iconBoxClass: "bg-[#F472B6]/[0.14] border-[#F472B6]/25 text-[#02334C]",
  },
  {
    icon: LayoutGrid,
    title: "Claridad Estructural",
    iconBoxClass: "bg-[#02334C]/[0.08] border-[#02334C]/[0.12] text-[#02334C]",
  },
] as const;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = safe_internal_next_path(params.next);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) {
    redirect(next ?? "/dashboard");
  }

  const cookieStore = await cookies();
  const dev_target = is_dev_db_switcher_enabled()
    ? parse_dev_db_target(cookieStore.get(DEV_DB_COOKIE)?.value)
    : null;

  const year = new Date().getFullYear();

  return (
    <div className="relative min-h-svh flex flex-col bg-[#FAFCFF] overflow-x-hidden">
      {/* Full-viewport Antigravity-inspired magnetic particle swarm */}
      <PrismaParticleField />

      {/* Desktop-only full-height frosted-white backdrop for the right sign-in column */}
      <div
        aria-hidden="true"
        className="hidden lg:block lg:fixed lg:inset-y-0 lg:right-0 lg:w-[460px] xl:w-[500px] lg:z-[5] lg:bg-white/[0.92] lg:backdrop-blur-2xl lg:border-l lg:border-[#02334C]/[0.08] lg:shadow-[-24px_0_64px_-28px_rgba(2,51,76,0.08)]"
      />

      {/* Mobile-only prismatic top accent */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 z-20 h-1 lg:hidden"
        style={{
          background:
            "linear-gradient(90deg, #02334C 0%, #00B4D8 55%, #F472B6 100%)",
        }}
      />

      {/* Mobile-only open hero stage directly over the interactive particle swarm */}
      <div className="relative z-10 flex lg:hidden flex-col items-center justify-center px-6 pt-14 pb-8 text-center">
        <div data-prisma-mobile-logo className="inline-flex py-1">
          <PrismaLogo iconHeight={54} wordmarkClassName="text-[30px]" />
        </div>
        <p className="mt-2.5 text-xs font-medium tracking-[0.02em] text-[#475569] max-w-[260px]">
          Velocidad y claridad en cada proceso.
        </p>
      </div>

      {/* ── Shared grid: on desktop both top eye-line AND bottom edge stay locked flush ── */}
      <div className="relative z-10 flex flex-1 flex-col lg:justify-center lg:py-16">
        <div className="flex flex-1 flex-col lg:flex-none lg:grid lg:grid-cols-[1fr_460px] xl:grid-cols-[1fr_500px] lg:items-stretch">
          {/* Left column: brand stage */}
          <div
            data-prisma-left-stage
            className="hidden lg:flex flex-col justify-between gap-8 px-12 xl:px-16"
          >
            {/* Hero: PRISMA lockup + brand essence */}
            <div className="max-w-xl space-y-7">
              <div className="inline-flex py-1">
                <PrismaLogo iconHeight={88} wordmarkClassName="text-[48px]" />
              </div>

              <div className="space-y-4">
                <h2 className="text-4xl xl:text-[46px] font-bold tracking-[-0.025em] text-[#02334C] leading-[1.12]">
                  Velocidad y claridad en cada proceso.
                </h2>
                <p className="text-base xl:text-[17px] text-[#334155] leading-relaxed max-w-lg font-normal">
                  Automatización inteligente y precisión operativa para transformar
                  flujos complejos en decisiones ágiles.
                </p>
              </div>
            </div>

            {/* Bottom: 3 PRISMA frosted-glass brand pillars (flush with sign-in button) */}
            <div className="grid grid-cols-3 gap-3.5 max-w-2xl">
              {PILLARS.map(({ icon: Icon, title, iconBoxClass }) => (
                <div
                  key={title}
                  className="flex min-h-[68px] cursor-default items-center gap-3 rounded-2xl bg-white/[0.94] backdrop-blur-md border border-[#02334C]/[0.09] px-3.5 py-3 shadow-[0_10px_28px_-10px_rgba(2,51,76,0.14),0_4px_10px_-4px_rgba(2,51,76,0.07),inset_0_1px_0_rgba(255,255,255,0.95)] transition-all duration-200 hover:-translate-y-1 hover:border-[#00B4D8]/40 hover:bg-white hover:shadow-[0_18px_36px_-12px_rgba(2,51,76,0.18),0_6px_14px_-4px_rgba(0,180,216,0.12),inset_0_1px_0_rgba(255,255,255,1)]"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${iconBoxClass}`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.9} />
                  </div>
                  <span className="text-[12.5px] font-semibold leading-snug text-[#02334C]">
                    {title}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right column: floating frosted card on mobile, flush aligned form on desktop */}
          <div className="flex flex-1 flex-col px-4 pb-6 lg:flex-none lg:px-10 lg:pb-0">
            <div className="flex flex-1 flex-col justify-between rounded-3xl bg-white/[0.78] backdrop-blur-md border border-[#02334C]/[0.09] shadow-[0_20px_50px_-18px_rgba(2,51,76,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] lg:rounded-none lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:shadow-none lg:pt-7">
              <div className="flex flex-1 flex-col justify-between px-6 sm:px-10 py-8 lg:p-0 lg:w-full lg:max-w-[360px] lg:mx-auto">
                {/* Heading (optically centered with PRISMA lockup) */}
                <div className="mb-7 lg:mb-8">
                  <h1 className="text-[24px] lg:text-[26px] font-bold tracking-[-0.02em] text-[#02334C] leading-tight">
                    Iniciar sesión en PRISMA
                  </h1>
                  <p className="text-sm text-[#475569] mt-1.5">
                    Accede a tu espacio de trabajo de SHA de Venezuela
                  </p>
                  {dev_target ? (
                    <p
                      className={
                        dev_target === "production"
                          ? "mt-3 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5"
                          : "mt-3 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5"
                      }
                    >
                      next dev →{" "}
                      {dev_target === "production"
                        ? "producción (o)"
                        : "staging (g)"}
                    </p>
                  ) : null}
                </div>

                {/* Form pinned to bottom edge on desktop so button aligns flush with pillar cards */}
                <LoginForm next={next} />
              </div>

              {/* Mobile-only footer inside the floating card */}
              <div className="lg:hidden px-6 sm:px-10 py-4 border-t border-[#02334C]/[0.07] flex items-center justify-center text-[11px] text-[#64748B]">
                <span>&copy; {year} SHA de Venezuela · PRISMA</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop-only bottom footer pinned to the frosted right pane */}
      <div className="hidden lg:flex lg:fixed lg:bottom-0 lg:right-0 lg:w-[460px] xl:w-[500px] lg:z-10 px-10 py-4 border-t border-[#02334C]/[0.07] items-center justify-center text-[11px] text-[#64748B]">
        <span>&copy; {year} SHA de Venezuela · PRISMA</span>
      </div>
    </div>
  );
}
