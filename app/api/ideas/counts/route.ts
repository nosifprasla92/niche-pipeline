import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Lightweight header/chrome aggregates for page.tsx. Replaces a `select *`
// fetch of every idea body that the dashboard pulled just to derive counts and
// two scoring booleans. We select four small columns and aggregate
// server-side; the response is a fixed ~200B regardless of archive size.
const WINDOW_DAYS = 30;

// Mirrors page.tsx's pause gate: a pinned idea still live in the pipeline is a
// "finalist". Terminal statuses don't count.
const TERMINAL = ["killed", "launched"];

type Row = {
  status: string;
  created_at: string;
  score_overall: number | null;
  pinned: boolean | null;
};

export async function GET() {
  const cutoff = Date.now() - WINDOW_DAYS * 86_400_000;

  const { data, error } = await supabase
    .from("ideas")
    .select("status, created_at, score_overall, pinned")
    .order("created_at", { ascending: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []) as Row[];
  const byStatus = (s: string) => rows.filter((r) => r.status === s).length;

  const counts = {
    total: rows.length,
    this_month: rows.filter((r) => Date.parse(r.created_at) > cutoff).length,
    // Most recent `new` idea's arrival time, for the "Last idea …" subtitle.
    last_new_at: rows.find((r) => r.status === "new")?.created_at ?? null,
    by_status: {
      new: byStatus("new"),
      researched: byStatus("researched"),
      validated: byStatus("validated"),
      plan_ready: byStatus("plan_ready"),
      in_progress: byStatus("in_progress"),
    },
    // Scoring chrome (page.tsx): drives the Shortlist auto-steer and the
    // generation-paused gate. Reads score_overall/pinned (migrations 0014+).
    has_scored_or_pinned: rows.some(
      (r) => r.score_overall != null || r.pinned,
    ),
    pinned_finalists: rows.filter(
      (r) => r.pinned && !TERMINAL.includes(r.status),
    ).length,
  };

  return NextResponse.json({ counts });
}
