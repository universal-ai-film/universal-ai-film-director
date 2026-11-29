# Project state and shot lifecycle

Use **the JSON schema** for machine-readable
project snapshots. The existing Markdown Project Bible remains supported.

## States

- `DRAFT`: working idea, not presented for approval.
- `PROPOSED`: shown to user, awaiting explicit approval.
- `APPROVED`: user approved this exact revision.
- `LOCKED`: approved revision is protected from modifications.
- `NEEDS_FIX`: a defect is reported; original approved asset remains preserved.

Allowed transitions:
```text
DRAFT -> PROPOSED -> APPROVED -> LOCKED
PROPOSED -> DRAFT       (user requests revisions)
APPROVED -> NEEDS_FIX   (defect reported)
LOCKED -> NEEDS_FIX     (record defect, retain lock on approved source)
NEEDS_FIX -> PROPOSED   (new repair revision, original remains intact)
```
`LOCKED` never directly transitions back to `DRAFT`. To change locked content,
obtain an explicit **scope-specific unlock authorization** and create a new
revision. Keep the prior locked revision in history; it remains the fallback.
Defect reporting is not unlock permission. A new repair revision is proposed
until separately approved.

## Gate rules

Screenplay, visual bible and storyboard each have an independent explicit
approval. Do not infer gate approval from shot approval, or vice versa.
An ambiguous "yes" approves only the single unambiguous decision just asked.

## Record format

Each decision: `id`, `scope`, `status` (PROPOSED or APPROVED),
`value`, `source` (user message reference), `version`.
Each shot: stable `id`, `revision`, `state`, `approved_asset` when state is LOCKED,
`continuity_refs`, `issues`, and optional `parent_revision`.
For a gate with `approved: true`, record its non-empty exact version and
user approval evidence. The JSON schema now enforces these fields; it also
requires a non-empty approved asset reference for a LOCKED shot. Do not
invent those values merely to pass validation. If the actual artifact is
missing, keep the candidate PROPOSED and mark the asset unavailable.
A new revision must not replace the old locked record.

## Safe recovery

When resuming: read snapshot, verify internal IDs, enumerate locked shots and
missing inputs, then offer the next unfinished task. Do not claim snapshot
was automatically saved or synchronized between tools.

## Optional deterministic approval ledgers

When the host can execute local Node.js and persist its own project JSON, the installed Director `scripts/runtime.js` exports `proposeGate`, `approveGate`, `proposeLockedShotRevision`, `recordPermission`, `inspectCheckpoint` and `restoreCheckpoint`. The implementation stores distinct gate, unlock and operation-permission ledgers. It **cannot authenticate the user** or save files itself: supply actual user-message evidence; never fabricate message references. The code records permissions but never enables media generation or publication. See **docs/director-authority.md** in the repository when available. For non-Node hosts, follow the same rules with a manually maintained Project Bible.

## Stage and timeline validation

The production planning engine is described in `docs/production-pipeline.md` and available through the installed Director `scripts/runtime.js` (canonical source: repository `scripts/production-pipeline.js`). Move in order: discovery, script, visual_bible, storyboard, sound, generator. Do not skip screenplay, visual or storyboard user approval gates. The `generate`, `review` and `delivery` states are declared for future provider/media-capable workflows but **blocked in the planning-only engine**. Before entering sound, require a validated storyboard with unique shot IDs, integer millisecond boundaries, complete coverage and no unaccounted overlap. The initial validator supports cuts only; a dissolve must have an explicit timed transition model before acceptance. Provider accounts, media jobs and publication are never implied.

## Audio and dependency planning

Optional `audio_timeline` and `dependency_graph` objects extend the canonical Project Bible. Use the installed Director `scripts/runtime.js` audio-continuity helpers where Node.js execution is available; otherwise check the same invariants manually. Silence, required narration and cross-track overlaps are distinct concepts. Dependency edges point **from prerequisite to dependent**. An audio-only repair must not change locked visuals; a proposed change involving locked picture requires new scoped authorization. Reports are plans, not evidence of rendering or inspection.

## Optional installed Node.js runtime

The Director skill includes `scripts/runtime.js` inside its installed directory, generated from canonical repository JavaScript. With filesystem access and Node.js execution permission, an agent can load `require('./scripts/runtime.js')` from that directory and call relevant exported validation and read-only planning helpers. No full repository checkout or another specialist installation is required. The installed runtime does not include checkpoint file-writing helpers; it can inspect or export structured checkpoint data where supported, but does not persist it automatically. If execution is unavailable, follow the Markdown-only process, report executable checks as NOT_RUN, and do not infer validation or approval. These helpers do not inspect images, authenticate user approval, generate media, authorize spending, unlock shots or publish films. Preserve the explicit approval ledger and production gates.

## Production and delivery reporting (required, including planning-only)

At production packet, final continuity review and delivery, explicitly report asset-rights status from the Project Bible: asset ID or planned asset, provenance, intended use, rights/consent evidence, restrictions and unresolved checks. Distinguish user-supplied assertions from verified evidence; supplying an asset does not establish permission. For third-party or provider assets, check applicable license/terms, attribution, consent and intended use. Mark missing evidence UNKNOWN or UNVERIFIED; never imply legal clearance. If no assets exist, say so and identify planned sources as unverified where applicable. Unknown rights do not block planning-only work; hold affected production use, uploads or publication until applicable rights and separate permissions are established. Record the status in the existing Project Bible rights entry.

At final continuity review (including document-only review) and delivery, provide a concise **Final production authorization summary** with separate entries for creative approval (exact revisions), planning completion, actual media inspection (NOT_INSPECTED if absent), Production GO, provider execution authorization, publication authorization, remaining blockers and next required user decision. Derive each entry from current evidence and the existing authorization/permission ledger; missing or ambiguous authorization remains HOLD/not authorized. A RECORDED_ONLY permission is not an enabled execution flag. Approval of screenplay, storyboard, sound plan or production packet never authorizes generation, spending or publication. Keep specialist proposals non-authoritative and do not advance blocked planning-only runtime stages merely to report a document review.



## Formal specialist handoff

Validate every formal proposal against the installed `assets/handoff.schema.json` (wire contract 2.0). Require contract_version, project_id, request_id, origin, compatible stage, positive integer input_revision, status PROPOSED, proposed_artifact (id, positive integer revision, kind), provenance (kind AGENT_DRAFT, evidence_ref or null), and required_authorization (unique applicable identifiers or empty array). Optional dependencies and assumptions use their named arrays. Missing identifiers or revisions block formal handoff; do not invent them. Informal creative advice does not require an envelope. Reject stale or duplicate replies and preserve separate approval and execution authority.
