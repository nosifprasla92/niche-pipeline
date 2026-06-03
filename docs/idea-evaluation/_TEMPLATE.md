# Idea Evaluation Dossier — Template & Process

A **living record** of how an idea was interrogated, what we researched, and how
confident we are about pursuing it. One file per idea: `<id>-<slug>.md`.

The point of this doc is a **loop**, not a snapshot:

```
question + research  →  re-score confidence  →  still below the bar?
        ↑                                              │
        └──────────  pick the open questions  ─────────┘
                     that move the needle most

   stop when:  Confidence ≥ PURSUE bar AND no fatal flag AND ≥1 real-world pass
   kill when:  any fatal flag is confirmed by real evidence
```

The raw trail already lives in prod (the `idea_questions` table holds every Q&A;
the validation kit holds the research fields). This dossier is the **synthesis** —
plus the things the DB doesn't capture: external research with sources, outside
feedback, corrections, and an explicit confidence call.

---

## Confidence model

Score 8 dimensions, **0–10 each**. A score above 5 requires cited evidence, not a
hunch.

| # | Dimension | Asks |
|---|-----------|------|
| 1 | Demand & urgency | Is the pain real, frequent, top-3, budgeted? |
| 2 | Market size vs MRR target | Enough reachable buyers to hit the bracket MRR? |
| 3 | Competitive occupancy | Is the job already done well enough by something they tolerate? |
| 4 | Differentiation / moat | Is there a wedge an incumbent can't copy in a sprint? |
| 5 | Distribution | Can the founder reach the first 10 for $0? |
| 6 | Pricing & willingness-to-pay | Clears the price floor AND visibly beats free? |
| 7 | Build feasibility | Shippable solo in 6–12 wk full-time; founder-fit? |
| 8 | Retention / recurring | Genuine recurring use, not a one-time job in a subscription costume? |

**Raw score** = sum / 80 → ×100.

### The evidence cap (this is the important rule)

Each dimension's score is capped by the *quality of evidence* behind it:

- **Desk research / model reasoning only** → that dimension is **capped at 5**
  ("plausible, unproven").
- **Real customer signal** (interviews, ad/landing test, design-partner usage,
  payment) → up to **10**.

Consequence: **with desk research alone, total confidence hard-caps around
55–60.** You *cannot* reach the pursue bar without going to market. That is by
design — it forces the loop out of the armchair and into customer contact.

### Gates

- **PURSUE** (build it): Confidence **≥ 70** AND zero fatal flags AND **≥1
  real-world validation pass** (the Day-7 decision rubric returns GO).
- **KILL**: any fatal flag confirmed by real evidence.
- **KEEP LOOPING**: anything else. Write the next open questions (ranked by how
  much they'd move confidence) and run another question/research cycle.

### Fatal flags (any one, if confirmed by real evidence, is a kill)

- The job is already occupied by an incumbent the buyer **pays for and tolerates**,
  with no named switching trigger.
- A free tool (ChatGPT, a spreadsheet, Google Forms) replicates the core workflow
  well enough that buyers won't switch.
- Addressable market is structurally too small for the target MRR.
- The recurring premise is false — usage is one-time / twice-a-year and a free
  workaround covers it.
- No $0 path to the first 10 customers.
- Matches a hard founder dislike pattern.

---

## Dossier sections (copy below into each idea file)

```markdown
# <id> <Name> — Evaluation Dossier

## Snapshot
- Thesis (one sentence):
- Pipeline status: <new|researched|validated|plan_ready|killed>
- Confidence: **NN / 100** (evidence cap in effect: desk-only ⇒ ≤~60)
- Verdict: <keep looping | validate | pursue | kill> — one line why
- Last updated: YYYY-MM-DD

## Confidence scorecard
| Dim | Score /10 | Evidence tier | Basis |
|-----|-----------|---------------|-------|
| Demand & urgency |  | desk / real |  |
| Market size |  |  |  |
| Competitive occupancy |  |  |  |
| Differentiation / moat |  |  |  |
| Distribution |  |  |  |
| Pricing / WTP |  |  |  |
| Build feasibility |  |  |  |
| Retention / recurring |  |  |  |
| **Total** | **/80 → NN/100** | | |

Fatal flags live / cleared:

## Research log
> Findings from outside the model, with sources + date.

## Question log
> Each cycle: what we asked, what we learned, how it moved confidence.

## Open questions → next loop
> Ranked. What's blocking a higher confidence score, and how to answer it.

## Decision log
> Dated entries: research-kill / validate / extend / pursue / kill, and why.
```

---

### Maintenance

Update the dossier whenever an idea gets a new question/research cycle, an
external review, or a stage run (research / validate / plan). Re-score confidence
each time and append to the decision log. The dossier is the source of truth for
"why are we still looking at this, and what would make us commit or drop it."
