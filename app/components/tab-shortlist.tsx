"use client";
import useSWR from "swr";
import { useState } from "react";
import { fetcher } from "@/lib/fetcher";
import type { DecisionDigest, Idea } from "@/lib/supabase";
import { FINALIST_PAUSE_THRESHOLD } from "@/lib/ranking";
import { StatusPill } from "./status-pill";
import { ScoreBadge, ScoreBreakdown } from "./score-badge";

type Engagement = {
  qa_count: number;
  notes_length: number;
  days_in_stage: number;
  bonus: number;
};
type RankedItem = { idea: Idea; engagement: Engagement; rank: number };

export function TabShortlist() {
  const { data, mutate } = useSWR<{ ranked: RankedItem[] }>(
    "/api/ranked",
    fetcher,
    { refreshInterval: 30000 },
  );
  const { data: profileData } = useSWR<{ profile: { last_decision_digest: DecisionDigest | null } }>(
    "/api/profile",
    fetcher,
    { refreshInterval: 60000 },
  );

  if (!data) return <div className="text-sm text-muted">Loading…</div>;

  const items = data.ranked ?? [];
  const finalists = items.filter((r) => r.idea.pinned);
  const candidates = items.filter((r) => !r.idea.pinned);
  const digest = profileData?.profile?.last_decision_digest ?? null;
  const paused = finalists.length >= FINALIST_PAUSE_THRESHOLD;

  if (items.length === 0) {
    return (
      <div className="max-w-[720px] text-sm text-muted py-12 text-center">
        No active ideas to rank yet. Pursue something from the Inbox and it&rsquo;ll
        show up here, scored.
      </div>
    );
  }

  return (
    <div className="max-w-[720px] space-y-8">
      {digest && <DigestCard digest={digest} />}

      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-border pb-2">
          <h2 className="font-mono text-[0.6875rem] uppercase tracking-wider text-accent">
            Finalists
          </h2>
          <span className="font-mono text-xs text-muted tabular-nums">
            {finalists.length}/{FINALIST_PAUSE_THRESHOLD}
          </span>
        </div>
        {finalists.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing pinned yet. Pin your strongest candidates below — at{" "}
            {FINALIST_PAUSE_THRESHOLD}, daily generation pauses so you commit instead
            of collecting.
          </p>
        ) : (
          <div className="space-y-3">
            {finalists.map((r) => (
              <ShortlistRow key={r.idea.id} item={r} onChange={() => mutate()} />
            ))}
          </div>
        )}
        {paused && (
          <p className="text-sm text-warning leading-relaxed">
            Daily generation is paused — you have {finalists.length} finalists. Kill
            or launch one to resume the stream.
          </p>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted border-b border-border pb-2">
          Ranked candidates
        </h2>
        <div className="space-y-3">
          {candidates.map((r) => (
            <ShortlistRow key={r.idea.id} item={r} onChange={() => mutate()} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ShortlistRow({
  item,
  onChange,
}: {
  item: RankedItem;
  onChange: () => void;
}) {
  const { idea, engagement } = item;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function togglePin() {
    setBusy(true);
    try {
      await fetch("/api/update-idea", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: idea.id, patch: { pinned: !idea.pinned } }),
      });
      onChange();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`border rounded-md bg-surface p-4 ${
        idea.pinned ? "border-accent/40" : "border-border"
      }`}
    >
      <div className="flex items-start gap-4">
        <div className="shrink-0 w-10 text-center">
          <ScoreBadge score={idea.score_overall} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <StatusPill status={idea.status} />
            <span className="font-mono text-[0.6875rem] text-muted tabular-nums">
              asked {engagement.qa_count}× · {engagement.days_in_stage}d ago
            </span>
          </div>
          <h3 className="font-display text-lg leading-tight">{idea.title}</h3>
          <button
            onClick={() => setOpen((v) => !v)}
            className="mt-1 font-mono text-[0.6875rem] uppercase tracking-wider text-muted hover:text-text transition-colors"
          >
            {open ? "Hide detail ↑" : "Detail ↓"}
          </button>
        </div>
        <button
          onClick={togglePin}
          disabled={busy}
          className={`shrink-0 px-3 py-1.5 text-sm rounded-md border transition-colors disabled:opacity-50 ${
            idea.pinned
              ? "border-accent/50 text-accent hover:bg-accent/10"
              : "border-border text-muted hover:text-text hover:bg-border/50"
          }`}
        >
          {idea.pinned ? "★ Finalist" : "☆ Pin"}
        </button>
      </div>

      {open && (
        <div className="mt-3 pl-14 space-y-3">
          <p className="text-sm text-text/90 leading-relaxed whitespace-pre-line max-w-[60ch]">
            {idea.description}
          </p>
          <ScoreBreakdown scores={idea.scores} />
        </div>
      )}
    </div>
  );
}

function DigestCard({ digest }: { digest: DecisionDigest }) {
  return (
    <div className="border border-accent/30 rounded-md bg-surface p-4 sm:p-5 space-y-3">
      <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-accent flex items-baseline justify-between">
        <span>Decide</span>
        <span className="text-muted">{relativeTime(digest.generated_at)}</span>
      </div>
      {digest.prompt && (
        <p className="font-display text-lg leading-relaxed text-text">
          {digest.prompt}
        </p>
      )}
      {digest.finalists?.length > 0 && (
        <ol className="space-y-1.5">
          {digest.finalists.map((f) => (
            <li key={f.idea_id} className="flex items-baseline gap-2 text-sm">
              <span className="font-mono text-xs text-muted tabular-nums shrink-0">
                {f.score_overall ?? "—"}
              </span>
              <span>
                <span className="text-text">{f.title}</span>
                {f.why && <span className="text-muted"> — {f.why}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function relativeTime(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
