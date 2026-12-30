"use client";

import { useState, useEffect, createContext, useContext } from "react";
import { cn } from "@/lib/utils";
import { useMobileSidebar } from "./MobileSidebarContext";
import { ChevronLeft, ChevronRight } from "lucide-react";

const SidebarCollapseContext = createContext<{
  isCollapsed: boolean;
  toggleCollapse: () => void;
}>({
  isCollapsed: false,
  toggleCollapse: () => {},
});

export function useSidebarCollapse() {
  return useContext(SidebarCollapseContext);
}

export function Sidebar({ children }: { children: React.ReactNode }) {
  const { isOpen, onClose } = useMobileSidebar();
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("sidebar-collapsed");
    if (stored === "true") {
      setIsCollapsed(true);
    }
  }, []);

  const toggleCollapse = () => {
    const newState = !isCollapsed;
    setIsCollapsed(newState);
    localStorage.setItem("sidebar-collapsed", String(newState));
  };

  return (
    <SidebarCollapseContext.Provider value={{ isCollapsed, toggleCollapse }}>
      <>
        {isOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden"
            onClick={onClose}
          />
        )}

        <aside
          className={cn(
            "fixed top-[74px] left-3 bottom-3 z-30 flex flex-col overflow-hidden rounded-2xl",
            "border border-white/95 bg-white/[0.78] backdrop-blur-xl",
            "shadow-[0_10px_30px_-12px_rgba(2,51,76,0.12),0_0_0_1px_rgba(2,51,76,0.06),inset_0_1px_0_rgba(255,255,255,0.95)]",
            "transition-transform duration-200 ease-in-out",
            "transition-width duration-200 ease-in-out",
            "lg:translate-x-0 lg:static lg:top-auto lg:left-auto lg:bottom-auto lg:ml-4 lg:my-3.5",
            isOpen ? "translate-x-0" : "-translate-x-[calc(100%+16px)]",
            isCollapsed ? "w-16" : "w-60",
          )}
        >
          {children}

          <div className="p-2.5 border-t border-[#02334C]/[0.06]">
            <button
              onClick={toggleCollapse}
              className="w-full flex items-center justify-center p-2 rounded-xl hover:bg-white/80 hover:shadow-[0_1px_4px_rgba(2,51,76,0.06)] transition-all text-slate-500 hover:text-[#02334C]"
              title={isCollapsed ? "Expandir sidebar" : "Colapsar sidebar"}
            >
              {isCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
            {!isCollapsed && (
              <p className="text-[10px] text-slate-500 text-center mt-2">
                &copy; {new Date().getFullYear()} SHA de Venezuela · PRISMA
              </p>
            )}
          </div>
        </aside>
      </>
    </SidebarCollapseContext.Provider>
  );
}
