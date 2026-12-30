"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { UserMenuProps } from "@/types";

export const UserMenu = ({ userEmail }: UserMenuProps) => {
  const [showConfirm, setShowConfirm] = useState(false);

  const handleSignOut = () => {
    setShowConfirm(true);
  };

  const handleConfirmSignOut = () => {
    signOutAction();
  };

  const handleCancelSignOut = () => {
    setShowConfirm(false);
  };

  const initial = (userEmail?.trim()[0] ?? "U").toUpperCase();

  return (
    <>
      <div className="flex items-center gap-1.5 pl-1.5 border-l border-[#02334C]/10">
        <div className="hidden sm:flex items-center gap-2 rounded-full bg-white/85 border border-[#02334C]/[0.08] py-1 pl-1 pr-2.5 shadow-[0_1px_4px_rgba(2,51,76,0.05)]">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#02334C] text-[11px] font-bold text-white">
            {initial}
          </span>
          <span className="text-xs font-medium text-[#02334C] max-w-[136px] truncate">
            {userEmail}
          </span>
        </div>
        <button
          onClick={handleSignOut}
          className="p-2 rounded-xl hover:bg-red-50/90 hover:text-red-600 transition-colors text-slate-500"
          title="Cerrar sesión"
          type="button"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-sm">
          <div className="bg-white/95 backdrop-blur-xl border border-white/90 rounded-2xl shadow-[0_24px_60px_-20px_rgba(2,51,76,0.3)] p-6 max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-[#02334C] mb-2">
              ¿Cerrar sesión?
            </h3>
            <p className="text-sm text-[#475569] mb-6">
              ¿Estás seguro de que quieres cerrar tu sesión?
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={handleCancelSignOut}
                className="px-4 py-2 text-sm font-medium text-[#02334C] bg-slate-100 rounded-xl hover:bg-slate-200/80 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmSignOut}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors shadow-sm"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
