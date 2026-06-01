import type { ScoreComponents } from "@/lib/supabase";

// Composite score (0-100) rendered as mono per DESIGN.md (numeric = mono).
// Tier-colored text, no saturated fill — color rarity stays a feature.
function tierColor(score: number): string {
  if (score >= 70) return "text-success";
  if (score >= 45) return "text-text";
  return "text-error";
}

export function ScoreBadge({
  score,
  size = "md",
}: {
  score: number | null;
  size?: "sm" | "md";
}) {
  const sz = size === "sm" ? "text-sm" : "text-2xl";
  if (score == null) {
    return (
      <span
        className={`font-mono ${sz} tabular-nums text-muted/60`}
        title="Not scored yet"
      >
        —
      </span>
    );
  }
  return (
    <span
      className={`font-mono ${sz} tabular-nums leading-none ${tierColor(score)}`}
      title="Composite score (0–100)"
    >
      {score}
    </span>
  );
}

const COMPONENT_LABELS: Array<[keyof ScoreComponents, string]> = [
  ["market_pull", "market"],
  ["effort", "speed"],
  ["distribution_fit", "dist"],
  ["founder_fit", "fit"],
  ["conviction", "conv"],
];

/** Compact 5-component breakdown + rationale for the Shortlist. */
export function ScoreBreakdown({ scores }: { scores: ScoreComponents | null }) {
  if (!scores) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[0.6875rem] tabular-nums text-muted">
        {COMPONENT_LABELS.map(([key, label]) => (
          <span key={key}>
            {label}{" "}
            <span className="text-text">{scores[key] as number}</span>
            <span className="text-muted/50">/10</span>
          </span>
        ))}
      </div>
      {scores.rationale && (
        <p className="text-sm text-muted leading-relaxed">{scores.rationale}</p>
      )}
    </div>
  );
}
