# CLAUDE.md — Niche Pipeline

## Design System
Always read `DESIGN.md` before making any visual or UI decisions.
All font choices, colors, spacing, and aesthetic direction are defined there.
Do not deviate without explicit user approval.
In QA mode, flag any code that doesn't match `DESIGN.md`.

## Idea evaluation
When deeply evaluating a specific idea (research, founder Q&A, external review, or
a stage run), maintain its dossier in `docs/idea-evaluation/<id>-<slug>.md` using
`docs/idea-evaluation/_TEMPLATE.md`. The goal is a loop: keep asking questions and
researching, re-scoring the 8-dimension confidence each cycle, until confidence
clears the PURSUE gate (≥70/100, no fatal flag, ≥1 real-world validation pass) or a
fatal flag forces a kill. Desk research alone caps confidence at ~60 — real customer
evidence is required to go higher. Append to the dossier's question/research/decision
logs every cycle; don't let it go stale.

## Skill routing

When the user's request matches an available skill, invoke it via the Skill tool. When in doubt, invoke the skill.

Key routing rules:
- Product ideas/brainstorming → invoke /office-hours
- Strategy/scope → invoke /plan-ceo-review
- Architecture → invoke /plan-eng-review
- Design system/plan review → invoke /design-consultation or /plan-design-review
- Full review pipeline → invoke /autoplan
- Bugs/errors → invoke /investigate
- QA/testing site behavior → invoke /qa or /qa-only
- Code review/diff check → invoke /review
- Visual polish → invoke /design-review
- Ship/deploy/PR → invoke /ship or /land-and-deploy
- Save progress → invoke /context-save
- Resume context → invoke /context-restore
