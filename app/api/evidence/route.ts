import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Evidence loop: concrete signal the founder collected while validating an idea
// (landing conversion, interview takeaways, ad CTR, waitlist signups, replies).
// Read-only by idea; writes are small and append-only. No AI, no spend gate.

export async function GET(req: NextRequest) {
  const ideaId = Number(req.nextUrl.searchParams.get("idea_id"));
  if (!Number.isFinite(ideaId) || ideaId <= 0) {
    return NextResponse.json({ error: "idea_id required" }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("idea_evidence")
    .select("*")
    .eq("idea_id", ideaId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ evidence: data ?? [] });
}

const Body = z.object({
  idea_id: z.number().int().positive(),
  kind: z.enum(["landing", "interview", "ad", "waitlist", "outreach", "other"]),
  label: z.string().min(1).max(200),
  metric: z.string().max(120).nullable().optional(),
  value: z.string().max(120).nullable().optional(),
  signal: z.enum(["positive", "neutral", "negative"]).default("neutral"),
  notes: z.string().max(2000).nullable().optional(),
});

export async function POST(req: NextRequest) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid body";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const { data, error } = await supabase
    .from("idea_evidence")
    .insert({
      idea_id: body.idea_id,
      kind: body.kind,
      label: body.label,
      metric: body.metric ?? null,
      value: body.value ?? null,
      signal: body.signal,
      notes: body.notes ?? null,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ evidence: data });
}

export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  const { error } = await supabase.from("idea_evidence").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
