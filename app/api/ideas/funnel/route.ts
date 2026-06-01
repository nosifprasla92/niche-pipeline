import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Count-only funnel for the Insights tab. Replaces a `select *` fetch of every
// idea (full bodies, jsonb plans, validation text) that the tab previously
// pulled just to derive 4 counts. We select a single column over a 30-day
// window and aggregate server-side, so the payload is ~5 ints regardless of
// how large the idea archive grows.
const WINDOW_DAYS = 30;

// Status groupings mirror the funnel math that used to live in tab-insights.tsx.
// "pursued" = anything advanced past `new` and not killed; the later buckets are
// strict subsets. Keep these in lockstep with lib/supabase.ts ALLOWED_TRANSITIONS.
const PURSUED = [
  "pursuing",
  "researched",
  "validating",
  "validated",
  "planning",
  "plan_ready",
  "launched",
];
const VALIDATED = ["validated", "planning", "plan_ready", "launched"];

export async function GET() {
  const cutoff = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();

  const { data, error } = await supabase
    .from("ideas")
    .select("status")
    .gt("created_at", cutoff);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []) as { status: string }[];
  const funnel = {
    suggested: rows.length,
    pursued: rows.filter((r) => PURSUED.includes(r.status)).length,
    validated: rows.filter((r) => VALIDATED.includes(r.status)).length,
    launched: rows.filter((r) => r.status === "launched").length,
    killed: rows.filter((r) => r.status === "killed").length,
  };

  return NextResponse.json({ funnel });
}
