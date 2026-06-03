// Pure ranking math — no AI, no DB. Kept separate from worker/scoring.ts so the
// blend is unit-testable in isolation (see lib/ranking.test.ts).
//
// Two numbers combine into the Shortlist order:
//   score_overall — the model's merit judgement (0-100), from worker/scoring.ts.
//   engagement    — YOUR attention (questions asked, notes written, recency).
// Merit leads; engagement is a bounded nudge so the idea you can't stop poking
// floats up without letting a thin-but-obsessed idea outrank a strong one.

export const ENGAGEMENT_BONUS_CAP = 20;

// Portfolio crowding — the anti-monoculture nudge. An idea whose SHAPE
// (buyer × mechanism, see lib/idea-shape.ts) already dominates the active pool is
// down-ranked so a genuinely different idea of similar merit floats above it.
// Bounded and slightly above the engagement cap so a crowded-but-poked idea can be
// overtaken by a unique one, while merit still leads (a strong crowded idea beats a
// weak unique one).
export const CROWDING_PENALTY_CAP = 25;
/** A shape may occupy up to this fraction of the pool penalty-free. */
const CROWD_FREE_SHARE = 0.34;
/** No crowding below this many same-shape ideas — small pools aren't monocultures. */
const CROWD_MIN_COUNT = 3;

// Aggressive convergence thresholds — single source of truth shared by the worker
// (worker/schedule.ts, app/api/update-idea) and the UI (Shortlist, header banner).
/** Once this many ideas are pinned as finalists, the daily generator auto-pauses. */
export const FINALIST_PAUSE_THRESHOLD = 3;
/** Hard cap on ideas in the `in_progress` (actively building) stage. */
export const WIP_LIMIT = 1;

export type ScoreInput = {
  market_pull: number;
  effort: number;
  distribution_fit: number;
  founder_fit: number;
  conviction: number;
};

/** Equal-weighted "Balanced" composite: mean of the five 1-10 components × 10,
 * clamped to 0-100. Components outside 1-10 are clamped first so a stray model
 * value can't blow up the scale. */
export function scoreOverall(c: ScoreInput): number {
  const clamp10 = (n: number) => Math.max(0, Math.min(10, Number.isFinite(n) ? n : 0));
  const mean =
    (clamp10(c.market_pull) +
      clamp10(c.effort) +
      clamp10(c.distribution_fit) +
      clamp10(c.founder_fit) +
      clamp10(c.conviction)) /
    5;
  return Math.max(0, Math.min(100, Math.round(mean * 10)));
}

export type EngagementInputs = {
  /** number of idea_questions rows for the idea */
  qaCount: number;
  /** length of user_notes in characters */
  notesLength: number;
  /** days since the idea was last touched (updated_at) */
  daysInStage: number;
};

/** Bounded 0..ENGAGEMENT_BONUS_CAP. Q&A dominates (deliberate interrogation is the
 * strongest "I care" signal), notes contribute a little, and a freshness factor
 * decays the bonus for ideas you've stopped touching so the shortlist tracks
 * current attention rather than historical poking. */
export function engagementBonus({
  qaCount,
  notesLength,
  daysInStage,
}: EngagementInputs): number {
  const qa = Math.min(14, Math.max(0, qaCount) * 3.5);
  const notes = Math.min(4, Math.max(0, notesLength) / 250);
  const raw = qa + notes; // up to 18
  const freshness = daysInStage <= 7 ? 1 : daysInStage <= 21 ? 0.6 : 0.3;
  return Math.round(Math.min(ENGAGEMENT_BONUS_CAP, raw * freshness));
}

/** Crowding penalty (0..CROWDING_PENALTY_CAP) for an idea whose shape appears
 * `shapeCount` times in a pool of `totalActive`. Zero until a shape clears
 * CROWD_MIN_COUNT and exceeds CROWD_FREE_SHARE of the pool, then ramps linearly to
 * the cap as the shape approaches total dominance. Untagged ideas (caller passes
 * shapeCount 0) are never penalized. */
export function crowdingPenalty(shapeCount: number, totalActive: number): number {
  if (totalActive <= 0 || shapeCount < CROWD_MIN_COUNT) return 0;
  const share = shapeCount / totalActive;
  if (share <= CROWD_FREE_SHARE) return 0;
  const scaled = (share - CROWD_FREE_SHARE) / (1 - CROWD_FREE_SHARE);
  return Math.round(CROWDING_PENALTY_CAP * Math.min(1, Math.max(0, scaled)));
}

/** Final shortlist sort key. Unscored ideas (null) sort to the bottom on merit
 * but can still earn their engagement bonus. crowdPenalty defaults to 0 so callers
 * with no portfolio context (and existing tests) are unaffected. */
export function blendedRank(
  scoreOverallValue: number | null,
  engagement: EngagementInputs,
  crowdPenalty: number = 0,
): number {
  return (scoreOverallValue ?? 0) + engagementBonus(engagement) - crowdPenalty;
}

/** Whole days between an ISO timestamp and now (>= 0). */
export function daysSince(iso: string, now: number = Date.now()): number {
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.floor(ms / 86_400_000);
}
