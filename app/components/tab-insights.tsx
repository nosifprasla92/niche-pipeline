"use client";
import useSWR from "swr";
import { useState } from "react";
import { fetcher } from "@/lib/fetcher";
import { FeedbackPattern } from "@/lib/supabase";

// Insights data changes at most weekly (the post-mortem) or on direct user
// edits (which call mutate() inline). A 5-minute backstop is plenty; SWR still
// revalidates on focus, so returning to the tab refreshes immediately.
const REFRESH_MS = 300_000;

type Funnel = {
  suggested: number;
  pursued: number;
  validated: number;
  launched: number;
  killed: number;
};

type RecapPattern = {
  id?: number;
  pattern_type: "like" | "dislike";
  pattern: string;
  confidence?: number;
};

type LastPostmortem = {
  ran_at: string;
  killed_count: number;
  pool_count: number;
  added: RecapPattern[];
  retired: Array<{ pattern_type: "like" | "dislike"; pattern: string }>;
  saturated_tuples: Array<{ tuple: string; count: number }>;
  saturation_notes: string;
} | null;

type Profile = {
  summary: string;
  saturation_notes: string;
  last_postmortem: LastPostmortem;
  generated_at: string | null;
  pattern_count: number;
  idea_count: number;
};

export function TabInsights() {
  const { data: pdata, mutate: mutateP } = useSWR<{ patterns: FeedbackPattern[] }>(
    "/api/patterns?limit=100",
    fetcher,
    { refreshInterval: REFRESH_MS },
  );
  const { data: fdata } = useSWR<{ funnel: Funnel }>(
    "/api/ideas/funnel",
    fetcher,
    { refreshInterval: REFRESH_MS },
  );
  const { data: profileData } = useSWR<{ profile: Profile }>(
    "/api/profile",
    fetcher,
    { refreshInterval: REFRESH_MS },
  );
  const profile = profileData?.profile;
  const [newPattern, setNewPattern] = useState("");
  const [newType, setNewType] = useState<"like" | "dislike">("dislike");
  const [adding, setAdding] = useState(false);

  const patterns = pdata?.patterns ?? [];
  const likes = patterns.filter((p) => p.pattern_type === "like");
  const dislikes = patterns.filter((p) => p.pattern_type === "dislike");

  const suggested = fdata?.funnel.suggested ?? 0;
  const pursued = fdata?.funnel.pursued ?? 0;
  const validated = fdata?.funnel.validated ?? 0;
  const launched = fdata?.funnel.launched ?? 0;
  const killed = fdata?.funnel.killed ?? 0;

  async function addPattern() {
    if (!newPattern.trim()) return;
    await fetch("/api/patterns", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pattern_type: newType, pattern: newPattern.trim() }),
    });
    setNewPattern("");
    setAdding(false);
    mutateP();
  }

  async function removePattern(id: number) {
    await fetch(`/api/patterns?id=${id}`, { method: "DELETE" });
    mutateP();
  }

  const recap = profile?.last_postmortem ?? null;
  const recapHasChanges =
    recap != null && (recap.added.length > 0 || recap.retired.length > 0);

  return (
    <div className="space-y-8 max-w-[720px]">
      {recapHasChanges && recap ? <RecapCard recap={recap} /> : null}

      {suggested > 0 ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <Stat label="Suggested (30d)" value={suggested} tone="muted" />
            <Stat label="Pursued" value={pursued} tone="accent" />
            <Stat label="Validated" value={validated} tone="info" />
            <Stat label="Launched" value={launched} tone="success" />
          </div>
          {killed > 0 ? (
            <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted">
              {killed} killed / triaged out
            </div>
          ) : null}
        </div>
      ) : null}

      {profile?.summary ? (
        <div className="space-y-2">
          <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-accent flex items-baseline justify-between">
            <span>Profile</span>
            {profile.generated_at && (
              <span>{relativeTime(profile.generated_at)}</span>
            )}
          </div>
          <p className="font-display text-lg leading-relaxed text-text whitespace-pre-wrap">
            {profile.summary}
          </p>
        </div>
      ) : null}

      {profile?.saturation_notes ? (
        <div className="space-y-2">
          <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted">
            Cool off
          </div>
          <p className="text-sm leading-relaxed text-text whitespace-pre-wrap">
            {profile.saturation_notes}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
        <PatternColumn
          title="Likes"
          count={likes.length}
          tone="like"
          patterns={likes}
          onRemove={removePattern}
        />
        <PatternColumn
          title="Avoids"
          count={dislikes.length}
          tone="dislike"
          patterns={dislikes}
          onRemove={removePattern}
        />
      </div>

      {!adding ? (
        <button
          onClick={() => setAdding(true)}
          className="text-sm text-muted hover:text-text transition-colors"
        >
          + Add preference
        </button>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="flex gap-2 items-center">
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as "like" | "dislike")}
              className="text-sm px-3 py-1.5 rounded-md border border-border bg-transparent focus:outline-none focus:border-accent"
            >
              <option value="dislike">Avoid</option>
              <option value="like">Like</option>
            </select>
          </div>
          <input
            autoFocus
            value={newPattern}
            onChange={(e) => setNewPattern(e.target.value)}
            placeholder="e.g. avoid anything with physical inventory"
            className="w-full sm:flex-1 text-sm px-3 py-1.5 rounded-md border border-border bg-transparent focus:outline-none focus:border-accent"
          />
          <div className="flex gap-2 items-center">
            <button
              onClick={addPattern}
              className="px-4 py-2 text-sm rounded-md bg-text text-bg hover:opacity-90 transition-opacity"
            >
              Add
            </button>
            <button
              onClick={() => {
                setAdding(false);
                setNewPattern("");
              }}
              className="text-sm text-muted hover:text-text"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

function RecapCard({ recap }: { recap: NonNullable<LastPostmortem> }) {
  const likes = recap.added.filter((p) => p.pattern_type === "like");
  const dislikes = recap.added.filter((p) => p.pattern_type === "dislike");
  return (
    <div className="border border-border rounded-md bg-surface p-4 sm:p-5 space-y-3">
      <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted flex items-baseline justify-between">
        <span>Last post-mortem</span>
        <span>{relativeTime(recap.ran_at)}</span>
      </div>
      <div className="font-mono text-xs text-muted flex flex-wrap gap-x-3 gap-y-1">
        {dislikes.length > 0 && (
          <span>
            <span className="text-error">+{dislikes.length}</span> avoid
            {dislikes.length === 1 ? "" : "s"}
          </span>
        )}
        {likes.length > 0 && (
          <span>
            <span className="text-success">+{likes.length}</span> like
            {likes.length === 1 ? "" : "s"}
          </span>
        )}
        {recap.retired.length > 0 && (
          <span>−{recap.retired.length} retired</span>
        )}
        <span>{recap.killed_count} kill(s) analyzed</span>
      </div>
      {recap.added.length > 0 && (
        <ul className="space-y-1.5 text-sm">
          {recap.added.map((p, i) => (
            <li key={p.id ?? i} className="flex items-baseline gap-2">
              <span
                className={`font-mono text-[0.6875rem] uppercase tracking-wider shrink-0 ${p.pattern_type === "like" ? "text-success" : "text-error"}`}
              >
                {p.pattern_type === "like" ? "like" : "avoid"}
              </span>
              <span className="text-text">{p.pattern}</span>
            </li>
          ))}
        </ul>
      )}
      {recap.retired.length > 0 && (
        <details className="text-sm">
          <summary className="font-mono text-xs text-muted cursor-pointer hover:text-text">
            Retired {recap.retired.length} stale pattern
            {recap.retired.length === 1 ? "" : "s"}
          </summary>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {recap.retired.map((p, i) => (
              <li key={i} className="line-through">
                {p.pattern}
              </li>
            ))}
          </ul>
        </details>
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
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

const STAT_TONE: Record<string, string> = {
  muted: "",
  accent: "text-accent",
  info: "text-info",
  success: "text-success",
};

function Stat({ label, value, tone = "muted" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="border border-border rounded-md p-3 sm:p-4 bg-surface">
      <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted mb-1.5">{label}</div>
      <div className={`font-display text-2xl sm:text-3xl ${value > 0 ? (STAT_TONE[tone] ?? "") : ""}`}>{value}</div>
    </div>
  );
}

function PatternColumn({
  title,
  count,
  tone,
  patterns,
  onRemove,
}: {
  title: string;
  count: number;
  tone: "like" | "dislike";
  patterns: FeedbackPattern[];
  onRemove: (id: number) => void;
}) {
  const accentText = tone === "like" ? "text-success" : "text-error";
  const headerColor = tone === "like" ? "text-success" : "text-error";
  const borderColor = tone === "like" ? "border-success/30" : "border-error/30";

  return (
    <div>
      <div className={`font-mono text-[0.6875rem] uppercase tracking-wider mb-3 pb-2 border-b ${borderColor} flex items-baseline justify-between`}>
        <span className={headerColor}>{title}</span>
        <span className="text-muted">{count}</span>
      </div>
      <div className="space-y-1">
        {patterns.length === 0 && (
          <div className="text-xs text-muted py-1">None yet.</div>
        )}
        {patterns.map((p) => (
          <div
            key={p.id}
            className="group flex items-center justify-between gap-2 py-1.5 text-sm"
          >
            <span className={`line-clamp-2 ${accentText}`}>{p.pattern}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => onRemove(p.id)}
                className="font-mono text-xs text-muted hover:text-text sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
              >
                remove
              </button>
              {p.confidence > 1 && (
                <span className="font-mono text-xs text-muted">×{p.confidence}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
