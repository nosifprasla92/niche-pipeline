import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { logEvent } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabase
    .from("pipeline_profile")
    .select(
      "summary, saturation_notes, last_postmortem, generated_at, pattern_count, idea_count, founder_profile, external_signal, last_decision_digest",
    )
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    profile: data ?? {
      summary: "",
      saturation_notes: "",
      last_postmortem: null,
      generated_at: null,
      pattern_count: 0,
      idea_count: 0,
      founder_profile: {},
      external_signal: null,
      last_decision_digest: null,
    },
  });
}

const Channel = z.object({
  name: z.string().min(1).max(120),
  reach: z.string().max(200).default(""),
});

// Structured founder advantages. Drives distribution_fit + founder_fit in
// worker/scoring.ts and biases the generator. Stored on pipeline_profile.founder_profile.
const FounderProfileSchema = z.object({
  skills: z.array(z.string().min(1).max(80)).max(30).optional(),
  channels: z.array(Channel).max(20).optional(),
  weekly_hours: z.number().int().min(0).max(168).nullable().optional(),
  capital_usd: z.number().int().min(0).max(10_000_000).nullable().optional(),
  credibility: z.array(z.string().min(1).max(120)).max(20).optional(),
  constraints: z.string().max(2000).optional(),
  risk_tolerance: z.enum(["low", "medium", "high"]).nullable().optional(),
});

export async function PATCH(req: NextRequest) {
  let founder_profile: z.infer<typeof FounderProfileSchema>;
  try {
    const body = (await req.json()) as { founder_profile?: unknown };
    founder_profile = FounderProfileSchema.parse(body.founder_profile ?? body);
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid body";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { error } = await supabase
    .from("pipeline_profile")
    .update({ founder_profile })
    .eq("id", 1);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  logEvent("info", "profile.founder_updated", {
    skills: founder_profile.skills?.length ?? 0,
    channels: founder_profile.channels?.length ?? 0,
  });
  return NextResponse.json({ ok: true, founder_profile });
}
