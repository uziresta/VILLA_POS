"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { StaffProfile } from "@/lib/types";

const PRIMARY_NAV = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { href: "/fb-intake", label: "FB Quick Quote", shortLabel: "FB Quote", icon: Sparkles },
  { href: "/calendar", label: "Calendar", shortLabel: "Calendar", icon: CalendarDays },
  { href: "/bookings", label: "Bookings", shortLabel: "Bookings", icon: ClipboardList },
  { href: "/payments", label: "Payments", shortLabel: "Payments", icon: CreditCard },
  { href: "/properties", label: "Gold & Green Villas", shortLabel: "Villas", icon: Building2 },
];

const MORE_NAV = [
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/reports", label: "Reports & NOI", icon: BarChart3 },
  { href: "/operations", label: "Cleaning & Maint.", icon: Wrench },
  { href: "/guests", label: "Guests", icon: Users },
  { href: "/messages", label: "Templates", icon: MessageSquareText },
  { href: "/staff", label: "Staff", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/activity-log", label: "Activity Log", icon: Activity },
];

const ALL_NAV = [...PRIMARY_NAV, ...MORE_NAV];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isOnMorePage = MORE_NAV.some((item) => pathname.startsWith(item.href));
  const [moreOpen, setMoreOpen] = useState(isOnMorePage);

  const currentNav =
    ALL_NAV.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? PRIMARY_NAV[0];

  useEffect(() => {
    if (isOnMorePage) setMoreOpen(true);
  }, [isOnMorePage]);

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
      <>
        <div className="space-y-0.5">
          {PRIMARY_NAV.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                title={isCompact ? label : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                  isCompact ? "justify-center" : ""
                } ${
                  active
                    ? "bg-zinc-900 text-white shadow-2xs"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {!isCompact && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </div>

        <div className="mt-4 border-t border-zinc-200/80 pt-3">
          {!isCompact && (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="mb-1 flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-600"
            >
              <span>Operations &amp; Admin</span>
              {moreOpen ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {(moreOpen || isCompact) && (
            <div className="space-y-0.5">
              {MORE_NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    title={isCompact ? label : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                      isCompact ? "justify-center py-2" : ""
                    } ${
                      active
                        ? "bg-zinc-900 text-white shadow-2xs"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    {!isCompact && <span className="truncate">{label}</span>}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F8F8F7] text-zinc-900">
      {/* Collapsible Desktop Sidebar */}
      <aside
        className={`hidden flex-col border-r border-zinc-200/90 bg-white transition-[width] duration-200 md:flex ${
          collapsed ? "w-[68px]" : "w-60"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-zinc-200/80 px-3.5">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                <Building2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight text-zinc-900">
                  VILLA_POS
                </div>
                <div className="truncate text-[10px] text-zinc-500">
                  Gold &amp; Green Villas
                </div>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 ${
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

        <nav className="flex-1 overflow-y-auto p-2.5" aria-label="Main navigation">
          {renderNavLinks(collapsed)}
        </nav>

        <div className="border-t border-zinc-200/80 p-3">
          {!collapsed && staff && (
            <div className="mb-2.5 flex items-center gap-2.5 px-1">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700">
                {staff.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-zinc-900">
                  {staff.full_name}
                </div>
                <div className="truncate text-[11px] capitalize text-zinc-500">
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
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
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
            className="fixed inset-0 bg-zinc-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="text-sm font-semibold text-zinc-900">VILLA_POS</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3">{renderNavLinks(false)}</nav>
            <div className="border-t border-zinc-200 p-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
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
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200/90 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-zinc-200 p-2 text-zinc-700 hover:bg-zinc-100 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Contextual Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs">
              <span className="hidden font-medium text-zinc-400 sm:inline">
                Gold &amp; Green Villas
              </span>
              <span className="hidden text-zinc-300 sm:inline">/</span>
              <span className="font-semibold text-zinc-900">{currentNav.label}</span>
              {isDemo && (
                <span className="ml-2 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  Demo
                </span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-zinc-400 lg:inline">
              22h Stay • 2:00 PM In / 11:00 AM Out
            </span>
            <Link
              href="/availability"
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <span>FB Poster</span>
              <ExternalLink className="h-3 w-3 text-zinc-400" aria-hidden="true" />
            </Link>
            <Link
              href="/bookings?new=1"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#115E59]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Booking</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 md:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Nav (<= 5 items, 44px+ touch height) */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-zinc-200 bg-white/95 backdrop-blur-sm md:hidden"
        >
          {PRIMARY_NAV.slice(0, 5).map(({ href, shortLabel, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[52px] flex-col items-center justify-center text-[10px] font-medium ${
                  active ? "text-[#0F766E]" : "text-zinc-500"
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {shortLabel}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
