import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isDemoMode } from "@/lib/demo-store";

export const dynamic = "force-dynamic";

/**
 * Lightweight read-only keepalive endpoint for Vercel Cron.
 * Performs a minimal 1-row head query against Supabase so the free-tier
 * PostgreSQL instance stays awake and never auto-pauses after 7 days of inactivity.
 * Never returns any table rows, PII, or secrets.
 */
export async function GET() {
  if (isDemoMode()) {
    return NextResponse.json(
      { ok: true, mode: "demo", db_awake: true, timestamp: new Date().toISOString() },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: "Supabase not configured" },
      { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error } = await supabase
    .from("properties")
    .select("id", { head: true, count: "exact" });

  if (error) {
    return NextResponse.json(
      { ok: false, db_awake: false, timestamp: new Date().toISOString() },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  return NextResponse.json(
    { ok: true, mode: "supabase", db_awake: true, timestamp: new Date().toISOString() },
    { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
