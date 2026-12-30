import { CheckCircle2, Clock, Menu, X } from "lucide-react";
import Link from "next/link";
import { PrismaLogo } from "@/components/auth/prisma-logo";
import { AppBreadcrumb } from "./AppBreadcrumb";
import { AppNavigation } from "./AppNavigation";
import { UserMenu } from "./UserMenu";
import { NotificationsBell } from "./NotificationsBell";
import { HelpCenterTrigger } from "@/components/help/help-center-trigger";
import { DevDbBadge } from "@/components/shell/DevDbBadge";
import { NavbarProps } from "@/types";

export const Navbar = ({
  userEmail,
  onMobileMenuToggle,
  isMobileMenuOpen,
  userRolesByApp,
  globalRole,
  userDept,
  attendanceBadge,
}: NavbarProps) => {
  return (
    <div className="shrink-0 px-3 pt-2.5 lg:px-4 lg:pt-3 sticky top-0 z-[60]">
      <header className="relative h-14 rounded-2xl border border-white/95 bg-white/[0.78] backdrop-blur-xl flex items-center px-3.5 sm:px-4 gap-3 shadow-[0_8px_28px_-12px_rgba(2,51,76,0.10),0_0_0_1px_rgba(2,51,76,0.06),inset_0_1px_0_rgba(255,255,255,0.95)]">
        {/* Subtle prismatic bottom hairline clipped inside pill radius */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 bottom-0 h-[1px] opacity-55"
          style={{
            background:
              "linear-gradient(90deg, rgba(0,180,216,0) 0%, rgba(0,180,216,0.55) 22%, rgba(124,58,237,0.35) 52%, rgba(244,114,182,0.45) 78%, rgba(244,114,182,0) 100%)",
          }}
        />
        <button
          onClick={onMobileMenuToggle}
          className="lg:hidden p-2 -ml-1 rounded-xl hover:bg-white/80 transition-colors text-[#02334C]/75 hover:text-[#02334C]"
          aria-label="Toggle menu"
        >
          {isMobileMenuOpen ? (
            <X className="h-4 w-4" />
          ) : (
            <Menu className="h-4 w-4" />
          )}
        </button>

        <Link
          href="/dashboard"
          className="flex items-center shrink-0 transition-opacity hover:opacity-85"
          aria-label="PRISMA — Inicio"
        >
          <PrismaLogo
            iconHeight={32}
            wordmarkClassName="text-[18px] tracking-[0.06em]"
            className="gap-2"
          />
        </Link>

        <div className="hidden md:block w-px h-5 bg-[#02334C]/10 shrink-0" />

        <AppBreadcrumb />

        <div className="ml-auto flex items-center gap-2">
          {attendanceBadge && (
            <div
              title={
                attendanceBadge.a_tiempo
                  ? "Asistencia registrada hoy"
                  : "Acceso registrado hoy"
              }
              className={
                attendanceBadge.a_tiempo
                  ? "hidden sm:inline-flex items-center justify-center rounded-full border border-emerald-200/90 bg-emerald-50/90 h-7 w-7 shadow-[0_1px_2px_rgba(16,185,129,0.12)]"
                  : "hidden sm:inline-flex items-center justify-center rounded-full border border-amber-200/90 bg-amber-50/90 h-7 w-7 shadow-[0_1px_2px_rgba(245,158,11,0.12)]"
              }
            >
              {attendanceBadge.a_tiempo ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              )}
            </div>
          )}
          <DevDbBadge />
          <AppNavigation
            userRolesByApp={userRolesByApp}
            globalRole={globalRole}
            userDept={userDept}
          />
          <HelpCenterTrigger />
          <NotificationsBell />
          {userEmail && <UserMenu userEmail={userEmail} />}
        </div>
      </header>
    </div>
  );
};
