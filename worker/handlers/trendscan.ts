import { z } from "zod";
import {
  supabase,
  type FounderProfile,
  type HandlerResult,
  type RoutineRun,
} from "../../lib/supabase";
import { DEFAULT_MODEL, generateStructured } from "../claude";
import { formatFounderProfile } from "../scoring";

// Weekly (or on-demand) web scan for fresh, emerging problems the founder could
// wedge into — kept OUT of the daily generator so that critical path stays fast
// and deterministic. Writes pipeline_profile.external_signal, which the generator
// reads as soft priors. Runs on the Max plan with WebSearch enabled.

const TrendScanSchema = z.object({
  signals: z
    .array(
      z.object({
        trend: z.string().min(8).max(220),
        why_now: z.string().min(8).max(400),
        source_url: z.string().max(500).default(""),
      }),
    )
    .min(1)
    .max(8),
});

function buildPrompt(
  profile: FounderProfile | null,
  summary: string | null,
  likes: string[],
): string {
  return `You are a trend scout for a solo founder who wants to start a small, bootstrapped business soon. Use WebSearch to find 4-6 FRESH, emerging problems or shifts (last ~6 months) that a one-person team could wedge into — new platform changes, regulatory shifts, tool/API launches, behavior changes, communities voicing an unmet need, or pricing/market gaps.

Bias toward things that fit this founder so the signal is actionable, but do not force-fit:
FOUNDER SUMMARY: ${summary ?? "(none yet)"}
FOUNDER ADVANTAGES:
${formatFounderProfile(profile)}
FOUNDER LIKES: ${likes.length ? likes.join("; ") : "(none recorded)"}

Rules:
- Each signal must be genuinely RECENT — something that changed lately, not an evergreen "people want X". Lead "why_now" with what just changed.
- Prefer signals with a real, citable source. Put the URL you found via WebSearch in source_url. Do not invent URLs; leave source_url empty rather than fabricate.
- Skip anything requiring inventory, hardware, two-sided marketplaces, heavy regulation, or paid ads from day one.

Return JSON: { "signals": [ { "trend": "the emerging opening, 1 sentence", "why_now": "what changed recently that makes this live now", "source_url": "https://… or empty" }, ... ] }`;
}

export async function handleTrendscan(_run: RoutineRun): Promise<HandlerResult> {
  const [profileRes, likesRes] = await Promise.all([
    supabase
      .from("pipeline_profile")
      .select("founder_profile, summary")
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("feedback_patterns").select("pattern").eq("pattern_type", "like"),
  ]);

  const profileRow = profileRes.data as
    | { founder_profile: FounderProfile | null; summary: string | null }
    | null;
  const founderProfile = profileRow?.founder_profile ?? null;
  const summary = profileRow?.summary ?? null;
  const likes = ((likesRes.data ?? []) as { pattern: string }[]).map(
    (r) => r.pattern,
  );

  const { value, cost } = await generateStructured({
    prompt: buildPrompt(founderProfile, summary, likes),
    schema: TrendScanSchema,
    model: DEFAULT_MODEL,
    allowedTools: ["WebSearch"],
    maxTurns: 6,
    timeoutMs: 10 * 60_000,
  });

  const external_signal = {
    scanned_at: new Date().toISOString(),
    signals: value.signals,
  };

  const { error } = await supabase
    .from("pipeline_profile")
    .update({ external_signal })
    .eq("id", 1);
  if (error) throw new Error(`update external_signal: ${error.message}`);

  return {
    summary: `Scanned trends — ${value.signals.length} fresh signal(s) captured`,
    cost,
  };
}
