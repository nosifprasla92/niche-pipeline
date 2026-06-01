"use client";
import { Fragment, useRef, useState } from "react";
import useSWR from "swr";
import { fetcher, formatDate } from "@/lib/fetcher";
import { RoutineRun } from "@/lib/supabase";
import { TabInbox } from "./components/tab-inbox";
import { TabResearching } from "./components/tab-researching";
import { TabValidating } from "./components/tab-validating";
import { TabPlans } from "./components/tab-plans";
import { TabInProgress } from "./components/tab-in-progress";
import { TabArchive } from "./components/tab-archive";
import { TabInsights } from "./components/tab-insights";
import { TabProfile } from "./components/tab-profile";
import { TabShortlist } from "./components/tab-shortlist";
import {
  RunsPanel,
  IN_FLIGHT_STATUSES,
  FAILED_STATUSES,
} from "./components/runs-panel";
import { ConflictToast, type Conflict } from "./components/conflict-toast";
import { SpendToggle } from "./components/spend-toggle";
import { CostCard } from "./components/cost-card";
import { FINALIST_PAUSE_THRESHOLD } from "@/lib/ranking";

type FailingRoutine = { routine: string; count: number };

const COMPLETION_WINDOW_DAYS = 14;

function completionStats(runs: RoutineRun[]): {
  completed: number;
  finished: number;
} {
  const cutoff = Date.now() - COMPLETION_WINDOW_DAYS * 86400000;
  let completed = 0;
  let finished = 0;
  for (const r of runs) {
    if (Date.parse(r.started_at) <= cutoff) continue;
    if (IN_FLIGHT_STATUSES.includes(r.status)) continue;
    if (r.status === "cancelled") continue;
    finished++;
    if (r.status === "completed") completed++;
  }
  return { completed, finished };
}

function failingRoutines(runs: RoutineRun[], min = 2): FailingRoutine[] {
  const byRoutine = new Map<string, RoutineRun[]>();
  for (const r of runs) {
    const list = byRoutine.get(r.routine_name) ?? [];
    list.push(r);
    byRoutine.set(r.routine_name, list);
  }
  const out: FailingRoutine[] = [];
  for (const [routine, list] of byRoutine) {
    const finished = list.filter((r) => !IN_FLIGHT_STATUSES.includes(r.status));
    let consecutive = 0;
    for (const r of finished) {
      if (FAILED_STATUSES.includes(r.status)) consecutive++;
      else break;
    }
    if (consecutive >= min) out.push({ routine, count: consecutive });
  }
  return out;
}

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

const TABS = [
  { id: "inbox", label: "Inbox" },
  { id: "researching", label: "Researching" },
  { id: "validating", label: "Validating" },
  { id: "plans", label: "Plans" },
  { id: "in_progress", label: "In progress" },
  { id: "shortlist", label: "Shortlist" },
  { id: "archive", label: "Archive" },
  { id: "insights", label: "Insights" },
  { id: "profile", label: "Profile" },
] as const;

// First META_TAB marks where the pipeline ends and meta tabs begin — used to
// drop a divider into the nav strip so Archive/Insights read as separate from
// the 5-step funnel.
const META_TAB_START: TabId = "shortlist";

type TabId = typeof TABS[number]["id"];

type Counts = {
  total: number;
  this_month: number;
  last_new_at: string | null;
  by_status: {
    new: number;
    researched: number;
    validated: number;
    plan_ready: number;
    in_progress: number;
  };
  has_scored_or_pinned: boolean;
  pinned_finalists: number;
};

function headerSubtitle({
  lastNewAt,
  totalIdeas,
  ideasThisMonth,
}: {
  lastNewAt: string | null;
  totalIdeas: number;
  ideasThisMonth: number;
}): string {
  const schedule = "daily at 8:00 AM";
  if (lastNewAt) return `Last idea ${formatDate(lastNewAt)} · ${schedule}`;
  if (totalIdeas > 0) return `Inbox empty · ${ideasThisMonth} ideas this month · next run 8:00 AM`;
  return `Waiting for first run · ${schedule}`;
}

