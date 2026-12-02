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
  MessageSquareText,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { StaffProfile } from "@/lib/types";

const PRIMARY_NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/fb-intake", label: "FB Quick Quote", icon: Sparkles },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/bookings", label: "Bookings", icon: ClipboardList },
  { href: "/payments", label: "Payments", icon: CreditCard },
  { href: "/properties", label: "Gold & Green Villas", icon: Building2 },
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

  const isOnMorePage = MORE_NAV.some((item) => pathname.startsWith(item.href));
  const [moreOpen, setMoreOpen] = useState(isOnMorePage);

  useEffect(() => {
    if (isOnMorePage) setMoreOpen(true);
  }, [isOnMorePage]);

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

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">
              Gold &amp; Green Villas
            </div>
            <div className="text-[11px] text-slate-500">22h Stay • 2PM–11AM</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {PRIMARY_NAV.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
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

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-2 md:hidden">
            <Building2 className="h-5 w-5 text-emerald-600" />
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
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
            >
              Public Calendar ↗
            </Link>
            <Link
              href="/bookings?new=1"
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              + New Booking
            </Link>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
