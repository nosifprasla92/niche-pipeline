# 69 IntakeSnap — Evaluation Dossier

One-link new-client document intake for **solo bookkeepers**: collects W-9 / bank
statements / prior returns / COA prefs with no client login, auto-chases the
client, and routes files into the bookkeeper's own Google Drive.

## Snapshot
- **Thesis:** The product that earns money isn't the form (Google Forms is free) —
  it's the **auto-chase** + bookkeeper-vertical templates + zero-retention Drive
  routing, sold to *growing* solo bookkeepers.
- **Pipeline status:** `validated` (research ✓, 11 founder Q&A ✓, validation kit ✓;
  12-week plan exists but is stale after the $29 correction).
- **Confidence: ~39 / 100** — and capped at ~60 regardless, because **zero
  real-world customer signal exists yet** (no interviews/ad test run).
- **Verdict: PARKED — not pursuing now.** Confidence is low and the
  competitive-occupancy flag is live and near-fatal. We're not running the Day-7
  sprint on this one; the dossier stands as the worked example of the process. If
  revisited, the next loop is the interviews + $50 ad test below.
- **Last updated:** 2026-06-03

## Confidence scorecard
| Dim | Score /10 | Evidence tier | Basis |
|-----|-----------|---------------|-------|
| Demand & urgency | 4 | desk | Complaint volume real, but Q&A: pain is "episodic, not chronic"; onboarding 5–15×/yr. Unproven it's top-3. |
| Market size | 5 | desk | Bookkeepers are a large market — clears the "small-audience" dislike that killed #90. (Desk-capped at 5.) |
| **Competitive occupancy** | **2** | desk+research | **Near-fatal.** Content Snare Basic **$29/mo** already does no-login + reminders + progress + templates + Drive. TaxDome bundles intake free inside its suite. Job looks occupied at both ends. |
| Differentiation / moat | 3 | desk | Wedge = vertical templates + community + zero-retention Drive. Thin, copyable in a sprint. Content Snare already has "both halves." |
| Distribution | 5 | desk | Community path plausible (70k FB group, r/Bookkeeping) but self-promo banned → peer-rec only, slow trickle. Desk-capped. |
| Pricing / WTP | 3 | desk+research | Original $49 thesis **broke** (CS floor is $29, not $49). Must now beat a free Google Form AND a cheaper, better-featured incumbent. Unproven anyone pays. |
| Build feasibility | 6 | desk | 9-wk full-time est (in window). Real GLBA/FTC Safeguards + breach liability; mitigated by zero-retention pass-through. Founder-fit unknown (no profile). |
| Retention / recurring | 3 | desk | One-time-per-client job "in a subscription costume." Recurring-hub fix (quarterly/annual requests) is unproven and was scheduled too late. |
| **Total** | **31/80 → ~39/100** | | |

**Fatal flags — live:** competitive occupancy (incumbent tolerated?), recurring
premise false (twice-a-year + email suffices?). **Both are the exact things the
Day-7 interviews now test.**

## Research log
- **2026-06-03 — Content Snare pricing.** Basic is **$29/mo** (no-login links,
  auto reminders, progress tracker, templates, cloud/Drive routing). The plan's
  "$49 sits at their floor" was wrong by $20. → test price corrected $49 → **$29**.
  Sources: https://contentsnare.com/pricing/ , https://www.capterra.com/p/167019/Content-Snare/pricing/
- **2026-06-03 — TaxDome bookkeeping.** No free *plan* (Essentials ~$800/yr), but
  the **Bookkeeping Hub feature bundles document collection with no per-client
  fee**. Real threat is **absorption** — the scaling-solo ICP graduates into the
  all-in-one and intake becomes free on the way up. (An outside review overstated
  this as "$0 TaxDome"; corrected here.)
  Sources: https://taxdome.com/bookkeeping-hub , https://www.prnewswire.com/news-releases/taxdome-launches-bookkeeping-hub--included-for-all-users-no-extra-fees-or-add-ons-302614155.html , https://taxdome.com/pricing
- **Comparative (same session):** the pipeline auto-killed **#76** (deposit links —
  commoditized by Stripe / price floor) and **#90** (estate-auction cataloging —
  market too small). #69 shares the "occupied/commoditized" failure mode; it
  survives mainly on market size + founder like-fit (bookkeepers named ×4).

## Question log
Full transcripts: `idea_questions` table, idea_id=69 (11 turns). Synthesis:

**Cycle 1 — 8-question founder interrogation (2026-06-03):**
1. *Demand acuity* → "Real but **episodic, not chronic**; people pay monthly for daily pain." ↓ demand.
2. *Why over Content Snare* → CS **already has no-login + Drive**; price is the weakest moat. ↓ moat.
3. *Pricing* → "Sell the **chase**, not the form"; recommended ~$29–49 with auto-chasing. (later corrected to $29.)
4. *Security* → GLBA/FTC Safeguards applies; ship **zero-retention pass-through**, never store files. → feasibility mitigation.
5. *Distribution* → groups ban self-promo; win via **peer recommendation**, ~15–30% on hand-picked testers, trickle behind. ↓ distribution.
6. *Churn* → "one-time purchase in a subscription costume"; fix = reposition to recurring document-request **hub**. ↓ retention.
7. *Beachhead* → sharp ICP = **growing solo bookkeeper, 6–24 mo in, ~5→30 clients**.
8. *Defensibility* → no feature lead exists; only a **positioning/community** lead. ↓ moat.

**Cycle 2 — external review + 3 correction turns (2026-06-03):**
- *Corrected fact: CS is $29 not $49* → pricing thesis collapses; price **at $29, never above**. ↓ pricing/WTP.
- *Incumbent occupancy (CS $29 + TaxDome bundled)* → added a **KILL condition**: ≥3/5 interviews on a tolerated incumbent w/ no switching trigger ⇒ kill, even if the ad converts.
- *Recurring-hub timing* → pulled the recurring-use test **into week-1 interviews** with a kill threshold ("twice a year + email handles it").

Net effect of both cycles: confidence went **down**, and the validation test got
**sharper** — exactly the right direction.

## Open questions → next loop (ranked)
1. **Is the seat already taken?** Interview Q: "What do you use today — TaxDome,
   Content Snare, a portal, or email+Drive?" Kill if ≥3/5 pay-for-and-tolerate an
   incumbent with no switching trigger. *(Highest-leverage; likely kill path.)*
2. **Does the recurring premise hold?** "After onboarding, how often do you go back
   for documents?" Kill if ≥3/5 say ~twice/year + email suffices.
3. **Will anyone pay $29 over a free Google Form?** Ad paid-CTA clicks + WTP anchor
   in interviews.
4. **Is the pain top-3?** Rank onboarding/chase vs other gripes in their own words.
5. **Founder-fit** — unknown (no founder profile). Distribution + build realism
   depend on it; fill the profile to unlock dims 5 & 7 above the desk cap.

## Decision log
- **2026-06-03** — Auto-research **survived** (#76, #90 killed first). Chosen for
  full run as best fit to founder likes.
- **2026-06-03** — Interrogated (8 Q), validated (kit, test $49), planned (12-wk).
- **2026-06-03** — External review + fact-check. Corrected pricing ($49→$29),
  added occupancy kill + early recurring-hub test, re-validated. **Decision: KEEP
  LOOPING — run the Day-7 sprint before any build. Leaning likely-no.**
- **2026-06-03** — **PARKED — not pursuing.** Low desk confidence (~39) + live
  occupancy flag; not worth the validation sprint right now. Kept as the reference
  example for the evaluation process. Re-open by running the Day-7 sprint above.
