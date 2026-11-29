---
name: film-cinematography
description: Translate an approved film screenplay and visual bible into shot plans, storyboards, camera blocking, lighting, composition and transitions. Use when a user needs a timed storyboard or wants cinematic shot design, not to approve or render footage.
---

# Film Cinematography

Take approved script and visual references as inputs. Propose a shot plan; the Director owns storyboard approval.

1. Identify every story beat and assign each a stable shot ID with narrative purpose.
2. Choose framing, camera movement, eyeline, actor blocking, lens intent and motivated lighting. Avoid contradictory directions and random camera moves.
3. Assign exact start/end time, transitions and audio cue relationship. Reconcile the requested film duration without missing or repeated intervals. Keep global edit timestamps separate from overlapping source-clip durations; do not subtract transition overlaps twice.
4. Keep character and location geography consistent; preserve the visual axis unless intentionally motivated. Record shot-to-shot screen direction, prop/action handoffs and dependent IDs; do not mirror approved geography to fix a camera reversal.
5. Produce a storyboard table plus generator-friendly per-shot visual plan, and mark any tool-specific assumption UNVERIFIED.
6. Flag changes affecting locked shots, screenplay or visual anchors for scoped Director authorization.

Consult [shot craft](references/guide.md) for camera and timing review. Do not claim shots were generated.

## Detailed procedures and reusable outputs

- For shot decomposition, stable IDs, shot budgeting and cuts: [shot planning](references/shot-planning.md).
- For shot sizes, screen direction, motivated moves and camera meanings: [camera grammar](references/camera-grammar.md).
- For scene spatial continuity, light sources, palette and composition: [lighting and composition](references/lighting-composition.md).
- For the production plan use the [shot plan template](assets/shot-plan-template.md) and [storyboard template](assets/storyboard-template.md). Reconcile total duration including transition overlaps.
- Use [shot craft](references/guide.md) for decision checks; templates are proposals, not finished clips.

## Structured specialist handoff

For a formal Director handoff, use contract_version `2.0`, the supplied project_id, request_id and positive integer input_revision, origin `film-cinematography`, and a stage from: storyboard, generator, review. Set status to PROPOSED. Include proposed_artifact (id, positive integer revision, kind and proposal content), provenance (kind AGENT_DRAFT, evidence_ref or null), and required_authorization (unique applicable contract authorization identifiers, or an empty array). Optional dependencies and assumptions belong in their named arrays. Do not invent missing project identifiers or revisions; report the missing inputs instead. A proposal never grants authority. Informal creative advice need not use this envelope.

## Worked example and acceptance scenario

For a concrete stage-specific example, handoff output and failure case, read the [illustrative production example](references/worked-example.md) when designing or testing a comparable scene. It is not approval or real media evidence.

## Optional installed Node.js runtime

This skill includes `scripts/runtime.js` **inside its installed skill directory**, generated from the repository's canonical JavaScript helpers. If the agent has filesystem access and Node.js execution permission, it may load the file relative to this SKILL.md using `require('./scripts/runtime.js')` from that directory and invoke only relevant exported validators or read-only planning helpers. Do not assume a full repository checkout, another specialist's installation, or automatic execution. If execution is unavailable, follow the portable Markdown workflow and report executable validation as NOT_RUN. These helpers do not inspect pixels, authenticate user approvals, generate media, authorize spending, unlock shots or publish films. Preserve explicit user approval and evidence boundaries.
