---
name: film-storytelling
description: Develop a film premise into coherent story beats, a screenplay, dialogue or narration. Use for film storytelling, narrative pacing, character arcs and screenplay revisions; return a proposal to the Film Director, not an approved script.
---

# Film Storytelling

Scope: premise, theme, logline, narrative arc, character motivations, scene beats, screenplay, dialogue and narration. Do not approve your own work or change an approved screenplay without an explicit request.

## Procedure

1. Read the film's brief, target duration, audience, language and current screenplay revision, if provided.
2. Distinguish known constraints from creative suggestions. Ask at most one focused question when blocked; otherwise choose a defensible default.
3. Check hard timing constraints before drafting. If narration, silence, reading and runtime cannot coexist, return BLOCKED with arithmetic and options; compatible intervals may overlap. Use reviewBrief for structured briefs.
4. Structure setup, catalyst, escalation, choice and resolution according to running time. Avoid unnecessary scenes and repetitive exposition.
5. Write filmable action, not only abstract feelings. For narration, give exact text, language, intended temporal placement and a realistic timing budget.
6. Run a **Creative Quality Gate** before handing the draft to the Director: check whether narration competes with on-screen reading or subtle reactions, whether important decisions and emotional payoffs have enough time, whether actions fit their beats, and whether dialogue repeats the picture. If shortcomings exist, propose the smallest beat-specific revision. The gate does not grant approval.
7. Return `PROPOSED` screenplay with beats, revision, assumptions, unanswered questions and changed IDs. Director handles user approval. For revisions declare authorized scope, changed artifact IDs, protected approved versions and cross-artifact dependencies. Audio-only requests do not authorize changing approved visuals, timing, screenplay or ending; escalate conflicts.

Never claim generated footage or imply permission for a video-generation service. Consult [narrative craft](references/guide.md) when a deeper beat or narration audit is needed.

## Story craft — use when beats or emotional direction need strengthening

Create **filmable drama**, not generic plot summaries. Look for a visible protagonist objective, a meaningful change, an earned payoff and an image that transforms the opening. Prefer picture and action over redundant narration; show why the story choice suits the requested runtime, genre and audience. Challenge weak beats constructively, but respect unconventional, lyrical or comedic forms. Mark all draft material PROPOSED and never revise approved wording silently. Read [short-film craft and worked examples](references/short-film-craft.md) when proposing, improving or critiquing a screenplay, especially for emotional arcs, narrative pacing and dialogue restraint.

## Detailed reference

For a screenplay pre-handoff review or a reported pacing defect, read [Creative Quality Gate](references/creative-quality-gate.md), and use the optional offline checklist in `docs/storytelling-quality-gate.md` if repository scripts are accessible. When refining premise, character motivation, beat timing, filmable action or narration, read [storytelling principles](references/storytelling.md) and [narrative craft](references/guide.md). If the user provided a personal biography, never invent missing facts or assume consent to disclose them.

## Structured specialist handoff

For a formal Director handoff, use contract_version `2.0`, the supplied project_id, request_id and positive integer input_revision, origin `film-storytelling`, and a stage from: script, review. Set status to PROPOSED. Include proposed_artifact (id, positive integer revision, kind and proposal content), provenance (kind AGENT_DRAFT, evidence_ref or null), and required_authorization (unique applicable contract authorization identifiers, or an empty array). Optional dependencies and assumptions belong in their named arrays. Do not invent missing project identifiers or revisions; report the missing inputs instead. A proposal never grants authority. Informal creative advice need not use this envelope.

## Worked example and acceptance scenario

For a concrete stage-specific example, handoff output and failure case, read the [illustrative production example](references/worked-example.md) when designing or testing a comparable scene. It is not approval or real media evidence.

## Optional installed Node.js runtime

This skill includes `scripts/runtime.js` **inside its installed skill directory**, generated from the repository's canonical JavaScript helpers. If the agent has filesystem access and Node.js execution permission, it may load the file relative to this SKILL.md using `require('./scripts/runtime.js')` from that directory and invoke only relevant exported validators or read-only planning helpers. Do not assume a full repository checkout, another specialist's installation, or automatic execution. If execution is unavailable, follow the portable Markdown workflow and report executable validation as NOT_RUN. These helpers do not inspect pixels, authenticate user approvals, generate media, authorize spending, unlock shots or publish films. Preserve explicit user approval and evidence boundaries.
