import { query } from "@anthropic-ai/claude-agent-sdk";
import type { z, ZodType } from "zod";
import type { CostPayload } from "../lib/supabase";

// Thin wrapper around the Claude Agent SDK that turns a prompt + Zod schema
// into a validated object. Authenticates via the user's Max OAuth session
// stored in macOS Keychain (same auth the `claude` CLI uses). NO API key.
//
// Why not the Vercel AI SDK's generateObject? Because that hits the AI Gateway
// (or a direct provider), which bills credits. The whole point of this worker
// is to stop billing credits. The SDK below talks to the same session your
// terminal does and charges the Max plan instead.

export type GenerateOptions<S extends ZodType> = {
  prompt: string;
  schema: S;
  /** "sonnet" | "opus" | "haiku" or a full model ID. Defaults to DEFAULT_MODEL. */
  model?: string;
  systemPrompt?: string;
  /** Extended-thinking config. Defaults to MAX_EFFORT_THINKING when omitted —
   *  every structured call thinks at max effort unless a caller opts out. */
  thinking?: ThinkingConfig;
  /** How many parse retries on top of the first attempt. Default 1 (2 total). */
  maxRetries?: number;
  /** Tools the SDK may call before producing the final JSON. Default `[]` (pure
   *  text). Pass e.g. `["WebSearch"]` to let the model research first (trendscan).
   *  When set, also raise `maxTurns` so the SDK can round-trip tool calls. */
  allowedTools?: string[];
  /** Max conversation turns. Default 1 (no tools). Raise to ~6 when allowedTools
   *  is non-empty so tool_use/tool_result can resolve before the final answer. */
  maxTurns?: number;
  /**
   * Hard ceiling per SDK call, milliseconds. Triggers AbortController.abort()
   * if the model hasn't returned a `result` message within the window.
   *
   * Default 15 minutes. Rationale: tools are disabled, so the SDK can only
   * "think and respond" — no agent loop. A legitimate slow Opus run on the
   * planner/generator schemas peaks around 8-10 min. 15 min is generous
   * headroom; anything past that is almost certainly hung, not thinking.
   *
   * TUNE: if you start seeing "claude.timeout" warnings on real (not hung)
   * runs, bump this. If runs routinely finish in <2 min, you could drop it.
   * Adjust based on duration column in routine_runs over a week of data.
   */
  timeoutMs?: number;
};

export type GenerateTextOptions = {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  timeoutMs?: number;
  /** Pass-through to the SDK's thinking config. Use to enable extended
   *  thinking on Sonnet/Opus, e.g. `{ type: "enabled", budgetTokens: 4000 }`. */
  thinking?: ThinkingConfig;
  /** Tools the SDK is allowed to call. Default is `[]` (pure text, no agent
   *  loop) to match the routine handlers. Pass e.g. `["WebSearch"]` for the
   *  Q&A path so Claude can cite live sources. When tools are enabled, bump
   *  maxTurns above 1 — the SDK needs to round-trip tool_use/tool_result
   *  before producing a final answer. */
  allowedTools?: string[];
  /** Max conversation turns the SDK is allowed. Default 1 (no tools).
   *  Bump to ~5 when `allowedTools` is non-empty. */
  maxTurns?: number;
};

type ThinkingConfig =
  | { type: "adaptive" }
  | { type: "enabled"; budgetTokens: number }
  | { type: "disabled" };

/** Project-wide default model. Every pipeline process (generator, researcher,
 *  validator, planner, postmortem, trendscan, scoring, Q&A) runs on this unless
 *  a caller overrides. Explicit full ID so it pins to Opus 4.8, not whatever
 *  the "opus" alias resolves to later. */
export const DEFAULT_MODEL = "claude-opus-4-8";

/** "Max effort" extended-thinking budget applied by default to every call.
 *  Large reasoning budget for the highest-quality output; tune here to dial the
 *  whole pipeline's effort up or down in one place. */
export const MAX_EFFORT_THINKING: ThinkingConfig = {
  type: "enabled",
  budgetTokens: 32_000,
};

// 15 min — headroom for Opus 4.8 running max-effort thinking on the heavy
// planner/generator schemas. Bump if real (non-hung) runs trip claude.timeout.
export const DEFAULT_TIMEOUT_MS = 15 * 60_000;

/**
 * Result returned by `generateStructured`. `value` is the Zod-parsed object
 * the caller asked for. `cost` is the SDK's reported token + cost data,
 * coalesced to NULLs when the SDK didn't include `usage`. Cost is decorative —
 * never let it block run completion, never throw from the cost path.
 */
export type GenerateResult<T> = {
  value: T;
  cost: CostPayload;
};

const EMPTY_COST: CostPayload = {
  input_tokens: null,
  output_tokens: null,
  cost_usd: null,
};

function safeNumber(v: unknown): number | null {
  if (typeof v !== "number") return null;
  if (!Number.isFinite(v)) return null;
  return v;
}

