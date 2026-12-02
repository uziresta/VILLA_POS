import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo-store";

export const dynamic = "force-dynamic";

const APP_VERSION = "0.1.0";

/**
 * Public, read-only health check endpoint for uptime monitoring and deployment verification.
 * Checks Supabase environment presence without ever exposing secrets, keys, or URLs.
 */
export async function GET() {
  const demoMode = isDemoMode();
  const hasSupabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim());
  const hasSupabaseAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  const supabaseConfigured = hasSupabaseUrl && hasSupabaseAnonKey;

  const mode: "demo" | "supabase" = demoMode ? "demo" : "supabase";

  return NextResponse.json(
    {
      status: "ok" as const,
      mode,
      supabase_configured: supabaseConfigured,
      timestamp: new Date().toISOString(),
      version: APP_VERSION,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
