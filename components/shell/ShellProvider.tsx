"use client";

import { useState } from "react";
import { Navbar } from "@/components/shell/Navbar";
import { Sidebar } from "@/components/shell/Sidebar";
import { MobileSidebarContext } from "@/components/shell/MobileSidebarContext";
import { ShellAuthBridge } from "@/components/shell/ShellAuthBridge";
import { ShellOsiModalBridge } from "@/components/shell/ShellOsiModalBridge";
import { ShellRequisicionBridge } from "@/components/shell/ShellRequisicionBridge";
import { ShellURLSync } from "@/components/shell/ShellURLSync";
import { ShellProviderProps } from "@/types";

export function ShellProvider({ 
  children, 
  sidebar, 
  userEmail,
  userRolesByApp,
  globalRole,
  userDept,
  attendanceBadge,
}: ShellProviderProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <MobileSidebarContext.Provider
      value={{
        isOpen: isMobileMenuOpen,
        onClose: () => setIsMobileMenuOpen(false),
      }}
    >
      <ShellAuthBridge />
      <ShellURLSync />
      <ShellOsiModalBridge />
      <ShellRequisicionBridge />
      <div
        className="flex flex-col h-screen overflow-hidden bg-[#F4F8FC]"
        style={{
          backgroundImage: [
            "radial-gradient(ellipse 48% 42% at 4% 6%, rgba(0, 180, 216, 0.14) 0%, rgba(244, 248, 252, 0) 68%)",
            "radial-gradient(ellipse 44% 40% at 96% 10%, rgba(244, 114, 182, 0.14) 0%, rgba(244, 248, 252, 0) 68%)",
            "radial-gradient(ellipse 48% 44% at 14% 84%, rgba(99, 102, 241, 0.11) 0%, rgba(244, 248, 252, 0) 70%)",
            "radial-gradient(ellipse 46% 42% at 88% 88%, rgba(0, 180, 216, 0.12) 0%, rgba(244, 248, 252, 0) 70%)",
            "radial-gradient(rgba(2, 51, 76, 0.048) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "auto, auto, auto, auto, 24px 24px",
        }}
      >
        <Navbar
          userEmail={userEmail}
          onMobileMenuToggle={() => setIsMobileMenuOpen((v) => !v)}
          isMobileMenuOpen={isMobileMenuOpen}
          userRolesByApp={userRolesByApp}
          globalRole={globalRole}
          userDept={userDept}
          attendanceBadge={attendanceBadge}
        />
        <div className="flex flex-1 min-h-0">
          <Sidebar>{sidebar}</Sidebar>
          <div className="flex flex-col flex-1 min-w-0">
            <main className="flex-1 min-h-0 overflow-auto">
              {children}
            </main>
          </div>
        </div>
      </div>
    </MobileSidebarContext.Provider>
  );
}
