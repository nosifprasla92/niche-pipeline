import { NextRequest, NextResponse } from "next/server";
import { checkInFlight, insertTriggered } from "@/lib/routine-runs";
import { logEvent } from "@/lib/log";

// Enqueue-only. The local worker re-scores the whole active pool via Claude Max
// (worker/handlers/rescore.ts). Gated by the spend guard inside insertTriggered.

export async function POST(_req: NextRequest) {
  logEvent("info", "enqueue.start", { routine: "rescore", triggered_by: "ui" });

  const insert = await insertTriggered("rescore", "ui", null);
  if (!insert.ok && "conflict" in insert) {
    const inFlight = await checkInFlight("rescore");
    return NextResponse.json(
      {
        error: "conflict",
        conflict: {
          run_id: inFlight?.id ?? null,
          started_at: inFlight?.started_at ?? null,
        },
      },
      { status: 409 },
    );
  }
  if (!insert.ok) {
    return NextResponse.json({ error: insert.error }, { status: 500 });
  }

  logEvent("info", "enqueue.queued", { run_id: insert.id, routine: "rescore" });
  return NextResponse.json({ ok: true, run_id: insert.id });
}
