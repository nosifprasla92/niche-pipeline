import type { CostPayload } from "../lib/supabase";

const EMPTY: CostPayload = {
  input_tokens: null,
  output_tokens: null,
  cost_usd: null,
};

/**
 * Sum two SDK cost payloads. null is treated as 0 when the other side has a
 * value, but stays null when BOTH are null so "no cost data reported" remains
 * distinguishable from a real $0. Used by handlers that make more than one model
 * call (e.g. their main generation + a scoreIdeas pass) before reporting one cost.
 */
export function addCost(
  a: CostPayload | null,
  b: CostPayload | null,
): CostPayload {
  if (!a && !b) return EMPTY;
  if (!a) return b!;
  if (!b) return a;
  const add = (x: number | null, y: number | null) =>
    x == null && y == null ? null : (x ?? 0) + (y ?? 0);
  return {
    input_tokens: add(a.input_tokens, b.input_tokens),
    output_tokens: add(a.output_tokens, b.output_tokens),
    cost_usd: add(a.cost_usd, b.cost_usd),
  };
}
