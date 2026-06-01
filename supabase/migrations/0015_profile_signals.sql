-- Structured founder advantages + new signal feeds on the singleton pipeline_profile.
--
-- founder_profile (jsonb): skills, channels the founder already has, weekly hours,
--   capital, credibility domains, constraints, risk tolerance. Drives distribution_fit
--   + founder_fit in worker/scoring.ts and biases the generator prompt.
-- external_signal (jsonb): weekly WebSearch trend scan (worker/handlers/trendscan.ts)
--   the generator reads as priors — { scanned_at, signals: [{trend, why_now, source_url}] }.
-- last_decision_digest (jsonb): the weekly "stop and decide" finalists synthesis written
--   by the postmortem handler and rendered on the Shortlist tab.

ALTER TABLE public.pipeline_profile
  ADD COLUMN IF NOT EXISTS founder_profile      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS external_signal      jsonb,
  ADD COLUMN IF NOT EXISTS last_decision_digest jsonb;
