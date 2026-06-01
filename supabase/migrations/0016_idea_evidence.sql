-- Evidence loop: turns "validated" from an AI-written artifact into a real go/no-go
-- backed by captured signal. idea_evidence logs concrete validation results (landing
-- conversion, interview takeaways, ad CTR, waitlist signups, outreach replies...).
-- validation_decision gates the validating -> validated transition (enforced in
-- app/api/update-idea, surfaced in the validation tab against decision_rubric).
--
-- RLS enabled with no policies for parity with ideas/research_sources — only the
-- service-key client (lib/supabase.ts) touches this table.

CREATE TABLE IF NOT EXISTS public.idea_evidence (
  id          bigserial PRIMARY KEY,
  idea_id     bigint NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('landing','interview','ad','waitlist','outreach','other')),
  label       text NOT NULL,
  metric      text,
  value       text,
  signal      text NOT NULL DEFAULT 'neutral' CHECK (signal IN ('positive','neutral','negative')),
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idea_evidence_idea_id_idx
  ON public.idea_evidence (idea_id);

ALTER TABLE public.idea_evidence ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ideas
  ADD COLUMN IF NOT EXISTS validation_decision text NOT NULL DEFAULT 'pending'
    CHECK (validation_decision IN ('pending','go','no_go')),
  ADD COLUMN IF NOT EXISTS decided_at timestamptz;
