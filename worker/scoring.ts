import { z } from "zod";
import {
  supabase,
  type CostPayload,
  type FounderProfile,
  type IncomeBracket,
  type InsightPoint,
} from "../lib/supabase";
import { scoreOverall } from "../lib/ranking";
import { DEFAULT_MODEL, generateStructured } from "./claude";

// Shared "Balanced" scoring rubric. Runs on the worker via the Max plan (free) —
// called by the generator (score the 5 new ideas), researcher + validator
// (re-score the one idea with richer context), and the rescore routine (re-score
// the whole active pool, e.g. after the founder edits their profile).
//
// Balanced = the five components are equal-weighted. score_overall is computed in
// lib/ranking.ts from the model's 1-10 component judgements; the model does NOT
// pick the composite, so the weighting stays in our control, not the prompt's.

export const SCORE_MODEL = DEFAULT_MODEL;

/** Minimum shape scoreIdeas needs. Handlers pass whatever context they have;
 * richer fields (research/validation) sharpen the score but are all optional. */
export type ScoreableIdea = {
  id: number;
  title: string;
  description: string;
  tags?: string[] | null;
  income_bracket?: IncomeBracket | null;
  why_it_works?: InsightPoint[] | null;
  devils_advocate?: InsightPoint[] | null;
  competitors_above_50?: number | null;
  competitor_complaints?: string | null;
  competition_analysis?: string | null;
  effort_weeks?: number | null;
  zero_paid_path?: string | null;
  distribution_beachhead?: string | null;
  pricing_anchor?: string | null;
  validation_signals?: string | null;
};

const ComponentScore = z.object({
  idea_id: z.number().int().positive(),
  market_pull: z.number().min(1).max(10),
  effort: z.number().min(1).max(10),
  distribution_fit: z.number().min(1).max(10),
  founder_fit: z.number().min(1).max(10),
  conviction: z.number().min(1).max(10),
  rationale: z.string().min(10).max(600),
});

const ScoresSchema = z.object({
  scores: z.array(ComponentScore),
});

const EMPTY_COST: CostPayload = {
  input_tokens: null,
  output_tokens: null,
  cost_usd: null,
};

/** Read the singleton founder profile. Returns null (never throws) on miss so a
 * profile blip degrades scoring gracefully rather than failing the host run. */
export async function getFounderProfile(): Promise<FounderProfile | null> {
  const { data, error } = await supabase
    .from("pipeline_profile")
    .select("founder_profile")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    console.error("[scoring] founder profile read failed:", error.message);
    return null;
  }
  return (data?.founder_profile as FounderProfile | null) ?? null;
}

export function formatFounderProfile(p: FounderProfile | null): string {
  if (!p || Object.keys(p).length === 0) {
    return "(no founder profile yet — score distribution_fit and founder_fit conservatively around 5/10 and say so in the rationale)";
  }
  const lines: string[] = [];
  if (p.skills?.length) lines.push(`Skills: ${p.skills.join(", ")}`);
  if (p.channels?.length)
    lines.push(
      `Distribution channels already owned: ${p.channels
        .map((c) => `${c.name} (${c.reach})`)
        .join("; ")}`,
    );
  if (p.weekly_hours != null) lines.push(`Weekly hours available: ${p.weekly_hours}`);
  if (p.capital_usd != null) lines.push(`Capital to invest: $${p.capital_usd}`);
  if (p.credibility?.length)
    lines.push(`Credibility / authority in: ${p.credibility.join(", ")}`);
  if (p.risk_tolerance) lines.push(`Risk tolerance: ${p.risk_tolerance}`);
  if (p.constraints) lines.push(`Hard constraints: ${p.constraints}`);
  return lines.length ? lines.join("\n") : "(profile present but empty)";
}

