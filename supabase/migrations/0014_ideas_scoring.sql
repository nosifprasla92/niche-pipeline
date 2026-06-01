-- Scoring spine for idea convergence. score_overall (0-100) is the equal-weighted
-- "Balanced" composite written by worker/scoring.ts (scoreIdeas); `scores` holds the
-- 1-10 component breakdown (market_pull, effort, distribution_fit, founder_fit,
-- conviction) + rationale. pinned marks a "finalist" — the convergence gates
-- (worker/schedule.ts auto-pause + the Shortlist tab) key off pinned-active count.
-- All nullable / defaulted so the existing rows are unaffected.

ALTER TABLE public.ideas
  ADD COLUMN IF NOT EXISTS score_overall integer,
  ADD COLUMN IF NOT EXISTS scores        jsonb,
  ADD COLUMN IF NOT EXISTS scored_at     timestamptz,
  ADD COLUMN IF NOT EXISTS score_model   text,
  ADD COLUMN IF NOT EXISTS pinned        boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS ideas_pinned_idx
  ON public.ideas (pinned) WHERE pinned;

CREATE INDEX IF NOT EXISTS ideas_score_overall_idx
  ON public.ideas (score_overall DESC NULLS LAST);
