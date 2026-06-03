// Single source of truth for an idea's "shape" — the axes the pipeline clusters
// on to detect monoculture. Pure string ops, no DB/AI, so it's shared by the
// worker (postmortem saturation, generator) and the API (Shortlist crowding).
//
// WHY THIS EXISTS: the generator is *required* to vary (domain × gtm × positioning)
// — the "surface" tuple — so every idea looks unique on those axes. The June 2026
// pool collapsed anyway: 15 ideas that were all `solo-operator × outbound-sms` with
// a different vertical noun. The surface tuple is blind to that. The SHAPE tuple
// (buyer × mechanism) is the coarse archetype where real sameness hides, so that is
// what saturation and crowding key on. Keep this list short on purpose — coarse is
// the point; adding axes re-introduces the over-splitting bug.

export type Taggable = { tags?: string[] | null } | string[] | null | undefined;

function toTags(input: Taggable): string[] | null {
  if (input == null) return null;
  if (Array.isArray(input)) return input;
  return input.tags ?? null;
}

/** First tag value for `prefix:` (lowercased), or "?" when the axis is untagged. */
export function tagAxis(input: Taggable, prefix: string): string {
  const tags = toTags(input);
  if (!tags) return "?";
  const hit = tags.find((t) => t.toLowerCase().startsWith(`${prefix}:`));
  return hit ? hit.slice(prefix.length + 1).toLowerCase() : "?";
}

/** Surface tuple — what the generator already varies. Over-splits, so it rarely
 *  flags real monoculture. Kept as a secondary signal only. */
export function surfaceTupleKey(input: Taggable): string {
  return `${tagAxis(input, "domain")} × ${tagAxis(input, "gtm")} × ${tagAxis(input, "positioning")}`;
}

/** SHAPE tuple — the coarse (buyer × mechanism) archetype. This is the pair the
 *  monoculture collapsed onto while every surface tuple stayed unique. Saturation
 *  detection and Shortlist crowding both key on this. */
export function shapeKey(input: Taggable): string {
  return `${tagAxis(input, "buyer")} × ${tagAxis(input, "mechanism")}`;
}

/** True only when BOTH shape axes are tagged — so a pile of untagged ideas doesn't
 *  cluster into a bogus "? × ?" archetype. Ideas predating the shape taxonomy are
 *  simply excluded from shape counts until (re)tagged. */
export function hasShape(input: Taggable): boolean {
  return tagAxis(input, "buyer") !== "?" && tagAxis(input, "mechanism") !== "?";
}

/** Count shape occurrences across a set of taggables (untagged ideas excluded).
 *  Shared by the Shortlist route and the post-mortem decision digest so both apply
 *  the identical crowding signal. */
export function shapeCounts(items: Taggable[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const it of items) {
    if (!hasShape(it)) continue;
    const k = shapeKey(it);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}
