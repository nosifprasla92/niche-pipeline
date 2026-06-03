import { z } from "zod";
import {
  supabase,
  type ExternalSignal,
  type FeedbackPattern,
  type FounderProfile,
  type HandlerResult,
  type IncomeBracket,
  type RoutineRun,
} from "../../lib/supabase";
import { DEFAULT_MODEL, generateStructured } from "../claude";
import { formatFounderProfile, scoreIdeas, type ScoreableIdea } from "../scoring";
import { addCost } from "../cost";

const InsightPointSchema = z.object({
  text: z.string().min(3).max(280),
  important: z.boolean().optional(),
});

const GeneratedIdeaSchema = z.object({
  title: z.string().min(5).max(120),
  description: z.string().min(40).max(800),
  why_it_works: z.array(InsightPointSchema).min(3).max(6),
  devils_advocate: z.array(InsightPointSchema).min(3).max(6),
  income_bracket: z.enum(["lifestyle", "business"]),
  // 5 structured axes (domain/gtm/positioning/mechanism/buyer) + 1-3 free +
  // optional exploration:true. Headroom over the strict count so an over-eager
  // tagger doesn't get the whole batch rejected (this call has no maxRetries).
  tags: z.array(z.string()).min(3).max(14),
});

const GeneratorSchema = z.object({
  ideas: z.array(GeneratedIdeaSchema).length(5),
});

type RecentIdea = {
  title: string;
  status: string;
  kill_reason: string | null;
  income_bracket: IncomeBracket | null;
};

type RecentQA = {
  idea_title: string;
  question: string;
  answer: string;
};

const QA_RECENT_LIMIT = 20;
const QA_RECENT_ANSWER_CHARS = 500;

function altBracket(last: IncomeBracket | null): IncomeBracket {
  // v2.1 fix: alternate from the last bracket, default lifestyle on null.
  if (last === "business") return "lifestyle";
  if (last === "lifestyle") return "business";
  return "lifestyle";
}

type BuildPromptArgs = {
  recent: RecentIdea[];
  killed: RecentIdea[];
  patterns: FeedbackPattern[];
  profileSummary: string | null;
  saturationNotes: string | null;
  nextBracket: IncomeBracket;
  recentQA: RecentQA[];
  founderProfile: FounderProfile | null;
  externalSignal: ExternalSignal | null;
};

function formatExternalSignal(sig: ExternalSignal | null): string {
  if (!sig?.signals?.length) return "(no recent trend scan)";
  return sig.signals
    .map((s) => `- ${s.trend} — why now: ${s.why_now}${s.source_url ? ` [${s.source_url}]` : ""}`)
    .join("\n");
}

