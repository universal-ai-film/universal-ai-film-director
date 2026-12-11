# Development and release governance

**Active workflow (owner decision, 2026-11-28):** GitHub Flow with `main` as the sole permanent integration branch for all versions. Historical engine research is preserved at `archive/v3-engine-research`; it is not an active branch. GitHub ruleset enforcement remains unverified.

## Branch and PR workflow

1. Create short-lived feature, fix, docs, test, chore or research branches from current main and target main.
2. Review complete diffs, CI, security, compatibility and approval gates. Merge only after explicit owner approval.
3. Delete temporary branches after verified merge. No automatic branch synchronization.
4. Releases require exact reviewed commits, release gates and separate explicit owner authorization. No production or spending authorization follows from a merge.

## Pre-PR planning and change review

Before implementing a nontrivial change, inspect the current code, relevant documentation, tests and branch rules. Prepare a concise plan identifying the objective and user benefit, expected files, behavior and documentation to preserve, risks, validation approach, and correct base/target branches.

For substantial, architectural, destructive or scope-changing work, present the plan to the owner and obtain approval before implementation. For small changes already explicitly authorized, keep planning proportionate and avoid another unnecessary approval round.

**Before opening a PR**, review the complete diff against the intended target branch and verify:

- Only changes relevant to the approved scope are present; no unrelated V3 work enters V2.x PRs.
- Existing useful behavior, skills, documentation, links and approvals are preserved or deliberately replaced with an explained equivalent.
- Relevant tests and documentation are updated, and compatibility, rights and security implications are considered.
- Actual validation results are reported accurately as passed, failed, blocked or not run; do not claim success before observing evidence.

Correct unexpected files, branch ancestry or accidental removals before creating the PR. In its description, summarize the objective, actual changed files, preservation decisions, test evidence, and outstanding limitations. If the scope changes materially during implementation, seek fresh approval. **Opening a PR never authorizes merging; the owner retains final merge approval.**

## Important release-state distinction

 `main` is the **integration/default branch** for all versions. Consult [ROADMAP.md](ROADMAP.md) for current milestone and acceptance status and [published releases](https://github.com/universal-ai-film/universal-ai-film-director/releases) for stable tags. The V2.3 limited release deferred independent acceptance by at least five unfamiliar users (NOT_RUN, not PASS); earlier V2.2 evidence limitations remain recorded. Do not rewrite `main` history or move published tags for documentation changes. Historical engine research must not be merged into main wholesale.

## Branch safety and repository settings

- Keep `main` as the default branch. Prefer PR-based changes, no force-pushes, and deletion protection for `main`.
- Verify the actual GitHub rulesets/branch protections and required checks before claiming enforcement; plan limitations may apply.
- GitHub's **Automatically delete head branches** setting is optional. Do not delete main; this document does not enable the setting.
- Historical branch cleanup on 2026-11-04 left `main`; the owner created develop on 2026-11-05 for V3; its history is archived before retirement. Create temporary branches for PRs and delete them after verified merge.
- Deleted historical branch refs must not be recreated as active plans. Merged PRs and existing tags remain separate historical references; do not assume unique unmerged commits were preserved.

## Evidence and approvals

[ROADMAP.md](ROADMAP.md) is the canonical product/version roadmap. [V2 release checklist](archive/releases/v2.0.0-checklist.md), CI, case studies and historical audits provide supporting evidence, not competing roadmaps.

Keep distinct approvals for code merges, version releases, creative decisions, account/provider access, paid execution and media publication. **Production GO remains HOLD** until separately authorized.

## Documentation scope and anti-proliferation rule

**Apply this rule only to operational/administrative documentation** (security and privacy audits, release readiness notes, one-off investigations, CI summaries, maintenance and process reports). **It does not restrict Agent Skills, `SKILL.md` files or their references, core architecture/design and technical specifications, schemas, tests, benchmark evidence, creative bibles, storyboards, or film case-study/source evidence.** Preserve the completeness and traceability those core assets require.

- **Update an existing canonical document first.** For version direction use `docs/ROADMAP.md`; for historical V2.0–V2.3 release evidence consult `docs/archive/releases/v2.0.0-checklist.md` (not an active release checklist); for security audit findings use `docs/security/v2-public-exposure-audit.md`; for media rights use `docs/security/v2-media-release-rights.md`. Avoid parallel living status reports.
- **New administrative docs require a demonstrated need:** legally/operationally distinct audience, a required handoff or independent lasting reference that cannot fit clearly in an existing document. Default to a concise section in the canonical file, or a PR description for temporary results.
- **Do not create one report per PR, scan, check, incident step or conversation.** Consolidate results by topic and replace superseded live summaries rather than appending repeating chronological narratives indefinitely. Keep important evidence references (PR/run links, scope, outcomes, unresolved gates) and retain Git history for change provenance.
- **Prefer actionable brevity:** current decision, evidence/source, unresolved risk, owner/next action. Archive or delete redundant administrative files only after checking inbound links and preserving required evidence; never delete core skill, test or creative artifacts under this rule.
- **No new permanent audit workflow or script solely to generate more documentation.** Use existing CI and GitHub evidence where practical; justify any lasting tooling independently.

During PR review, ask: *Can this administrative change update an existing canonical source instead of creating another document?* If yes, do that.


## Skills, wire pins and qualification

Use the [organization execution plan](https://github.com/universal-ai-film/.github/blob/main/EXECUTION-PLAN.md) for cross-product ordering. The [Director architecture](architecture.md) and [Contracts architecture](https://github.com/universal-ai-film/universal-ai-film-contracts/blob/main/docs/ARCHITECTURE.md) define their respective ownership.

Shared CommonJS helpers and generators live in scripts/. Change their source, then regenerate portable outputs with the existing generators where a future implementation PR requires it. Keep independent skill discovery metadata and verify all seven installed packages. The npm lock pins Contracts 1.0.0, whose schemas are copied by build-skill-contracts.js; do not hand-edit schema copies.

Current contributor checks:

```sh
npm ci --ignore-scripts
npm run verify:contracts
node scripts/build-skill-runtimes.js --check
node scripts/build-skill-contracts.js --check
npm test
node tests/validate_repo.js
node tests/package/validate-package.js
```

A locked install may need network or cache access. Offline qualification exercises extracted isolated packages without repo dependencies on Linux and Windows, including the supported CRLF checkout path. Package checks do not substitute for external host installation or independent creative evaluation. Record exact host/version, scope, transcripts and limitations; distinguish synthetic fixtures from independent filmmaker or inspected media evidence.

DI-02 cross-validator and isolated-package comparisons are future qualification work. Use identical pinned Contracts fixtures and account for executable helper dependencies and resource costs before selecting generated or bundled Ajv. Do not treat this future comparison as an available build command.
