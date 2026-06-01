import {
  type CostPayload,
  type HandlerResult,
  type RoutineRun,
  supabase,
} from "../../lib/supabase";
import { getFounderProfile, scoreIdeas, type ScoreableIdea } from "../scoring";
import { addCost } from "../cost";

// Re-score the entire active idea pool in one routine. Triggered from the Profile
// tab after the founder edits their advantages (which shift distribution_fit +
// founder_fit), or whenever the shortlist feels stale. Active = everything still in
// the funnel (not killed, not launched). Batched so a single scoring prompt stays
// sane even as the pool grows. Runs on the Max plan (free).

const RESCORE_STATUSES = [
  "new",
  "pursuing",
  "researched",
  "validating",
  "validated",
  "planning",
  "plan_ready",
  "in_progress",
];
const BATCH = 12;

export async function handleRescore(_run: RoutineRun): Promise<HandlerResult> {
  const { data, error } = await supabase
    .from("ideas")
    .select(
      "id, title, description, tags, income_bracket, why_it_works, devils_advocate, competitors_above_50, competitor_complaints, competition_analysis, effort_weeks, zero_paid_path, distribution_beachhead, pricing_anchor, validation_signals",
    )
    .in("status", RESCORE_STATUSES)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`fetch ideas: ${error.message}`);

  const ideas = (data ?? []) as ScoreableIdea[];
  if (ideas.length === 0) {
    return { summary: "Re-score: no active ideas to score", cost: null };
  }

  const profile = await getFounderProfile();

  let totalCost: CostPayload | null = null;
  let scoredTotal = 0;
  for (let i = 0; i < ideas.length; i += BATCH) {
    const batch = ideas.slice(i, i + BATCH);
    const { scored, cost } = await scoreIdeas(batch, profile);
    scoredTotal += scored;
    totalCost = addCost(totalCost, cost);
  }

  return {
    summary: `Re-scored ${scoredTotal}/${ideas.length} active ideas`,
    cost: totalCost,
  };
}
