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
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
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

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isOnMorePage = MORE_NAV.some((item) => pathname.startsWith(item.href));
  const [moreOpen, setMoreOpen] = useState(isOnMorePage);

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

  function renderNavLinks() {
    return (
      <>
        {PRIMARY_NAV.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-amber-50/90 text-[#1C1917] ring-1 ring-amber-300/60"
                  : "text-stone-600 hover:bg-stone-100 hover:text-[#1C1917]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          >
            <span>More Tools</span>
            {moreOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {moreOpen && (
            <div className="mt-1 space-y-1">
              {MORE_NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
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
    <div className="flex min-h-screen bg-[#FAFAF9]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 flex-col border-r border-stone-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-stone-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1C1917] text-amber-400 ring-1 ring-amber-500/40">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-base font-bold tracking-tight text-[#1C1917]">
              Gold &amp; Green Villas
            </div>
            <div className="text-[11px] font-medium text-stone-500">22h Stay • 2PM–11AM</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {renderNavLinks()}
        </nav>

        <div className="border-t border-slate-200 p-4">
          {staff ? (
            <div className="mb-3">
              <div className="truncate text-sm font-medium text-slate-900">
                {staff.full_name}
              </div>
              <div className="text-xs capitalize text-slate-500">
                {staff.role.replace("_", " ")}
              </div>
            </div>
          ) : (
            <div className="mb-3 text-xs text-slate-400">Admin Session</div>
          )}
          <button
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Building2 className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-slate-900">
                  Gold &amp; Green Villas
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {renderNavLinks()}
            </nav>
            <div className="border-t border-slate-200 p-4">
              <button
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="font-bold text-slate-900">Gold &amp; Green</span>
          </div>
          <div className="hidden items-center gap-3 text-sm text-slate-500 md:flex">
            {isDemo && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                DEMO MODE (Synthetic Data)
              </span>
            )}
            <span>
              Check-in <span className="font-medium text-slate-700">2:00 PM</span> • Check-out{" "}
              <span className="font-medium text-slate-700">11:00 AM</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/availability"
              target="_blank"
              className="rounded-lg border border-amber-300/80 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              FB Poster ↗
            </Link>
            <Link
              href="/bookings?new=1"
              className="rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              + Book
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 md:pb-6">{children}</main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-xs md:hidden">
          {PRIMARY_NAV.slice(0, 5).map(({ href, shortLabel, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center py-2 text-[10px] font-semibold ${
                  active ? "text-emerald-700" : "text-slate-500"
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" />
                {shortLabel}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
