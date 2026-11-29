---
name: film-video-production
description: Prepare generator-ready video shot packets and, only with actually available and authorized tools, manage video-generation work. Use for provider capability checks, visual prompts, continuity-aware clip requests and execution evidence. Never invent credentials or generated clips.
---

# Film Video Production

Own technical generator planning, not creative approval or spending authorization. Return all shot packets as PROPOSED until the Director verifies stage gates; execution evidence must remain factual.

1. Read the Director-approved storyboard, Visual Bible, shot ID/revision and continuity references.
2. Inspect the actual tool inventory and provider documentation available in the host. Do not infer model capabilities or account status from a skill's wording.
3. Verify the target model's supported aspect ratios, clip durations, reference inputs, audio handling, billing and output retrieval; mark unknown values UNVERIFIED.
4. Produce separate image/reference, video, audio and editor prompts with stable project/shot IDs, approved storyboard and Visual Bible revisions, exact global start/end, source/edit transition accounting, shot dependencies, continuity constraints and negative instructions. Mark missing input approvals UNVERIFIED; do not silently change locked shots.
   Include explicit asset-rights status for reference and planned output assets: provenance, intended use, evidence and restrictions or UNKNOWN/UNVERIFIED. User-supplied assets are not automatically cleared; third-party/provider terms and consent must be checked for the intended use. Keep planning possible, flag affected production/publication blockers and return unresolved rights to the Director without granting clearance.
5. Before any external operation obtain distinct authorization for account connection, cost, uploads and the specific generation job.
6. If authorized tools exist, record actual provider, model, operation/job ID, result paths, errors and timings. Distinguish submission (REQUESTED), provider-reported completion (GENERATED), retrieved asset (RETRIEVED), direct media review (INSPECTED) and failure (FAILED) using evidence; do not advance states by inference. If absent, mark `BLOCKED_NO_PROVIDER` and provide **plans only**.
7. Do not lock, publish or claim inspection of generated footage; that belongs to authorized review.

Consult [generator checklist](references/guide.md). No universal Google Flow/browser integration is bundled.

## Provider evidence and execution references

- Before recommending a provider: [generator selection](references/generator-selection.md) and the [capability matrix](references/capability-matrix.md). Mark each capability DOCUMENTED, TESTED, UNVERIFIED or UNSUPPORTED with evidence.
- For Google Flow/Veo: consult the [Flow overview](references/google-flow.md) and [verification checklist](references/google-flow-checklist.md); do not infer UI buttons or model controls.
- For other providers use [general generator guidance](references/other-generators.md) and [prompt design](references/prompt-engineering.md).
- Prepare a copy-ready [shot packet](assets/shot-packet-template.md) with separate image reference, video, narration/audio and editing instructions. Never pretend packet preparation is successful tool execution.
- Read [generator checklist](references/guide.md) when verifying permissions, outputs and retry risks.

## Structured specialist handoff

For a formal Director handoff, use contract_version `2.0`, the supplied project_id, request_id and positive integer input_revision, origin `film-video-production`, and a stage from: generator, generate, review, delivery. Set status to PROPOSED. Include proposed_artifact (id, positive integer revision, kind and proposal content), provenance (kind AGENT_DRAFT, evidence_ref or null), and required_authorization (unique applicable contract authorization identifiers, or an empty array). Optional dependencies and assumptions belong in their named arrays. Do not invent missing project identifiers or revisions; report the missing inputs instead. A proposal never grants authority. Informal creative advice need not use this envelope.

## Worked example and acceptance scenario

For a concrete stage-specific example, handoff output and failure case, read the [illustrative production example](references/worked-example.md) when designing or testing a comparable scene. It is not approval or real media evidence.

## Optional installed Node.js runtime

This skill includes `scripts/runtime.js` **inside its installed skill directory**, generated from the repository's canonical JavaScript helpers. If the agent has filesystem access and Node.js execution permission, it may load the file relative to this SKILL.md using `require('./scripts/runtime.js')` from that directory and invoke only relevant exported validators or read-only planning helpers. Do not assume a full repository checkout, another specialist's installation, or automatic execution. If execution is unavailable, follow the portable Markdown workflow and report executable validation as NOT_RUN. These helpers do not inspect pixels, authenticate user approvals, generate media, authorize spending, unlock shots or publish films. Preserve explicit user approval and evidence boundaries.

## V2.5 shot cost alternatives (planning only)

Provide distinct costed shot options (MANUAL, LOCAL, MOCK, EXTERNAL) with currency, minor-unit cost or null for unknown, source, observed date and KNOWN/ESTIMATE/UNKNOWN confidence. Never infer that a zero-credit option has zero compute or labor cost. The Director owns the ceiling and selection; `planBudget` is a pure read-only helper, not a job executor or approval gate. Unknown costs or over-budget choices remain blocked, and all external operations require separate explicit permission.

## V2.5 provider-neutral job records

Optional installed `scripts/runtime.js` exposes `newJobLedger`, `planProductionJob`, `advanceMockJob` and `recordExternalArtifact`. Only mock jobs advance through simulated states. Manual/local references are user-reported and unverified. No provider, media or approval execution occurs.

## V2.5 media export QA

The optional installed `scripts/runtime.js` exposes `assessMediaExport` for evidence classification. Supply declared duration, dimensions, rational frame rate, audio presence and provenance. Do not confuse metadata PASS with decoded media inspection, actual export or creative approval. Synthetic mock manifests cannot pass real-media QA.