function formatIdea(i: ScoreableIdea): string {
  const parts: string[] = [
    `IDEA #${i.id} — ${i.title}`,
    i.income_bracket ? `bracket: ${i.income_bracket}` : "",
    i.tags?.length ? `tags: ${i.tags.join(", ")}` : "",
    `description: ${i.description}`,
  ];
  if (i.effort_weeks != null) parts.push(`effort (weeks to MVP): ${i.effort_weeks}`);
  if (i.competitors_above_50 != null)
    parts.push(`competitors charging >$50: ${i.competitors_above_50}`);
  if (i.competition_analysis) parts.push(`competition: ${i.competition_analysis}`);
  if (i.competitor_complaints)
    parts.push(`competitor complaints: ${i.competitor_complaints}`);
  if (i.zero_paid_path) parts.push(`zero-paid path: ${i.zero_paid_path}`);
  if (i.distribution_beachhead) parts.push(`beachhead: ${i.distribution_beachhead}`);
  if (i.pricing_anchor) parts.push(`pricing anchor: ${i.pricing_anchor}`);
  if (i.validation_signals) parts.push(`validation signals: ${i.validation_signals}`);
  return parts.filter(Boolean).join("\n");
}

function buildPrompt(ideas: ScoreableIdea[], profile: FounderProfile | null): string {
  return `You are scoring small-business ideas for a solo founder so they can converge on ONE to build next. Score every idea on five components, each an INTEGER 1-10. Be discriminating — use the full range; do not cluster everything at 6-8.

FOUNDER PROFILE (ground distribution_fit + founder_fit in this — an idea is only "startable soon" if it fits what this person already has):
${formatFounderProfile(profile)}

COMPONENTS (all equally weighted downstream — judge each independently):
- market_pull: how strong and urgent is the demand, AND how open is the niche? Are people already paying or hacking around this, with NO well-loved incumbent already owning it? 10 = obvious bleeding-neck pain with budget in an underserved niche. Knock points off for crowded categories full of entrenched, well-funded incumbents where a solo founder has no defensible wedge.
- effort: how FAST to a first sellable MVP, measured against a 6–12 week FULL-TIME solo build budget? This is INVERTED — 10 = shippable full-time in ~6 weeks or less; 5 = right at the 12-week edge; 1 = many months of build before any signal.
- distribution_fit: can THIS founder reach the first ~10 customers using a channel they already have (above), with no paid ads? 10 = they already talk to these exact people.
- founder_fit: does it match the founder's skills, credibility, capital, hours, and risk tolerance? 10 = squarely in their wheelhouse.
- conviction: all-in, how likely is this to become a real, durable income stream worth the founder's focus? 10 = high.

Write a one-sentence rationale per idea naming the single biggest reason it scored high or low.

IDEAS TO SCORE:
${ideas.map(formatIdea).join("\n\n")}

Return JSON: { "scores": [ { "idea_id": <number>, "market_pull": 1-10, "effort": 1-10, "distribution_fit": 1-10, "founder_fit": 1-10, "conviction": 1-10, "rationale": "..." }, ... one per idea ] }`;
}

/**
 * Score the given ideas and write score_overall / scores / scored_at / score_model
 * to each. Self-contained: callers persist their own outputs first, then hand the
 * ideas here. Never throws on a per-row write miss — scoring is decorative relative
 * to the handler's primary job, so a failed score must not fail the run. Returns the
 * count written + the SDK cost so the caller can fold it into the run's cost.
 */
export async function scoreIdeas(
  ideas: ScoreableIdea[],
  profile: FounderProfile | null,
  opts?: { model?: string },
): Promise<{ scored: number; cost: CostPayload }> {
  if (ideas.length === 0) return { scored: 0, cost: EMPTY_COST };

  const model = opts?.model ?? SCORE_MODEL;
  const { value, cost } = await generateStructured({
    prompt: buildPrompt(ideas, profile),
    schema: ScoresSchema,
    model,
  });

  const byId = new Map(ideas.map((i) => [i.id, true]));
  const scoredAt = new Date().toISOString();
  let scored = 0;

  for (const s of value.scores) {
    if (!byId.has(s.idea_id)) continue; // ignore hallucinated ids
    const overall = scoreOverall(s);
    const { error } = await supabase
      .from("ideas")
      .update({
        score_overall: overall,
        scores: {
          market_pull: s.market_pull,
          effort: s.effort,
          distribution_fit: s.distribution_fit,
          founder_fit: s.founder_fit,
          conviction: s.conviction,
          rationale: s.rationale,
        },
        scored_at: scoredAt,
        score_model: model,
      })
      .eq("id", s.idea_id);
    if (error) {
      console.error(`[scoring] write failed for idea #${s.idea_id}:`, error.message);
      continue;
    }
    scored++;
  }

  return { scored, cost };
}
