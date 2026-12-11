# Architecture — modular filmmaking skills

## Principles

- **Agent-neutral Agent Skills:** each `skills/<name>/SKILL.md` uses a clear `name`/`description` frontmatter, task-specific instructions and on-demand local references.
- **One Director:** `universal-ai-film-director` owns user-visible approval gates, Project Bible, shot locking, and final actions. No specialist can infer approvals or mutate the canonical state by itself.
- **Six specialists:** story, visual direction, cinematography, video production, sound direction, continuity/QA. Every specialist returns scoped proposed work and dependencies, not autonomous decisions.
- **Portable single-agent mode:** the Director can perform all stages sequentially. Agent-to-agent delegation is an optional host feature and is never presumed to exist.
- **Evidence before claims:** PLANNED prompts and synthetic tests do not mean footage exists. Record actual provider/job/asset information only when observed.
- **Permission separations:** screenplay approval, permission to spend/generate, release publication, and rights consent are distinct.
- **Locked continuity:** preserving an old approved revision is mandatory in a repair; a new proposal requires scope-specific authorization.

[Ecosystem architecture](https://github.com/universal-ai-film/.github/blob/main/ARCHITECTURE.md) defines product boundaries. The [organization execution plan](https://github.com/universal-ai-film/.github/blob/main/EXECUTION-PLAN.md) governs cross-product sequencing. [Contracts](https://github.com/universal-ai-film/universal-ai-film-contracts/blob/main/docs/ARCHITECTURE.md) owns canonical wire schemas.

```mermaid
flowchart TD
    U["Creator or compatible host"] --> D["Director and Project Bible"]
    D --> S["Six standalone specialists"]
    S --> R["Scoped creative proposal"]
    R --> D
    D --> H["Host-mediated creative decision"]
    H -.-> X["Separately authorized external execution"]
```

| Skill | Responsibility and handoff |
| --- | --- |
| universal-ai-film-director | Project Bible, stage gates and reconciliation of scoped proposals with creator decisions |
| film-storytelling | Narrative, screenplay and scene intent proposal |
| film-visual-direction | Visual Bible, design references and visual continuity proposal |
| film-cinematography | Shot, coverage, storyboard, camera and lighting proposal |
| film-sound-direction | Dialogue, narration, sound and audio continuity proposal |
| film-video-production | Generator-ready shot packets, production planning and evidence from separately authorized host operations |
| film-continuity-qa | Continuity, evidence review and scoped repair proposal |

Each skill has its own Markdown entry point and preserves existing host discovery metadata. Director can run the planning stages sequentially on a compatible host without runtime tooling. Director requires no Agent, Studio, Java or mandatory inference service. CommonJS stays the helper format.

## Source layout

```text
skills/                         # seven portable installable skills, one source of truth
  universal-ai-film-director/
    SKILL.md
    references/guide.md
  film-storytelling/
  film-visual-direction/
  film-cinematography/
  film-video-production/
  film-sound-direction/
  film-continuity-qa/
community/                      # Director-owned showcase schema
scripts/                        # canonical deterministic Node.js utilities + bundle builders
tests/                          # offline validation and regression evidence
docs/                           # current architecture, roadmap, installation
```

Do not keep a duplicate root `SKILL.md` or mirror runtime files under root `engine/`, `adapters/`, `references/`, `schemas/`, `templates/`. Historic content is in [v1.0.0](https://github.com/universal-ai-film/universal-ai-film-director/releases/tag/V1.0.0).

## Handoff and project state

The Director uses pinned copies of `skills/universal-ai-film-director/assets/project-bible.schema.json` and specialist `skills/universal-ai-film-director/assets/handoff.schema.json` when machine-readable state is useful. Both are bundled in the Director skill from the pinned npm Contracts package; individual specialists need not include these files. Each `SKILL.md` also explains the essential contract so it can work as a standalone portable instruction.

Specialist replies reference the current `project_id`, `input_revision`, request ID and PROPOSED artifact; the Director rejects stale proposals and keeps approval, locked shot and provider permission ledgers separate. Tests cannot prove a model followed instructions; agent acceptance requires real transcripts.

## V2.2 Director-to-specialist handoff sequence

1. Director reads the canonical Project Bible and chooses the specialist for the next unfinished planning stage: storytelling for script; visual direction for Visual Bible; cinematography for storyboard; sound direction for audio plan; video production for generator-ready shot packets; continuity QA for document/media-evidence review. Specialists may be consulted again for scoped revisions.
2. Director supplies the project ID, current revision, relevant approved artifact versions, constraints, continuity anchors, request ID, and exact requested output. Missing approvals remain missing; they are not assumed.
3. Specialist returns a `PROPOSED` handoff using `skills/universal-ai-film-director/assets/handoff.schema.json`, including `stage`, `origin`, `input_revision`, `proposed_artifact`, `provenance` and `required_authorization`. An agent draft is not an approved or rendered asset.
4. Director validates the handoff against the canonical state using `validateProposal`/`recordProposal` where Node.js is available, or the equivalent documented checks in portable single-agent mode. Reject wrong project, stale revision, duplicate request ID, malformed fields and unsupported authority claims.
5. Director reconciles dependencies and conflicts before presenting the proposal. Script, Visual Bible and storyboard approvals require separate, exact user evidence through the existing approval gates. Other specialist outputs remain proposals until reviewed under the applicable stage rules.
6. For rejected proposals or scoped revisions, retain the previous approved version and its locks, record the changed IDs and identify downstream work needing review. No provider job, media inspection or publication is implied.

**Portable fallback:** A host without specialist invocation runs the same stage-specific instructions sequentially within the Director. No native multi-agent delegation, installed Node.js scripts, or cross-host persistence is promised. A valid proposal is not proof that an agent followed the instructions; preserve complete transcripts for independent acceptance.

## Optional executable runtime distribution (V2.4)

All seven installed skills include a single standard entry point `scripts/runtime.js` generated from selected canonical root `scripts/*.js` modules using `node scripts/build-skill-runtimes.js`. The installed skill is self-contained for its exported Node.js helpers; it does not require a repository clone, npm dependencies or another skill's installation. CI verifies deterministic generated bytes and loads each installed runtime in a copied Skills CLI payload. Canonical source stays in root `scripts/`, not independently maintained per-skill copies. Developer tests, security scanners, build tools and checkpoint file writers are not packaged as skill helpers. The older QA-only `continuity-runtime.js` and its separate builder were retired in V2.4 Phase 5; the canonical root modules and the unified skill runtime builder remain.

The runtime is optional: agent hosts without local execution follow the Markdown-only workflow. Skill discovery, native agent invocation and actual tool execution remain host-dependent. Generated helpers validate structured state and propose plans; they do not recognize image pixels, authenticate consent, authorize production or perform media generation. A successful installation test does not prove a model called the helper.

## Wire boundaries and validation qualification

**Current baseline.** The pinned Contracts npm package is 1.0.0. The Project Bible, snapshot and handoff copies are produced by [build-skill-contracts.js](../scripts/build-skill-contracts.js). The F03 audit showed that a benign unknown root field passed the Director project helper while canonical Ajv rejected the same object. Byte parity passed, so the gap was validator behavior. [project-contracts.js](../scripts/project-contracts.js) owns creative invariants, [director-authority.js](../scripts/director-authority.js) owns Director-side authority rules, and checkpoint/recovery envelopes own framing and integrity. Recorded or host-mediated creative approval does not grant tool, spending or publication permission. Agent enforces authorization if used for external execution.

**Target.** Audit each callable boundary in DI-01. Validate applicable public project, snapshot and handoff inputs and emitted documents against their supported pinned wire schema. Preserve creative checks for revision, scope, locks and prior approvals. Start with the snapshot boundary, then qualify remaining public boundaries. Distinguish parse, unsupported-version, wire, creative-invariant and integrity failures. Preserve original bytes, with a documented legacy read-only path where older inputs cannot pass a new boundary.

DI-02 compares generated Ajv and a bundled pinned validator using identical canonical fixtures and exact Contracts and validator pins. The Phase 02 generator produced code with helper imports; it did not qualify offline packaging. Measure helper dependency closure, extracted package bytes and runtime memory. Verify all seven isolated installed packages offline on Linux and Windows, with equivalent validation and portable behavior. Select generated validation only on passing evidence. Keep shared helper source under scripts/ and build standalone runtime copies with [build-skill-runtimes.js](../scripts/build-skill-runtimes.js). Generated runtime and schema copies are intentional distribution outputs; minimize future helper closure through qualified builds without breaking standalone use.

## Bounded context and scoped revisions

Load the skill instructions, phase and scope first. Resolve referenced shot IDs and active immutable revisions. Load relevant role material, locks and memory anchors, then retrieve detailed references on demand within a context budget. Preserve provenance and distinguish missing evidence from evidence of absence. Bind a proposed diff to exact base revision and affected IDs. Recheck scope and locks before commit; reject stale bases and preserve unaffected approved bytes and evidence. A replacement needs its own revision and review.

## Checkpoint and recovery

The current [reader](../scripts/checkpoint-file.js) checks a regular file through one descriptor and reads the whole payload. F09 tracks the missing read bound. Future work bounds bytes while reading, including file growth, and qualifies explicit limits and checked paths before parsing or expensive processing. Keep current framing and checksum behavior and preserve valid historical revisions. Qualify private same-directory staging, no-replace publication, interruption and recovery on supported filesystems before asserting atomicity or durability. Preserve originals and last valid revisions. Enumerate unsafe paths, corrupt or oversized inputs and known staging remnants; never recover by overwriting valid history. Recovery format changes require approved compatibility and migration evidence.

## Filmmaking acceptance

Narrative, visual direction, cinematography, sound, production planning and continuity review operate as portable creative workflows. Qualify AI-generated, live-action and hybrid planning and handoffs separately using concrete Contracts producers and consumers for profile-specific changes. Rendering and evidence of actual media require separate scope, rights and authorization. Creative quality needs independent creator and host review and is distinct from structural validation.
