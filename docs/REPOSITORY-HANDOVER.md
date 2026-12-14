# SHIORI repository handover handover

Local milestone record, 2026-12-08. repository handover prepares a reviewable repository; it performs no publication, Git write, new application module or backend implementation change. The owner selected the **written visual specification** because no approved repository handover prototype screenshot was available. No screenshot-match claim is made.

**Historical snapshot:** the dirty-tree counts, Java 21/bootstrap observations, local artwork availability and original validation below describe the original repository handover run. The owner subsequently committed and merged bf3dee2. Current branch-aware backend facts and committed-asset results are in [post-merge Acceptance](ACCEPTANCE.md#post-merge-documentation-reconciliation) and [the backend guide](../backend/README.md). Do not interpret the old snapshot as present backend source or current uncommitted state.

## Repository findings

| Area | Inspected state / consequence |
|---|---|
| Working tree | Branch `frontend`; before repository handover, 7 modified tracked entries, 3 deleted tracked `.jsx` entries and 111 untracked files. Completed frontend milestones were largely uncommitted. A 125-file non-secret baseline preserves provenance. |
| Frontend | Active TypeScript entry, strict compiler, feature/shared-component CSS architecture, 11 Bun test files, restricted development catalogue and protected account boundaries. No large reorganization is justified. |
| Backend | Java 21 / Boot 4.0.10 / Maven bootstrap only. Legacy MySQL/JPA properties have no matching driver/JPA dependency. No application controllers/services, migrations or tests found. Documented, not changed. |
| Dependency artifacts | Frontend Bun lock is current. Historical frontend npm lock differs, including Node types; retained for coordination. repository handover adds no dependency; concurrent root work added Neon config/env packages and a separate root npm lock, preserved unchanged. |
| GitHub | No existing `.github` workflow/template was present. Prior handbook board/automation/protection claims were not verified. Only a native PR template is added. |
| Attribution | authentication pointed to an absent notices file. repository handover adds an honest record, not missing licence evidence. Curated local posters remain active but redistribution rights are unresolved. |

## Cleanup ledger

| Operation | Evidence / reason |
|---|---|
| Remove one export from OnboardingPage | `MemberHomeBoundary` was the pre-member app guarded placeholder. Import/route/dynamic-import/test searches found no consumer; App routes now use AppShell. Only that trailing function/comment was removed. |
| Rewrite root README | Preserve final-year context, real team names, simulated-payment/no-streaming scope; replace outdated stack/feature claims with concise actual/target status. |
| Condense CONTRIBUTING | Preserve issue/branch/label/review/security guidance; remove stale imperative Git walkthroughs and unverified automation claims, clearly label proposals. |
| Files moved/renamed/consolidated | None. No existing file, dependency, asset, service adapter, fixture, preview route or fallback deleted. |
| Intentionally retained | Distinct onboarding/app cards and atmosphere hooks, integration interfaces, useful shader/artwork failure diagnostics, two scaffold markers, legacy lock and all four runtime-referenced curated images. |

Proposed only: coordinate legacy lock removal after team package-manager agreement, reconcile MySQL versus PostgreSQL in an authorized backend milestone, and optionally wire the documentation check into future CI. None is applied automatically.

## Documentation delivered

The product README uses an original cinematic SVG banner, seven locally hosted wrapping technology badges, native links/tables and a concise Mermaid flow. There are no remote/tracking assets, fake build badges or imported compiled reference/movie art. Generic/system fonts keep SVGs independent of remote fonts; GitHub cannot enforce application Poppins.

[The hub](README.md) assigns owners to product, architecture, design, API contracts, roadmap, decisions and acceptance. [The expandable map](REPOSITORY-MAP.md) links 99 important source/tool files, including two concurrently added root samples, plus configuration/docs/asset groups. [Setup](SETUP.md), [frontend](../frontend/README.md) and [backend](../backend/README.md) provide verified command/configuration boundaries. [Contributing](../CONTRIBUTING.md), the [PR template](../.github/PULL_REQUEST_TEMPLATE.md), [Changelog](../CHANGELOG.md), [notices](../frontend/THIRD_PARTY_NOTICES.md) and [AGENTS](../AGENTS.md) establish sustainable ownership without choosing team policies or a project licence.

repository handover adds only `docs:check` and `docs:test` to the root tooling. Concurrent changes subsequently added root Neon dependencies, `neon.ts`, `hello.ts`, a root npm lock and `.gitignore` entries; none was created, installed, executed or reverted by repository handover. The read-only TypeScript validator checks local links/headings, important-source inventory coverage, collapsible disclosure balance and owned SVG structure/safety. It contacts no network, writes no Git state and needs no dependency/framework. Negative fixtures keep its failure detection reviewable.

## Validation

| Check | Result and limit |
|---|---|
| Frontend typecheck / tests / build | **PASS:** `bun run typecheck`, `bun run test` (157 tests, 388 assertions, 11 files) and `bun run build` with an isolated scratch output directory. Existing size/directive warnings remain nonfatal. No backend build was run. |
| Documentation validator / fixtures | **PASS:** `bun run docs:check` covers 22 Markdown documents, 367 local links, 99 important sources and 8 SVGs; `bun run docs:test` passes 9 tests / 17 assertions. Independent-review findings added collision-safe heading IDs and single-root SVG fixtures; an additional guard rejects outside symlinks/private environment links before inspection. Counts are this recorded run, not frozen future expectations. |
| SVG assets | **PASS, standalone assets:** all 8 rendered with librsvg and were viewed; final banner at 1280/480 widths received independent written-brief review. Brand/tagline remain readable; fine editorial text is small at narrow widths. No GitHub/browser rendering claim. |
| Preservation | **PASS:** all 125 baseline paths remain; 4 baseline backend files and unrelated frontend source/assets/manifests match. Re-appending only the removed trailing export reproduces the original onboarding-page hash. Branch remains `frontend`, no staged files, HEAD unchanged. Concurrent ignore/root Neon changes are separated below. |
| Credential scan | No candidates found across inspected current text and 20 locally reachable commits / 42 unique historical text blobs. Placeholder-only frontend example confirmed; real local environment/dependency/build paths ignored. No real environment contents were read or deleted. |
| Browser evidence | **UNVERIFIED:** fresh Interceptor preflight exits 2, executable not on PATH. Standalone SVG review is not GitHub Markdown rendering. Owner-reported member app checking is retained separately; independent application compatibility/security/production evidence and Movie Preferences browser acceptance remain pending. |

The credential pattern scan excludes dependency locks/binary data and does not prove absence of every secret, cover inaccessible remote history or clear publication. No credential value is printed. Existing source uses server-only authorization and placeholder examples; no rotation finding was generated. Real local environment contents were not inspected, printed, modified or deleted. No secret-bearing filename was found in the locally reachable Git history path check.

## Publication blockers

| Track | Still required |
|---|---|
| Reference/artwork rights | Verify original authentication component licences/copyright, any actual glass/navigation reuse and curated poster rights; preserve transitive dependency/font/provider notices. The notices file is not clearance. |
| Team policy | Select project licence if desired; approve proposed workflow conventions. repository handover adds no licence or code-of-conduct policy. |
| Live services | Agree/connect real auth, preferences, profile/actions/logout and production catalogue; no functional backend contract was invented. |
| Runtime acceptance | Independent GitHub rendering and application browser/device/motion/accessibility/performance checks remain separate. Existing production build-size advisories remain. |

## Manual Git handover

Current branch is `frontend`. Everything remains in the local working tree. The existing three tracked `.jsx` deletions and prior app changes are preserved, not created by repository handover. Review the full tree carefully: most application files were already untracked, so Git's aggregate diff alone cannot attribute repository handover work.

Concurrent root Neon files/dependencies/lock and `.gitignore` additions appeared after the initial baseline. The owner explicitly confirmed **“Yes, preserve as separate ongoing work.”** Their declarations do not verify a deployment, database connection or authentication integration. No provisioning, auth migration or cloud action was run. repository handover adds 20 new files (including the root manifest's initial documentation scripts) and changes 12 baseline files; the concurrent work adds 3 other root files, edits that mixed manifest and changes `.gitignore`. Do not sweep these workstreams together automatically.

Suggested owner-only logical grouping:

1. Review the pre-existing frontend milestones and their TypeScript migration/dependency/assets/tests as their own application scope. Include the tiny obsolete-export cleanup where the untracked onboarding file is first committed, or separate it using an appropriate baseline.

2. Review repository handover presentation/docs together: README, original SVGs, hub/map/setup/area guides, notices, contribution/PR template, changelog, AGENTS and affected specifications.

3. Review root documentation tooling and fixtures with the map-maintenance rules. The new root manifest now mixes repository handover script entries with concurrent dependency declarations; coordinate its ownership/staged scope rather than committing the whole file blindly. No CI or deployment configuration is added.

Suggested repository documentation commit message: `docs: update repository guide and map`. This is a suggestion only: no file was staged, committed, pushed, merged, fetched or deployed, and no branch/remote/PR was created or changed.