export default function Home() {
  const [tab, setTab] = useState<TabId>("inbox");
  // Once the user clicks a tab, stop auto-steering to Shortlist on data load.
  const userPickedTab = useRef(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [runningPm, setRunningPm] = useState(false);
  const [pmError, setPmError] = useState<string | null>(null);
  const [pmConflict, setPmConflict] = useState<Conflict | null>(null);
  const [pmCancelling, setPmCancelling] = useState(false);
  const { data: countsData } = useSWR<{ counts: Counts }>("/api/ideas/counts", fetcher, {
    refreshInterval: 30000,
    // Aggressive convergence: the first time data loads with any scored/pinned
    // idea, land on the Shortlist so the daily ritual is "decide", not "browse".
    // Done in onSuccess (an event, not an effect) and gated by the user's choice.
    onSuccess: (d) => {
      if (userPickedTab.current) return;
      if (d.counts?.has_scored_or_pinned) {
        setTab("shortlist");
      }
    },
  });
  const { data: runsData } = useSWR<{ runs: RoutineRun[] }>(
    "/api/routine-runs?limit=20",
    fetcher,
    { refreshInterval: 30000 },
  );
  const inFlight = runsData?.runs?.find((r) =>
    IN_FLIGHT_STATUSES.includes(r.status),
  );
  const failing = failingRoutines(runsData?.runs ?? []);
  const completion = completionStats(runsData?.runs ?? []);
  const [runsOpen, setRunsOpen] = useState(false);

  const counts = countsData?.counts;
  const subtitle = headerSubtitle({
    lastNewAt: counts?.last_new_at ?? null,
    totalIdeas: counts?.total ?? 0,
    ideasThisMonth: counts?.this_month ?? 0,
  });
  const pendingCounts: Partial<Record<TabId, number>> = {
    inbox: counts?.by_status.new ?? 0,
    researching: counts?.by_status.researched ?? 0,
    validating: counts?.by_status.validated ?? 0,
    plans: counts?.by_status.plan_ready ?? 0,
    in_progress: counts?.by_status.in_progress ?? 0,
  };

  const pinnedFinalists = counts?.pinned_finalists ?? 0;
  const generationPaused = pinnedFinalists >= FINALIST_PAUSE_THRESHOLD;

  async function runNow() {
    if (
      generationPaused &&
      !window.confirm(
        `Generation is paused — you have ${pinnedFinalists} finalists pinned. The point is to commit to one, not keep collecting. Run another batch anyway?`,
      )
    ) {
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const r = await fetch("/api/run-generator", { method: "POST" });
      if (r.status === 409) {
        const body = await r.json();
        setConflict(body.conflict);
        return;
      }
      if (!r.ok) {
        const t = await r.json();
        setError(t.error || "Failed");
      }
    } finally {
      setRunning(false);
    }
  }

  async function cancelAndRetry() {
    if (!conflict?.run_id) return;
    setCancelling(true);
    try {
      await fetch("/api/cancel-run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ run_id: conflict.run_id }),
      });
      setConflict(null);
      await runNow();
    } finally {
      setCancelling(false);
    }
  }

  async function runPostmortem() {
    setRunningPm(true);
    setPmError(null);
    try {
      const r = await fetch("/api/run-postmortem", { method: "POST" });
      if (r.status === 409) {
        const body = await r.json();
        setPmConflict(body.conflict);
        return;
      }
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        setPmError(body.error || `HTTP ${r.status}`);
      }
    } finally {
      setRunningPm(false);
    }
  }

  async function cancelAndRerunPm() {
    if (!pmConflict?.run_id) return;
    setPmCancelling(true);
    try {
      await fetch("/api/cancel-run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ run_id: pmConflict.run_id }),
      });
      setPmConflict(null);
      await runPostmortem();
    } finally {
      setPmCancelling(false);
    }
  }

  return (
    <div className="min-h-screen w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <header className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-y-3 sm:gap-y-4 mb-5 sm:mb-10">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl tracking-tight">Niche pipeline</h1>
          {inFlight ? (
            <p className="font-mono text-xs mt-1.5 sm:mt-2 uppercase tracking-wider flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-warning animate-pulse" />
              <span className="text-warning">
                {inFlight.routine_name} running · started {timeAgo(inFlight.started_at)}
              </span>
            </p>
          ) : (
            <p className="font-mono text-xs text-muted mt-1.5 sm:mt-2 uppercase tracking-wider">
              {subtitle}
            </p>
          )}
          {completion.finished > 0 && (
            <p
              className={`font-mono text-xs mt-0.5 sm:mt-1 uppercase tracking-wider ${
                completion.completed / completion.finished < 0.5
                  ? "text-error"
                  : "text-muted"
              }`}
            >
              {completion.completed}/{completion.finished} completed · last{" "}
              {COMPLETION_WINDOW_DAYS}d
            </p>
          )}
          <div className="mt-2 sm:mt-3">
            <CostCard />
          </div>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-1">
          <div className="flex items-center gap-1.5 sm:gap-3 flex-wrap">
            <SpendToggle />
            <RunsPanel open={runsOpen} onOpenChange={setRunsOpen} />
            <button
              onClick={runPostmortem}
              disabled={runningPm}
              title="Cluster killed-idea reasons from the last 14 days into new dislike patterns"
              className="px-3 py-2.5 sm:py-2 text-sm rounded-md border border-border text-muted hover:text-text hover:bg-border/60 disabled:opacity-50"
            >
              {runningPm ? "Running…" : "Run post-mortem"}
            </button>
            <button
              onClick={runNow}
              disabled={running}
              className="px-3 py-2.5 sm:py-2 text-sm rounded-md border border-border text-text hover:bg-border/60 disabled:opacity-50"
            >
              {running ? "Running…" : "Run now"}
            </button>
          </div>
          {error && <span className="text-xs text-error">{error}</span>}
          {pmError && <span className="text-xs text-error">{pmError}</span>}
        </div>
      </header>

      {failing.length > 0 && (
        <div className="mb-6 space-y-1.5">
          {failing.map((f) => (
            <button
              key={f.routine}
              onClick={() => setRunsOpen(true)}
              className="w-full flex items-center justify-between gap-3 text-left px-4 py-2.5 rounded-md border border-error/40 bg-error/5 hover:bg-error/10 transition-colors"
            >
              <span className="text-sm text-error">
                <span className="font-mono uppercase tracking-wider text-xs">
                  {f.routine}
                </span>{" "}
                failing — {f.count} errored runs
              </span>
              <span className="font-mono text-xs text-error/80">
                View details →
              </span>
            </button>
          ))}
        </div>
      )}

      {generationPaused && (
        <button
          onClick={() => {
            userPickedTab.current = true;
            setTab("shortlist");
          }}
          className="w-full mb-6 flex items-center justify-between gap-3 text-left px-4 py-2.5 rounded-md border border-warning/40 bg-warning/5 hover:bg-warning/10 transition-colors"
        >
          <span className="text-sm text-warning">
            <span className="font-mono uppercase tracking-wider text-xs">
              Generation paused
            </span>{" "}
            — {pinnedFinalists} finalists pinned. Commit to one, or unpin to resume the
            daily drop.
          </span>
          <span className="font-mono text-xs text-warning/80 shrink-0">
            Shortlist →
          </span>
        </button>
      )}

      <div className="relative mb-6 sm:mb-8 -mx-4 sm:mx-0">
        <nav
          className="flex gap-0.5 sm:gap-1 border-b border-border overflow-x-auto min-w-0 px-4 sm:px-0"
          style={{ scrollbarWidth: "none" }}
        >
          {TABS.map((t) => {
            const count = pendingCounts[t.id] ?? 0;
            const showDivider = t.id === META_TAB_START;
            return (
              <Fragment key={t.id}>
                {showDivider && (
                  <span
                    aria-hidden
                    className="shrink-0 self-center mx-1 sm:mx-2 h-4 w-px bg-border"
                  />
                )}
                <button
                  onClick={() => {
                    userPickedTab.current = true;
                    setTab(t.id);
                  }}
                  className={`shrink-0 whitespace-nowrap px-3 sm:px-4 py-3.5 sm:py-3 text-xs sm:text-sm font-medium border-b-2 -mb-px transition-colors ${
                    tab === t.id
                      ? "border-text text-text"
                      : "border-transparent text-muted hover:text-text"
                  }`}
                >
                  {t.label}
                  {count > 0 && (
                    <span
                      className="ml-1.5 font-mono text-[0.6875rem] px-1.5 py-0.5 rounded-sm bg-border text-text"
                      aria-label={`${count} pending`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              </Fragment>
            );
          })}
        </nav>
        <div className="absolute right-0 top-0 bottom-px w-8 bg-gradient-to-l from-bg to-transparent pointer-events-none sm:hidden" />
      </div>

      <main>
        {tab === "inbox" && <TabInbox />}
        {tab === "researching" && <TabResearching />}
        {tab === "validating" && <TabValidating />}
        {tab === "plans" && <TabPlans />}
        {tab === "in_progress" && <TabInProgress />}
        {tab === "shortlist" && <TabShortlist />}
        {tab === "archive" && <TabArchive />}
        {tab === "insights" && <TabInsights />}
        {tab === "profile" && <TabProfile />}
      </main>

      {conflict && (
        <ConflictToast
          message="The generator is already running. Cancel that run to start a new one?"
          cancelLabel="Cancel running and re-fire"
          canCancel={conflict.run_id != null}
          cancelling={cancelling}
          onCancel={cancelAndRetry}
          onDismiss={() => setConflict(null)}
        />
      )}
      {pmConflict && (
        <ConflictToast
          message="The post-mortem routine is already running. Cancel that run and start a new one?"
          cancelLabel="Cancel running and re-fire"
          canCancel={pmConflict.run_id != null}
          cancelling={pmCancelling}
          onCancel={cancelAndRerunPm}
          onDismiss={() => setPmConflict(null)}
        />
      )}
    </div>
  );
}
