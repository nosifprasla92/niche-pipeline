import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;

if (!url || !key) {
  console.warn("[supabase] SUPABASE_URL or SUPABASE_SERVICE_KEY is missing");
}

export const supabase = createClient(url ?? "http://localhost", key ?? "missing", {
  auth: { persistSession: false },
});

export type Status =
  | "new"
  | "pursuing"
  | "researched"
  | "validating"
  | "validated"
  | "planning"
  | "plan_ready"
  | "in_progress"
  | "launched"
  | "killed";

// Allowed status transitions. Enforced in /api/update-idea route as a 400 guard
// until the TODOS P3 Postgres CHECK constraint lands. Single-source-of-truth for
// "what next step is legal from here." Add a row whenever a tab transitions an
// idea via PATCH status=... — silent UI bugs writing impossible states (e.g.,
// killed → in_progress) are rejected at the API boundary.
export const ALLOWED_TRANSITIONS: Partial<Record<Status, Status[]>> = {
  new: ["pursuing", "killed"],
  pursuing: ["researched", "killed"],
  researched: ["validating", "killed"],
  validating: ["validated", "killed"],
  validated: ["planning", "killed"],
  planning: ["plan_ready", "killed"],
  plan_ready: ["in_progress", "killed", "launched"],
  in_progress: ["launched", "plan_ready", "killed"],
  launched: ["in_progress", "killed"],
  killed: [],
};

export type IncomeBracket = "lifestyle" | "business";

export type InsightPoint = {
  text: string;
  important?: boolean;
};

export type Idea = {
  id: number;
  created_at: string;
  updated_at: string;
  title: string;
  description: string;
  tags: string[] | null;
  why_it_works: InsightPoint[];
  devils_advocate: InsightPoint[];
  status: Status;
  income_bracket: IncomeBracket | null;

  // Research output
  competitors_above_50: number | null;
  competitor_complaints: string | null;
  competition_analysis: string | null;
  effort_weeks: number | null;
  effort_breakdown: string | null;
  zero_paid_path: string | null;
  researched_at: string | null;

  // Validation kit (routine 3)
  landing_copy: string | null;
  interview_questions: string | null;
  ad_test_plan: string | null;
  validation_signals: string | null;
  decision_rubric: string | null;
  distribution_beachhead: string | null;
  open_questions: string | null;
  pricing_anchor: string | null;
  validation_recap: string | null;
  validated_at: string | null;

  // Plan
  business_plan: BusinessPlan | null;
  first_actions: string[] | null;
  plan_ready_at: string | null;

  // Kill
  kill_reason: string | null;
  killed_at: string | null;

  // Scoring (worker/scoring.ts writes these). score_overall is the 0-100
  // equal-weighted "Balanced" composite; scores is the 1-10 component breakdown.
  score_overall: number | null;
  scores: ScoreComponents | null;
  scored_at: string | null;
  score_model: string | null;
  pinned: boolean;

  // Evidence loop / go-no-go gate (migration 0016 + tab-validating)
  validation_decision: ValidationDecision;
  decided_at: string | null;

  // Pre-existing DB columns the type had drifted from (present since the
  // original build kit; modelled here so reads/patches stay typed).
  competition_score: number | null;
  marketing_cost_3mo: number | null;
  marketing_breakdown: string | null;
  passed_reason: string | null;

  user_notes: string | null;
};

export type ValidationDecision = "pending" | "go" | "no_go";

/** 1-10 per component; score_overall = round(mean(components) * 10). "effort" is
 * inverted so higher = faster/cheaper to an MVP. rationale is one short paragraph. */
export type ScoreComponents = {
  market_pull: number;
  effort: number;
  distribution_fit: number;
  founder_fit: number;
  conviction: number;
  rationale: string;
};

export type FounderChannel = {
  name: string;
  /** Free text, e.g. "1,200 newsletter subs", "active in 3 niche Slack groups". */
  reach: string;
};

/** Structured founder advantages. Drives distribution_fit + founder_fit in scoring
 * and biases the generator. Stored on pipeline_profile.founder_profile (jsonb). */
