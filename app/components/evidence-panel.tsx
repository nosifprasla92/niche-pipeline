"use client";
import useSWR from "swr";
import { useState } from "react";
import { fetcher } from "@/lib/fetcher";
import type {
  EvidenceKind,
  EvidenceSignal,
  IdeaEvidence,
  ValidationDecision,
} from "@/lib/supabase";

const KINDS: EvidenceKind[] = [
  "interview",
  "landing",
  "ad",
  "waitlist",
  "outreach",
  "other",
];
const SIGNAL_COLOR: Record<EvidenceSignal, string> = {
  positive: "text-success",
  neutral: "text-muted",
  negative: "text-error",
};
const SIGNAL_CYCLE: Record<EvidenceSignal, EvidenceSignal> = {
  neutral: "positive",
  positive: "negative",
  negative: "neutral",
};

// Evidence log + go/no-go for a validated idea. Turns "validated" from an AI
// artifact into an evidence-backed decision. Reads /api/evidence; writes the
// decision via /api/update-idea (validation_decision + decided_at).
export function EvidencePanel({
  ideaId,
  decision,
  onDecision,
}: {
  ideaId: number;
  decision: ValidationDecision;
  onDecision: () => void;
}) {
  const { data, mutate } = useSWR<{ evidence: IdeaEvidence[] }>(
    `/api/evidence?idea_id=${ideaId}`,
    fetcher,
  );
  const evidence = data?.evidence ?? [];

  const [kind, setKind] = useState<EvidenceKind>("interview");
  const [label, setLabel] = useState("");
  const [metric, setMetric] = useState("");
  const [value, setValue] = useState("");
  const [signal, setSignal] = useState<EvidenceSignal>("neutral");
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!label.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/evidence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idea_id: ideaId,
          kind,
          label: label.trim(),
          metric: metric.trim() || null,
          value: value.trim() || null,
          signal,
        }),
      });
      setLabel("");
      setMetric("");
      setValue("");
      setSignal("neutral");
      mutate();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    await fetch(`/api/evidence?id=${id}`, { method: "DELETE" });
    mutate();
  }

  async function setDecision(d: ValidationDecision) {
    const next = decision === d ? "pending" : d;
    await fetch("/api/update-idea", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: ideaId,
        patch: {
          validation_decision: next,
          decided_at: next === "pending" ? null : new Date().toISOString(),
        },
      }),
    });
    onDecision();
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted leading-relaxed max-w-[60ch]">
        Run the test from the kit, then log what actually happened. Score it against
        the day-7 rubric above and make the call.
      </p>

      {evidence.length > 0 && (
        <ul className="space-y-2">
          {evidence.map((e) => (
            <li
              key={e.id}
              className="group flex items-start justify-between gap-3 text-sm border-b border-border/60 pb-2"
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[0.625rem] uppercase tracking-wider text-muted shrink-0">
                    {e.kind}
                  </span>
                  <span className="text-text">{e.label}</span>
                </div>
                {(e.metric || e.value) && (
                  <div className="font-mono text-xs text-muted mt-0.5">
                    {e.metric}
                    {e.metric && e.value ? ": " : ""}
                    <span className="text-text">{e.value}</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`font-mono text-[0.625rem] uppercase tracking-wider ${SIGNAL_COLOR[e.signal]}`}
                >
                  {e.signal}
                </span>
                <button
                  onClick={() => remove(e.id)}
                  className="font-mono text-xs text-muted hover:text-error sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                >
                  remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as EvidenceKind)}
          className={selectClass}
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="What happened (e.g. 5 interviews, 2 said yes)"
          className={`${inputClass} flex-1 min-w-[12rem]`}
        />
        <input
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
          placeholder="metric"
          className={`${inputClass} w-24`}
        />
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="value"
          className={`${inputClass} w-24`}
        />
        <button
          onClick={() => setSignal((s) => SIGNAL_CYCLE[s])}
          title="Click to cycle signal"
          className={`px-2.5 py-2 text-xs rounded-md border border-border font-mono uppercase tracking-wider ${SIGNAL_COLOR[signal]}`}
        >
          {signal}
        </button>
        <button
          onClick={add}
          disabled={busy || !label.trim()}
          className="px-3 py-2 text-sm rounded-md border border-border text-text hover:bg-border/60 disabled:opacity-50 transition-colors"
        >
          Log
        </button>
      </div>

      <div className="flex items-center gap-3 pt-3 border-t border-border">
        <span className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted">
          Decision
        </span>
        <button
          onClick={() => setDecision("go")}
          className={`px-3 py-1.5 text-sm rounded-md border transition-colors ${
            decision === "go"
              ? "border-success/50 text-success bg-success/10"
              : "border-border text-muted hover:text-text hover:bg-border/50"
          }`}
        >
          Go
        </button>
        <button
          onClick={() => setDecision("no_go")}
          className={`px-3 py-1.5 text-sm rounded-md border transition-colors ${
            decision === "no_go"
              ? "border-error/50 text-error bg-error/10"
              : "border-border text-muted hover:text-text hover:bg-border/50"
          }`}
        >
          No-go
        </button>
        {decision === "pending" && (
          <span className="text-xs text-muted">No call yet.</span>
        )}
      </div>
    </div>
  );
}

const inputClass =
  "text-sm px-3 py-2 rounded-md border border-border bg-surface focus:outline-none focus:border-accent";
const selectClass =
  "text-sm px-2.5 py-2 rounded-md border border-border bg-surface focus:outline-none focus:border-accent";