function buildPrompt({
  recent,
  killed,
  patterns,
  profileSummary,
  saturationNotes,
  nextBracket,
  recentQA,
  founderProfile,
  externalSignal,
}: BuildPromptArgs): string {
  const recentBlock = recent.length
    ? recent.map((r) => `- "${r.title}" (${r.status})`).join("\n")
    : "(none)";

  const killedBlock = killed.length
    ? killed
        .map(
          (k) =>
            `- "${k.title}" — ${k.kill_reason ?? "(no reason)"}`,
        )
        .join("\n")
    : "(none)";

  const likes = patterns.filter((p) => p.pattern_type === "like");
  const dislikes = patterns.filter((p) => p.pattern_type === "dislike");

  const likeBlock = likes.length
    ? likes.map((l) => `- ${l.pattern} (×${l.confidence})`).join("\n")
    : "(none)";
  const dislikeBlock = dislikes.length
    ? dislikes.map((d) => `- ${d.pattern} (×${d.confidence})`).join("\n")
    : "(none)";

  const qaBlock = recentQA.length
    ? recentQA
        .map((q) => {
          const ans =
            q.answer.length > QA_RECENT_ANSWER_CHARS
              ? `${q.answer.slice(0, QA_RECENT_ANSWER_CHARS)}…`
              : q.answer;
          return `- on "${q.idea_title}":\n    Q: ${q.question}\n    A: ${ans}`;
        })
        .join("\n")
    : "(none yet)";

  const saturationBlock =
    saturationNotes && saturationNotes.trim().length > 0
      ? saturationNotes.trim()
      : "(none flagged this cycle)";

  return `You are the idea generator for a single-user small-business idea pipeline. Generate 5 fresh ideas in one batch.

FOUNDER PROFILE:
${profileSummary ?? "(no profile yet — first run)"}

FOUNDER ADVANTAGES (unfair advantages — bias ideas toward what THIS person can uniquely build and put in front of customers without paid ads):
${formatFounderProfile(founderProfile)}

COOL-OFF / SATURATED ARCHETYPES (the post-mortem names the over-represented (buyer × mechanism) shape to CAP and a concretely different mechanism/buyer to EXPLORE — honor both; this is the steering for requirements 7 & 8 below):
${saturationBlock}

RECENT IDEAS (last 60 days — do not duplicate):
${recentBlock}

KILLED IDEAS (negative learning):
${killedBlock}

FOUNDER LIKES (lean toward these):
${likeBlock}

FOUNDER DISLIKES (avoid these — auto-kill triggers):
${dislikeBlock}

RECENT FOUNDER REASONING (last ${QA_RECENT_LIMIT} Q&A pairs across all ideas — soft priors for what the founder is currently interested in, worried about, or interrogating. NOT constraints — use as inspiration where it fits, ignore where it doesn't):
${qaBlock}

FRESH EXTERNAL SIGNAL (recent trends / emerging problems from a web scan — let it inspire at least one idea where it lines up with a founder advantage; ignore where it doesn't):
${formatExternalSignal(externalSignal)}

REQUIREMENTS:
1. Generate exactly 5 ideas.
2. Tag every idea with the FULL structured axis set so the pipeline can track diversity. Use these exact lowercase-kebab prefixes, one value each:
   - domain:<vertical>          e.g. domain:pet-grooming
   - gtm:<channel>              e.g. gtm:facebook-group-organic
   - positioning:<angle>        e.g. positioning:rebooking-automation
   - mechanism:<how-it-works>   HOW the product delivers value. Pick the closest: outbound-sms, outbound-email, artifact-generation, calculator, intake-form, web-widget, browser-extension, scheduling, payment-link, one-time-template, marketplace-lite. Coin a new kebab value only if none genuinely fit.
   - buyer:<who-pays>           Pick the closest: solo-operator, small-team, local-shop, prosumer, creator, agency-owner.
   Then add 1–3 free descriptive tags. No two ideas may share the same (domain × gtm × positioning) — but that is the floor, not the goal (see 7 & 8). All 5 domain: values must be distinct verticals — no two ideas in the same industry.
3. Alternate income_bracket. The most recent idea was "${nextBracket === "business" ? "lifestyle" : nextBracket === "lifestyle" ? "business" : "(none)"}" — bias this batch toward "${nextBracket}" but include at least one of the other bracket.
4. Realistic month-12 MRR targets:
   - lifestyle bracket: $500–$2,000/mo solo side-project income
   - business bracket: $3,000–$8,000/mo as a real solo business
5. why_it_works and devils_advocate are EACH 3–6 short bullets. AT MOST ONE bullet per array is marked important=true (the single most-decisive claim). No "however"/"additionally" transitions — each bullet stands alone.
6. Where the RECENT FOUNDER REASONING above hints at angles the founder cares about (e.g. they keep interrogating distribution, or asking about a specific customer segment), let that inform — but never force-fit — at least one of the five ideas.
7. MECHANISM DIVERSITY — the pipeline has collapsed before by shipping the same mechanism with a different vertical noun (a run of "solo-operator × outbound-sms" tools that were one idea wearing 15 costumes). So the 5 ideas MUST span at least 3 distinct mechanism: values, and AT MOST 2 may be outbound-message automation (mechanism: outbound-sms or outbound-email). Swapping the domain noun does NOT count as a different idea — the mechanism and buyer must actually differ.
8. EXPLORATION SLOTS — AT LEAST 2 of the 5 must deliberately break the dominant shape named in COOL-OFF / SATURATED ARCHETYPES above: a different (buyer × mechanism) pairing than the saturated one, even at higher risk of being killed. Tag each with exploration:true. Their job is to widen the search, not to be safe.
9. LOW COMPETITION — favor underserved niches where incumbents are absent, generic, or weak/unloved. AVOID crowded categories full of well-funded, well-liked incumbents (e.g. another CRM, another scheduling app, another email tool for the obvious buyer) UNLESS the idea owns a sharp wedge a solo founder can defend. "No one has built this WELL for THIS specific buyer" beats "huge market, many players." At MOST 1 of the 5 may sit in an obviously saturated category, and only with a named wedge.
10. LAUNCH WINDOW — every idea must reach a first PAYING customer within 6–12 weeks of FULL-TIME solo work. Scope the wedge to that window: a sharp v1 one person can ship full-time in roughly two to three months, not an open-ended roadmap. If it can't, cut scope until it fits or drop it.

HARD EXCLUSIONS (do not generate any of these):
- Physical inventory or fulfillment
- Regulated industries (medical, legal advice, financial advice)
- Marketplace requiring both sides
- Hardware
- Anything that can't reach a first sellable MVP within 6–12 weeks of full-time solo work
- Anything matching a dislike pattern above
- B2C consumer apps requiring paid ads from day 1
- Two-sided social products requiring network effects

Output shape (JSON):
{
  "ideas": [
    {
      "title": "5-12 words, specific",
      "description": "1-2 sentence description naming the customer and the wedge",
      "why_it_works": [{"text": "...", "important": false}, ...],
      "devils_advocate": [{"text": "...", "important": false}, ...],
      "income_bracket": "lifestyle" | "business",
      "tags": ["domain:<x>", "gtm:<y>", "positioning:<z>", "mechanism:<m>", "buyer:<b>", ...]  // plus "exploration:true" on the ≥2 exploration slots
    },
    ... 5 total
  ]
}`;
}

