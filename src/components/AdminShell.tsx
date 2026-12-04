"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarDays,
  Camera,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Settings,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { StaffProfile } from "@/lib/types";

const PRIMARY_NAV = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { href: "/calendar", label: "Calendar", shortLabel: "Calendar", icon: CalendarDays },
  { href: "/bookings", label: "Bookings", shortLabel: "Bookings", icon: ClipboardList },
  { href: "/expenses", label: "Expenses", shortLabel: "Expenses", icon: Receipt },
  { href: "/analytics", label: "Analytics", shortLabel: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav =
    PRIMARY_NAV.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? PRIMARY_NAV[0];

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    fetch("/api/v1/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload?.data?.profile) setStaff(payload.data.profile);
        if (payload?.data?.demo_mode) setIsDemo(true);
      })
      .catch(() => {});
  }, []);

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  function renderNavLinks(isCompact: boolean) {
    return (
      <div className="space-y-1">
        {PRIMARY_NAV.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              title={isCompact ? label : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                isCompact ? "justify-center px-2" : ""
              } ${
                active
                  ? "bg-[#1E493F] text-white ring-1 ring-[#D8A24A]/40"
                  : "text-[#B6CFC7] hover:bg-[#1A3F36] hover:text-white"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? "text-[#E6BA67]" : "text-[#8EB3A8]"}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {!isCompact && <span className="truncate">{label}</span>}
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F6F3EC] text-[#192622]">
      {/* Deep Cypress-Green Desktop Navigation Rail */}
      <aside
        className={`hidden flex-col border-r border-[#0E2620] bg-[#13312A] text-[#DCEAE5] transition-[width] duration-200 md:flex ${
          collapsed ? "w-[72px]" : "w-[244px]"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#1E463C] px-4">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1E493F] text-[#E6BA67] ring-1 ring-[#D8A24A]/35">
                <Building2 className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight text-[#FAF7F0]">
                  Gold &amp; Green
                </div>
                <div className="truncate text-[11px] text-[#95B9AE]">
                  Front-Desk Folio
                </div>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`rounded-lg p-1.5 text-[#8FB5AA] transition hover:bg-[#1E493F] hover:text-white ${
              collapsed ? "mx-auto" : ""
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3" aria-label="Main navigation">
          {renderNavLinks(collapsed)}
        </nav>

        <div className="border-t border-[#1E463C] p-3">
          {!collapsed && staff && (
            <div className="mb-3 flex items-center gap-2.5 px-1">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1E493F] text-xs font-semibold text-[#E6BA67]">
                {staff.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#FAF7F0]">
                  {staff.full_name}
                </div>
                <div className="truncate text-[11px] capitalize text-[#95B9AE]">
                  {staff.role.replace("_", " ")}
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            title={collapsed ? "Sign out" : undefined}
            aria-label="Sign out"
            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-[#245247] bg-[#183C34] px-3 py-1.5 text-xs font-medium text-[#CFE2DC] transition hover:bg-[#1E493F] hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#0D211C]/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#13312A] text-[#DCEAE5] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-[#1E463C] px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1E493F] text-[#E6BA67]">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold text-[#FAF7F0]">Gold &amp; Green</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-[#95B9AE] hover:bg-[#1E493F] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3">{renderNavLinks(false)}</nav>
            <div className="border-t border-[#1E463C] p-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#245247] bg-[#183C34] px-3 py-2 text-xs font-medium text-[#CFE2DC] hover:bg-[#1E493F] hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2DACE] bg-[#FAF8F3]/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4CBB9] bg-white text-[#13312A] hover:bg-[#F6F3EC] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs">
              <span className="hidden font-medium text-[#65746E] sm:inline">
                Gold &amp; Green Villas
              </span>
              <span className="hidden text-[#C7BCAE] sm:inline">/</span>
              <span className="font-semibold text-[#13312A]">{currentNav.label}</span>
              {isDemo && (
                <span className="ml-2 rounded-full border border-[#E6CA94] bg-[#FDF4DF] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A10]">
                  Demo
                </span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/availability"
              target="_blank"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D4CBB9] bg-white px-3 py-1.5 text-xs font-semibold text-[#192622] transition hover:bg-[#F6F3EC]"
            >
              <Camera className="h-3.5 w-3.5 text-[#566660]" aria-hidden="true" />
              <span className="hidden sm:inline">Calendar Screenshot</span>
              <span className="sm:hidden">Poster</span>
            </Link>
            <Link
              href="/bookings?new=1"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[#13312A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E493F]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Booking</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 md:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Nav (5 touch-friendly 54px targets) */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E2DACE] bg-[#FAF8F3]/95 backdrop-blur-xs md:hidden"
        >
          {PRIMARY_NAV.slice(0, 5).map(({ href, shortLabel, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[54px] flex-col items-center justify-center text-[10px] font-semibold transition ${
                  active ? "text-[#13312A]" : "text-[#65746E]"
                }`}
              >
                <Icon
                  className={`mb-0.5 h-4 w-4 ${active ? "text-[#0F6E61]" : ""}`}
                  strokeWidth={active ? 2.1 : 1.75}
                  aria-hidden="true"
                />
                {shortLabel}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
