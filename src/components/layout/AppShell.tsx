"use client";

import {
  ArrowCounterClockwise,
  CheckCircle,
  CurrencyEur,
  FileMagnifyingGlass,
  FolderOpen,
  GearSix,
  Info,
  List,
  Scales,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";
import { useWorkspace } from "@/lib/storage/store";
import { SettingsModal } from "./SettingsModal";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Scales },
  { href: "/screener", label: "Call Screener", icon: FileMagnifyingGlass },
  { href: "/budget", label: "Budget Solver", icon: CurrencyEur },
  { href: "/programs", label: "Programs & Aid", icon: FolderOpen },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    persistenceMode,
    isSyncing,
    toast,
    dismissToast,
    resetToSeed,
    activeCall,
  } = useWorkspace();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(false), 4000);
    return () => clearTimeout(t);
  }, [confirmReset]);

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    void resetToSeed();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#ffffff] text-[#0f172a]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-[#1e3a8a] focus:text-white focus:rounded-md text-sm font-medium"
      >
        Skip to main content
      </a>
      <header className="no-print sticky top-0 z-30 border-b border-[#e2e8f0] bg-[#ffffff]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-[#1e3a8a] font-display font-bold text-lg tracking-tight no-wrap-control"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#1e3a8a] text-white">
                <Scales size={18} weight="bold" aria-hidden="true" />
              </span>
              <span>grantpilot</span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-1"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`no-wrap-control inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#1e3a8a] text-white"
                        : "text-[#475569] hover:text-[#0f172a] hover:bg-[#f1f5f9]"
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="no-wrap-control hidden lg:inline-flex items-center px-2.5 py-1 rounded-md border border-[#e2e8f0] bg-[#f8fafc] text-xs font-mono text-[#334155]"
              title="Active call program code"
            >
              {activeCall.programCode}
            </span>

            <span
              className="no-wrap-control hidden sm:inline-flex items-center px-2.5 py-1 rounded-md border border-[#e2e8f0] bg-[#f8fafc] text-xs font-medium text-[#334155]"
              title="Workspace persistence layer"
            >
              {isSyncing
                ? "Syncing"
                : persistenceMode === "supabase"
                  ? "Supabase"
                  : "Local Store"}
            </span>

            <button
              type="button"
              onClick={handleResetClick}
              className={`no-wrap-control hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium active:scale-[0.98] transition ${
                confirmReset
                  ? "border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c]"
                  : "border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#f8fafc]"
              }`}
              title="Reset workspace to default EU/ODA baseline"
            >
              <ArrowCounterClockwise size={14} aria-hidden="true" />
              <span>{confirmReset ? "Confirm Reset" : "Reset"}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="no-wrap-control inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#cbd5e1] bg-white text-xs font-medium text-[#0f172a] hover:bg-[#f8fafc] active:scale-[0.98] transition"
              aria-label="Open AI and webhook settings"
            >
              <GearSix size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="no-wrap-control md:hidden inline-flex items-center justify-center p-2 rounded-md border border-[#cbd5e1] text-[#0f172a] hover:bg-[#f8fafc]"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={18} /> : <List size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#e2e8f0] bg-white px-4 py-3 flex flex-col gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`no-wrap-control flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                    active
                      ? "bg-[#1e3a8a] text-white"
                      : "text-[#334155] hover:bg-[#f1f5f9]"
                  }`}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                if (!confirmReset) {
                  setConfirmReset(true);
                  return;
                }
                setConfirmReset(false);
                setMobileMenuOpen(false);
                void resetToSeed();
              }}
              className={`no-wrap-control flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-left ${
                confirmReset
                  ? "bg-[#fef2f2] text-[#b91c1c]"
                  : "text-[#334155] hover:bg-[#f1f5f9]"
              }`}
            >
              <ArrowCounterClockwise size={16} aria-hidden="true" />
              <span>{confirmReset ? "Confirm Reset Baseline" : "Reset Baseline"}</span>
            </button>
          </nav>
        )}
      </header>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-50 max-w-sm w-[calc(100vw-2rem)] rounded-lg border border-[#cbd5e1] bg-white shadow-lg px-4 py-3 flex items-start gap-3"
        >
          {toast.tone === "success" && (
            <CheckCircle
              size={18}
              weight="fill"
              className="text-[#166534] shrink-0 mt-0.5"
            />
          )}
          {toast.tone === "warning" && (
            <WarningCircle
              size={18}
              weight="fill"
              className="text-[#b45309] shrink-0 mt-0.5"
            />
          )}
          {toast.tone === "error" && (
            <WarningCircle
              size={18}
              weight="fill"
              className="text-[#b91c1c] shrink-0 mt-0.5"
            />
          )}
          {toast.tone === "info" && (
            <Info
              size={18}
              weight="fill"
              className="text-[#1e3a8a] shrink-0 mt-0.5"
            />
          )}
          <p className="text-sm text-[#0f172a] flex-1">{toast.message}</p>
          <button
            type="button"
            onClick={dismissToast}
            className="text-[#475569] hover:text-[#0f172a] p-0.5"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 focus:outline-none"
      >
        {children}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
