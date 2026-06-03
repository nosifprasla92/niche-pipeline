import { NextResponse } from "next/server";
import { supabase, type Idea } from "@/lib/supabase";
import {
  blendedRank,
  crowdingPenalty,
  daysSince,
  engagementBonus,
} from "@/lib/ranking";
import { hasShape, shapeCounts, shapeKey } from "@/lib/idea-shape";

export const dynamic = "force-dynamic";

// The Shortlist data source. Returns every active (in-funnel, non-killed,
// non-launched) idea with its engagement signal and a blended rank
// (merit score + bounded engagement bonus, see lib/ranking.ts), sorted desc.

const ACTIVE_STATUSES = [
  "new",
  "pursuing",
  "researched",
  "validating",
  "validated",
  "planning",
  "plan_ready",
  "in_progress",
];

export async function GET() {
  const { data: ideasData, error } = await supabase
    .from("ideas")
    .select("*")
    .in("status", ACTIVE_STATUSES);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const ideas = (ideasData ?? []) as Idea[];

  // Engagement = how much the founder has personally interrogated each idea.
  // One grouped read of idea_questions, counted in JS (the table is small and
  // grows slowly).
  const ids = ideas.map((i) => i.id);
  const qaCounts = new Map<number, number>();
  if (ids.length > 0) {
    const { data: qaRows, error: qaErr } = await supabase
      .from("idea_questions")
      .select("idea_id")
      .in("idea_id", ids);
    if (qaErr) return NextResponse.json({ error: qaErr.message }, { status: 500 });
    for (const r of (qaRows ?? []) as { idea_id: number }[]) {
      qaCounts.set(r.idea_id, (qaCounts.get(r.idea_id) ?? 0) + 1);
    }
  }

  // Anti-monoculture crowding: an idea whose shape (buyer × mechanism) dominates
  // the active pool is down-ranked so a genuinely different idea of similar merit
  // surfaces above the pile. Counts span the whole active set, computed once.
  const counts = shapeCounts(ideas);
  const totalActive = ideas.length;

  const now = Date.now();
  const ranked = ideas
    .map((idea) => {
      const eng = {
        qaCount: qaCounts.get(idea.id) ?? 0,
        notesLength: idea.user_notes?.length ?? 0,
        daysInStage: daysSince(idea.updated_at, now),
      };
      const penalty = hasShape(idea)
        ? crowdingPenalty(counts.get(shapeKey(idea)) ?? 0, totalActive)
        : 0;
      return {
        idea,
        engagement: {
          qa_count: eng.qaCount,
          notes_length: eng.notesLength,
          days_in_stage: eng.daysInStage,
          bonus: engagementBonus(eng),
        },
        crowding_penalty: penalty,
        rank: blendedRank(idea.score_overall, eng, penalty),
      };
    })
    .sort((a, b) => b.rank - a.rank);

  return NextResponse.json({ ranked });
}
