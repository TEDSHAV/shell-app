"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { Building2, Check, ChevronDown, Search, X } from "lucide-react";
import type { ClienteCompanyOption } from "@/types/credenciales-clientes";

interface CompanyComboboxProps {
  companies: ClienteCompanyOption[];
  value: number | null;
  onChange: (companyId: number | null) => void;
  placeholder?: string;
  showLogoBadge?: boolean;
}

export function CompanyCombobox({
  companies,
  value,
  onChange,
  placeholder = "Buscar y seleccionar empresa...",
  showLogoBadge = false,
}: CompanyComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === value) ?? null,
    [companies, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.razon_social.toLowerCase().includes(q) ||
        c.rif.toLowerCase().includes(q),
    );
  }, [companies, query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setQuery("");
      setHighlightedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelectorAll("[data-combo-item]")[
      highlightedIndex
    ] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, open]);

  const handleSelect = (companyId: number) => {
    onChange(companyId);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm transition-colors hover:border-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-100"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
          {selectedCompany ? (
            <span className="truncate font-medium text-slate-900">
              {selectedCompany.razon_social}{" "}
              <span className="font-normal text-slate-500">
                ({selectedCompany.rif})
              </span>
            </span>
          ) : (
            <span className="truncate text-slate-400">{placeholder}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {selectedCompany && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Limpiar selección"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlightedIndex((prev) =>
                      filtered.length > 0 ? (prev + 1) % filtered.length : 0,
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlightedIndex((prev) =>
                      filtered.length > 0
                        ? (prev - 1 + filtered.length) % filtered.length
                        : 0,
                    );
                  } else if (e.key === "Enter" && filtered[highlightedIndex]) {
                    e.preventDefault();
                    handleSelect(filtered[highlightedIndex].id);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setOpen(false);
                  }
                }}
                placeholder="Escribe nombre o RIF..."
                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50/70 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div ref={listRef} className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                No se encontraron empresas
              </p>
            ) : (
              filtered.map((company, idx) => {
                const isSelected = company.id === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={company.id}
                    type="button"
                    data-combo-item
                    onClick={() => handleSelect(company.id)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                      isHighlighted
                        ? "bg-cyan-50 text-cyan-950"
                        : "text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {company.razon_social}
                      </p>
                      <p className="text-xs text-slate-500">{company.rif}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {showLogoBadge && company.logo_url && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                          Con logo
                        </span>
                      )}
                      {isSelected && (
                        <Check className="h-4 w-4 text-cyan-700" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