export type FounderProfile = {
  skills?: string[];
  channels?: FounderChannel[];
  weekly_hours?: number | null;
  capital_usd?: number | null;
  credibility?: string[];
  constraints?: string;
  risk_tolerance?: "low" | "medium" | "high" | null;
};

export type EvidenceKind =
  | "landing"
  | "interview"
  | "ad"
  | "waitlist"
  | "outreach"
  | "other";
export type EvidenceSignal = "positive" | "neutral" | "negative";

export type IdeaEvidence = {
  id: number;
  idea_id: number;
  kind: EvidenceKind;
  label: string;
  metric: string | null;
  value: string | null;
  signal: EvidenceSignal;
  notes: string | null;
  created_at: string;
};

export type ExternalSignalItem = {
  trend: string;
  why_now: string;
  source_url: string;
};

/** Weekly WebSearch trend scan (worker/handlers/trendscan.ts), read by the
 * generator as soft priors. Stored on pipeline_profile.external_signal (jsonb). */
export type ExternalSignal = {
  scanned_at: string;
  signals: ExternalSignalItem[];
};

export type DecisionFinalist = {
  idea_id: number;
  title: string;
  score_overall: number | null;
  rank: number;
  why: string;
};

/** Weekly "stop and decide" synthesis written by the postmortem handler and
 * rendered on the Shortlist tab. Stored on pipeline_profile.last_decision_digest. */
export type DecisionDigest = {
  generated_at: string;
  prompt: string;
  finalists: DecisionFinalist[];
};

export type TaskDetail = {
  task: string;
  steps: string[];
};

export type BusinessPlan = {
  executive_summary?: string;
  target_customer?: string;
  value_proposition?: string;
  offer?: {
    product_or_service?: string;
    pricing_model?: string;
    landing_page_strategy?: string;
  };
  go_to_market_zero_paid?: string[];
  go_to_market_paid_after_10_customers?: string[];
  launch_plan_12_weeks?: { weeks: string; title: string; tasks: TaskDetail[] }[];
  tools_stack?: string[];
  financial_projection?: {
    months_1_3?: string;
    months_4_6?: string;
    month_12?: string;
  };
  biggest_risks?: string[];
  kill_conditions?: string[];
};

export function normalizeTask(t: string | TaskDetail): TaskDetail {
  if (typeof t === "string") return { task: t, steps: [] };
  return t;
}

export type ResearchSourceDataPoint = {
  metric: string;
  value: string;
  context?: string;
  page_or_quote?: string;
};

export type ResearchSource = {
  id: number;
  url: string;
  title: string;
  source_type: "pdf" | "article" | "report" | "other";
  summary: string;
  key_data_points: ResearchSourceDataPoint[];
  tags: string[];
  ingested_at: string;
  created_at: string;
  updated_at: string;
};

export type IdeaQuestion = {
  id: number;
  idea_id: number;
  question: string;
  answer: string;
  model: string;
  thinking_tokens: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  created_at: string;
};

export type FeedbackPattern = {
  id: number;
  created_at: string;
  pattern_type: "like" | "dislike";
  pattern: string;
  confidence: number;
  source_idea_id: number | null;
};

export type RoutineName =
  | "generator"
  | "researcher"
  | "validator"
  | "planner"
  | "postmortem"
  | "rescore"
  | "trendscan";

export type RoutineRunStatus =
  | "triggered"
  | "accepted"
  | "fire_failed"
  | "completed"
  | "error"
  | "timed_out"
  | "cancelled";

export type TriggeredBy = "cron" | "ui" | "callback";

export type CostPayload = {
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
};

/** Shape every worker handler returns: human-readable summary + cost payload
 * threaded from the SDK. Lives here (not in worker/) to avoid a circular
 * import: worker/index.ts dispatches to handlers, handlers need this type. */
export type HandlerResult = {
  summary: string;
  cost: CostPayload | null;
};

export type RoutineRun = {
  id: number;
  routine_name: RoutineName;
  started_at: string;
  finished_at: string | null;
  status: RoutineRunStatus;
  triggered_by: TriggeredBy;
  idea_context_id: number | null;
  error_message: string | null;
  fire_response_body: string | null;
  summary: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
};