export async function generateStructured<S extends ZodType>(
  opts: GenerateOptions<S>,
): Promise<GenerateResult<z.infer<S>>> {
  const jsonInstruction =
    "\n\nRespond with ONLY a valid JSON object matching the structure the prompt describes. " +
    "No prose before or after. No markdown code fences. No commentary. " +
    "Just the raw JSON.";
  const fullPrompt = opts.prompt + jsonInstruction;

  const tries = (opts.maxRetries ?? 1) + 1;
  let lastErr: unknown = null;
  let lastCost: CostPayload = EMPTY_COST;

  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const { text, cost } = await runQuery(fullPrompt, opts);
      lastCost = cost;
      const json = extractJson(text);
      const value = opts.schema.parse(json);
      return { value, cost };
    } catch (err) {
      lastErr = err;
      if (attempt < tries) {
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }

  // We attribute the last attempt's cost to the failed run — the model still
  // consumed tokens on the (parse-rejected) generation, so writing 0 would
  // under-report. lastCost is EMPTY_COST if the very first runQuery threw
  // before completing, which is correct.
  void lastCost;
  throw lastErr instanceof Error
    ? lastErr
    : new Error("generateStructured: unknown failure");
}

type RunQueryResult = { text: string; cost: CostPayload };

/**
 * Free-text version of generateStructured: same Max-OAuth path, no schema /
 * no parse retries. Used by the in-app reasoning Q&A surface
 * (app/api/idea-ask) so interactive calls bill the Max plan rather than the
 * paid AI Gateway.
 */
export async function generateText(
  opts: GenerateTextOptions,
): Promise<GenerateResult<string>> {
  const { text, cost } = await runQuery(opts.prompt, {
    model: opts.model,
    systemPrompt: opts.systemPrompt,
    timeoutMs: opts.timeoutMs,
    thinking: opts.thinking,
    allowedTools: opts.allowedTools,
    maxTurns: opts.maxTurns,
  });
  return { value: text, cost };
}

type RunQueryOptions = {
  model?: string;
  systemPrompt?: string;
  timeoutMs?: number;
  thinking?: ThinkingConfig;
  allowedTools?: string[];
  maxTurns?: number;
};

async function runQuery(
  prompt: string,
  opts: RunQueryOptions,
): Promise<RunQueryResult> {
  let finalText = "";
  let cost: CostPayload = EMPTY_COST;
  let errorText: string | null = null;

  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const abortController = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, timeoutMs);

  try {
    for await (const msg of query({
      prompt,
      options: {
        model: opts.model ?? DEFAULT_MODEL,
        systemPrompt: opts.systemPrompt
          ? { type: "preset", preset: "claude_code", append: opts.systemPrompt }
          : undefined,
        // Default: no tools — pure text. Callers (e.g. the Q&A route) can
        // opt in by passing `allowedTools` + a higher `maxTurns`.
        allowedTools: opts.allowedTools ?? [],
        maxTurns: opts.maxTurns ?? 1,
        // Don't load CLAUDE.md / settings.json / etc.
        settingSources: [],
        permissionMode: "bypassPermissions",
        abortController,
        // Max-effort thinking by default; callers may pass their own budget
        // (or { type: "disabled" }) to opt out.
        thinking: opts.thinking ?? MAX_EFFORT_THINKING,
      },
    })) {
      if (msg.type === "result") {
        if (msg.subtype === "success") {
          finalText = msg.result;
        } else {
          errorText = `Claude returned ${msg.subtype}`;
        }
        // The terminal `result` message carries aggregated usage + cost
        // regardless of subtype. Capture defensively — SDK shape can drift
        // and these fields are decorative. Any missing/non-finite value
        // becomes NULL; throwing here would defeat the purpose of cost
        // tracking.
        const m = msg as unknown as {
          total_cost_usd?: unknown;
          usage?: { input_tokens?: unknown; output_tokens?: unknown };
        };
        cost = {
          input_tokens: safeNumber(m.usage?.input_tokens),
          output_tokens: safeNumber(m.usage?.output_tokens),
          cost_usd: safeNumber(m.total_cost_usd),
        };
      }
    }
  } finally {
    clearTimeout(timer);
  }

  if (timedOut) {
    throw new Error(
      `claude.timeout: SDK call exceeded ${Math.round(timeoutMs / 1000)}s — likely hung. Bump timeoutMs if legit slow runs are tripping this.`,
    );
  }
  if (errorText) throw new Error(errorText);
  if (!finalText) throw new Error("Claude returned no result text");
  return { text: finalText, cost };
}

function extractJson(text: string): unknown {
  let cleaned = text.trim();
  // Strip ```json … ``` fences if the model wrapped output despite instructions.
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/, "")
      .replace(/\s*```\s*$/, "");
  }
  // Some models leak a leading "Here is the JSON:" — try to find the first '{'.
  if (!cleaned.startsWith("{") && !cleaned.startsWith("[")) {
    const firstBrace = cleaned.indexOf("{");
    const firstBracket = cleaned.indexOf("[");
    const start =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
          ? firstBrace
          : Math.min(firstBrace, firstBracket);
    if (start > 0) cleaned = cleaned.slice(start);
  }
  return JSON.parse(cleaned);
}