export async function handleGenerator(_run: RoutineRun): Promise<HandlerResult> {
  const sixtyDaysAgo = new Date(
    Date.now() - 60 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const [recentRes, killedRes, patternsRes, profileRes, qaRes] =
    await Promise.all([
      supabase
        .from("ideas")
        .select("title, status, kill_reason, income_bracket")
        .gt("created_at", sixtyDaysAgo)
        .order("created_at", { ascending: false })
        .limit(80),
      supabase
        .from("ideas")
        .select("title, status, kill_reason, income_bracket")
        .eq("status", "killed")
        .order("killed_at", { ascending: false })
        .limit(30),
      supabase.from("feedback_patterns").select("*"),
      supabase
        .from("pipeline_profile")
        .select("summary, saturation_notes, founder_profile, external_signal")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("idea_questions")
        .select("question, answer, ideas(title)")
        .gt("created_at", sixtyDaysAgo)
        .order("created_at", { ascending: false })
        .limit(QA_RECENT_LIMIT),
    ]);

  if (recentRes.error) throw new Error(`fetch recent: ${recentRes.error.message}`);
  if (killedRes.error) throw new Error(`fetch killed: ${killedRes.error.message}`);
  if (patternsRes.error)
    throw new Error(`fetch patterns: ${patternsRes.error.message}`);
  if (qaRes.error) throw new Error(`fetch qa: ${qaRes.error.message}`);

  const recent = (recentRes.data ?? []) as RecentIdea[];
  const killed = (killedRes.data ?? []) as RecentIdea[];
  const patterns = (patternsRes.data ?? []) as FeedbackPattern[];
  const profileRow = profileRes.data as
    | {
        summary: string | null;
        saturation_notes: string | null;
        founder_profile: FounderProfile | null;
        external_signal: ExternalSignal | null;
      }
    | null;
  const profileSummary = profileRow?.summary ?? null;
  const saturationNotes = profileRow?.saturation_notes ?? null;
  const founderProfile = profileRow?.founder_profile ?? null;
  const externalSignal = profileRow?.external_signal ?? null;
  const recentQA: RecentQA[] = (qaRes.data ?? [])
    .map((row) => {
      const r = row as {
        question: string;
        answer: string;
        ideas: { title: string } | { title: string }[] | null;
      };
      const ideaTitle = Array.isArray(r.ideas)
        ? r.ideas[0]?.title
        : r.ideas?.title;
      if (!ideaTitle) return null;
      return { idea_title: ideaTitle, question: r.question, answer: r.answer };
    })
    .filter((x): x is RecentQA => x !== null);

  const lastBracket = recent[0]?.income_bracket ?? null;
  const nextBracket = altBracket(lastBracket);

  const { value: out, cost } = await generateStructured({
    prompt: buildPrompt({
      recent,
      killed,
      patterns,
      profileSummary,
      saturationNotes,
      nextBracket,
      recentQA,
      founderProfile,
      externalSignal,
    }),
    schema: GeneratorSchema,
    model: DEFAULT_MODEL,
  });

  const rows = out.ideas.map((i) => ({
    title: i.title,
    description: i.description,
    why_it_works: i.why_it_works,
    devils_advocate: i.devils_advocate,
    income_bracket: i.income_bracket,
    tags: i.tags,
    status: "new" as const,
  }));

  const { data: inserted, error } = await supabase
    .from("ideas")
    .insert(rows)
    .select(
      "id, title, description, tags, income_bracket, why_it_works, devils_advocate",
    );
  if (error) throw new Error(`insert ideas: ${error.message}`);

  const insertedIdeas = (inserted ?? []) as ScoreableIdea[];
  const ids = insertedIdeas.map((r) => r.id);

  // Score the fresh batch on the same Max-plan path (free). Scoring is decorative
  // relative to "ideas got generated" — a scoring miss must never fail the run.
  let totalCost = cost;
  try {
    const { cost: scoreCost } = await scoreIdeas(insertedIdeas, founderProfile);
    totalCost = addCost(totalCost, scoreCost);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[generator] scoring failed (ideas still saved): ${msg}`);
  }

  return {
    summary: `Generated ${ids.length} ideas (${ids.join(", ")})`,
    cost: totalCost,
  };
}
