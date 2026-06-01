"use client";
import useSWR from "swr";
import { useEffect, useRef, useState } from "react";
import { fetcher, formatDate } from "@/lib/fetcher";
import type {
  ExternalSignal,
  FounderChannel,
  FounderProfile,
} from "@/lib/supabase";

type ProfileResp = {
  profile: {
    summary: string;
    founder_profile: FounderProfile | null;
    external_signal: ExternalSignal | null;
  };
};

const RISK_OPTIONS = ["", "low", "medium", "high"] as const;

function splitList(s: string): string[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function TabProfile() {
  const { data, mutate } = useSWR<ProfileResp>("/api/profile", fetcher, {
    refreshInterval: 60000,
  });

  const seeded = useRef(false);
  const [skills, setSkills] = useState("");
  const [credibility, setCredibility] = useState("");
  const [weeklyHours, setWeeklyHours] = useState("");
  const [capital, setCapital] = useState("");
  const [risk, setRisk] = useState<string>("");
  const [constraints, setConstraints] = useState("");
  const [channels, setChannels] = useState<FounderChannel[]>([]);

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [rescoreNote, setRescoreNote] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  // Seed the form once from the first load so background revalidation can't
  // clobber in-progress edits.
  useEffect(() => {
    if (seeded.current || !data) return;
    const fp = data.profile.founder_profile ?? {};
    setSkills((fp.skills ?? []).join(", "));
    setCredibility((fp.credibility ?? []).join(", "));
    setWeeklyHours(fp.weekly_hours != null ? String(fp.weekly_hours) : "");
    setCapital(fp.capital_usd != null ? String(fp.capital_usd) : "");
    setRisk(fp.risk_tolerance ?? "");
    setConstraints(fp.constraints ?? "");
    setChannels(fp.channels ?? []);
    seeded.current = true;
  }, [data]);

  function buildPayload(): FounderProfile {
    const hours = weeklyHours.trim() === "" ? null : Number(weeklyHours);
    const cap = capital.trim() === "" ? null : Number(capital);
    return {
      skills: splitList(skills),
      credibility: splitList(credibility),
      weekly_hours: Number.isFinite(hours as number) ? (hours as number) : null,
      capital_usd: Number.isFinite(cap as number) ? (cap as number) : null,
      risk_tolerance: (risk || null) as FounderProfile["risk_tolerance"],
      constraints: constraints.trim(),
      channels: channels
        .map((c) => ({ name: c.name.trim(), reach: c.reach.trim() }))
        .filter((c) => c.name.length > 0),
    };
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const r = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ founder_profile: buildPayload() }),
      });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        setError(body.error || `HTTP ${r.status}`);
        return;
      }
      setSavedAt(Date.now());
      mutate();
    } finally {
      setSaving(false);
    }
  }

  async function rescore() {
    setRescoring(true);
    setRescoreNote(null);
    try {
      const r = await fetch("/api/trigger-rescore", { method: "POST" });
      if (r.status === 409) {
        setRescoreNote("A re-score is already running.");
        return;
      }
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        setRescoreNote(body.error || `HTTP ${r.status}`);
        return;
      }
      setRescoreNote("Re-scoring queued — scores refresh within ~30s of completion.");
    } finally {
      setRescoring(false);
    }
  }

  async function scanTrends() {
    setScanning(true);
    setScanNote(null);
    try {
      const r = await fetch("/api/trigger-trendscan", { method: "POST" });
      if (r.status === 409) {
        setScanNote("A trend scan is already running.");
        return;
      }
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        setScanNote(body.error || `HTTP ${r.status}`);
        return;
      }
      setScanNote("Trend scan queued — fresh signal appears in a few minutes.");
    } finally {
      setScanning(false);
    }
  }

  if (!data) return <div className="text-sm text-muted">Loading…</div>;

  return (
    <div className="max-w-[720px] space-y-8">
      <p className="text-sm text-muted leading-relaxed max-w-[60ch]">
        Your unfair advantages. The generator biases ideas toward what you can
        uniquely build and distribute, and scoring uses this for{" "}
        <span className="text-text">distribution fit</span> and{" "}
        <span className="text-text">founder fit</span>. The more honest this is, the
        better your shortlist.
      </p>

      <Field label="Skills" hint="Comma-separated. What you can build or do well.">
        <input
          value={skills}
          onChange={(e) => setSkills(e.target.value)}
          placeholder="e.g. full-stack dev, copywriting, paid ads, SQL"
          className={inputClass}
        />
      </Field>

      <Field
        label="Channels you already have"
        hint="Where you can reach the first ~10 customers with no paid ads."
      >
        <div className="space-y-2">
          {channels.map((c, i) => (
            <div key={i} className="flex flex-col sm:flex-row gap-2">
              <input
                value={c.name}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                  )
                }
                placeholder="Channel (e.g. my newsletter, r/SaaS)"
                className={`${inputClass} sm:flex-1`}
              />
              <input
                value={c.reach}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((x, j) => (j === i ? { ...x, reach: e.target.value } : x)),
                  )
                }
                placeholder="Reach (e.g. 1,200 subs)"
                className={`${inputClass} sm:w-48`}
              />
              <button
                onClick={() => setChannels((prev) => prev.filter((_, j) => j !== i))}
                className="font-mono text-xs text-muted hover:text-error px-2 self-center"
                aria-label="Remove channel"
              >
                remove
              </button>
            </div>
          ))}
          <button
            onClick={() => setChannels((prev) => [...prev, { name: "", reach: "" }])}
            className="text-sm text-muted hover:text-text transition-colors"
          >
            + Add channel
          </button>
        </div>
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <Field label="Weekly hours" hint="Realistic, sustained.">
          <input
            value={weeklyHours}
            onChange={(e) => setWeeklyHours(e.target.value)}
            inputMode="numeric"
            placeholder="e.g. 12"
            className={inputClass}
          />
        </Field>
        <Field label="Capital ($)" hint="Willing to invest.">
          <input
            value={capital}
            onChange={(e) => setCapital(e.target.value)}
            inputMode="numeric"
            placeholder="e.g. 2000"
            className={inputClass}
          />
        </Field>
        <Field label="Risk tolerance">
          <select
            value={risk}
            onChange={(e) => setRisk(e.target.value)}
            className={inputClass}
          >
            {RISK_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o === "" ? "—" : o}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="Credibility / authority in"
        hint="Comma-separated. Domains where you've earned trust."
      >
        <input
          value={credibility}
          onChange={(e) => setCredibility(e.target.value)}
          placeholder="e.g. devtools, indie SEO, restaurant ops"
          className={inputClass}
        />
      </Field>

      <Field label="Hard constraints" hint="Non-negotiables the pipeline should respect.">
        <textarea
          value={constraints}
          onChange={(e) => setConstraints(e.target.value)}
          rows={3}
          placeholder="e.g. no inventory; nights/weekends only; no clients in my current industry"
          className={`${inputClass} resize-y`}
        />
      </Field>

      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border">
        <button
          onClick={save}
          disabled={saving}
          className="px-5 py-2.5 sm:py-2 text-sm rounded-md bg-accent text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {saving ? "Saving…" : "Save profile"}
        </button>
        <button
          onClick={rescore}
          disabled={rescoring}
          title="Re-score every active idea against this profile"
          className="px-4 py-2.5 sm:py-2 text-sm rounded-md border border-border text-muted hover:text-text hover:bg-border/60 disabled:opacity-50 transition-colors"
        >
          {rescoring ? "Queuing…" : "Re-score all ideas"}
        </button>
        <button
          onClick={scanTrends}
          disabled={scanning}
          title="Web-search for fresh problems and trends to feed the generator"
          className="px-4 py-2.5 sm:py-2 text-sm rounded-md border border-border text-muted hover:text-text hover:bg-border/60 disabled:opacity-50 transition-colors"
        >
          {scanning ? "Queuing…" : "Scan trends"}
        </button>
        {savedAt && !error && (
          <span className="font-mono text-xs text-success">Saved ✓</span>
        )}
        {error && <span className="font-mono text-xs text-error">{error}</span>}
        {rescoreNote && (
          <span className="font-mono text-xs text-muted">{rescoreNote}</span>
        )}
        {scanNote && (
          <span className="font-mono text-xs text-muted">{scanNote}</span>
        )}
      </div>

      {data.profile.external_signal?.signals?.length ? (
        <div className="space-y-2 pt-2">
          <div className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted flex items-baseline justify-between">
            <span>Fresh external signal</span>
            <span>{formatDate(data.profile.external_signal.scanned_at)}</span>
          </div>
          <ul className="space-y-2">
            {data.profile.external_signal.signals.map((s, i) => (
              <li key={i} className="text-sm leading-relaxed">
                <span className="text-text">{s.trend}</span>
                <span className="text-muted"> — {s.why_now}</span>
                {s.source_url && (
                  <a
                    href={s.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 font-mono text-xs text-accent/80 hover:text-accent"
                  >
                    source ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const inputClass =
  "w-full text-sm px-3 py-2 rounded-md border border-border bg-surface focus:outline-none focus:border-accent";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted block">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
