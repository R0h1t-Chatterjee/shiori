# Roadmap

Baseline recorded 2026-12-08 from the supplied Development Workflow V2 and inspected checkout. This file owns sequencing, not detailed specifications or repeated audits.

| Milestone / track | Status | Gate / evidence |
|---|---|---|
| PROJECT SENTINEL | Dedicated frontend/backend source and isolated real authentication implemented; production/browser acceptance pending | Administrative IDs, mandatory TOTP, provisioning/recovery, role/session/CSRF boundaries and minimal Control Room; [operator/evidence guide](SENTINEL.md). No shared Neon/account/deployment action. Full administrative business dashboard remains future. |
| Public landing | Implementation and visual approval completed, as reported | Existing source includes hero/intro/nav/sections/Arena preview; no redesign or fresh full audit requested |
| PRISM Authentication V2 | Reported PASS for all 12 final manual checks | Acceptance report retained; current-checkout differences are recorded in [ACCEPTANCE](ACCEPTANCE.md), not silently considered resolved |
| Persistent repository knowledge | Completed 2026-12-08 | Eight requested guides; 17 focused documentation checks passed, 78 local links resolved and 42 source/dependency fingerprints preserved |
| Backend foundation | Implemented; isolated local persistence verified | Current Java 25 / Boot 4.2.0 source, PostgreSQL/JPA/Flyway and preserved V1–V5. Neon and deployment not accessed. |
| Member authentication R03–R05 | Implemented and isolated HTTP verified; browser/prod acceptance pending | Registration, email/password login, CSRF/session/logout, current account-status checks and configured React adapter; [current contracts](API-CONTRACTS.md#current-member-authentication-contract-local-integration-2026-12-14) and [evidence](ACCEPTANCE.md#member-authentication-r03-r05). Historical browser 403 remains unresolved. |
| Member onboarding persistence | Deferred | Auth session routes from database `onboardingComplete`; this milestone does not add the preference backend required to complete/save onboarding. |
| Component licensing | Pending/unverified | Obtain exact reference-component provenance, licenses and required notices before distribution |
| Cinema DNA onboarding | Frontend implemented; three live catalogue transport probes pass; browser acceptance unverified | Four acts and isolated DEV preview; live genres/search/India providers return HTTP 200. Browser checks, other API operations and production integration remain separate in [ACCEPTANCE](ACCEPTANCE.md). |
| AURA V3 shell/Home | Frontend implemented; owner-reported visual checking; independent browser verification pending | The ATLAS request reports owner checking. Prior 157 automated checks passed; no cross-browser/security/production clearance follows. [AURA handover](AURA-V3.md) retains original evidence. |
| SHIORI ATLAS | Implemented and owner-merged at bf3dee2; GitHub browser rendering unverified | Original 157 frontend / 9 docs tests, typecheck/build, 99-source map and SVG evidence remain historical. [ATLAS handover](ATLAS.md) preserves that scope; the post-merge row records current reconciliation. |
| PROJECT ECLIPSE | Source implemented; 172 frontend tests, typecheck/build and docs checks pass; browser acceptance deferred | Darker intro, primary helical gallery/static fallback, retained glass alternative, DEV dither and PRISM V3 matte refactor. Backend contracts unchanged. [Evidence and limits](ECLIPSE.md) record fresh checks independently of earlier approvals. |
| ECLIPSE R02 · Phantom × Waterline | Source implemented; 200 frontend tests/typecheck/build pass; rendered reference acceptance unverified | Supplied-source DOM gallery and public water navigation replace the provisional hero/nav. Auth/DNA/AURA/backend preserved; [reference ledger and differences](ECLIPSE-R02.md) distinguish source evidence from browser fidelity. |
| ECLIPSE R03 · PRISM motion/captions | Source corrections implemented; 207 tests/typecheck/build pass; owner visual acceptance pending | Focused auth sizing/disclosure/motion and cinematic caption corrections; [evidence and reproduction protocol](ECLIPSE-R03.md). No Waterline, gallery physics, backend or SENTINEL change. |
| ATLAS post-merge reconciliation | Documentation reconciliation after owner merge bf3dee2 | Original ATLAS evidence retained; current backend guide/map distinguish separate branch source. Main removal rationale unconfirmed. Owner reports 157 tests/typecheck/build passing; fresh docs checks recorded in [Acceptance](ACCEPTANCE.md#post-merge-documentation-reconciliation). |
| Full Discover/Arena/Social/Planner/Library | Future; module boundaries only | AURA foundation must be accepted before full modules; coordinate contracts, product rules and interaction specifications |
| Membership/subscription presentation | Deferred | Plans, prices and feature limits are unspecified; preserve simulated-payment academic boundary |
| Broader production verification | Pending | Independent browser/device/accessibility/performance and deployment/security verification with explicit evidence |

## Milestone workflow

Read [AGENTS](../AGENTS.md) and relevant guides, inspect affected code, implement directly inside the authorized scope, run focused checks, resolve errors, update owning documents and return a concise handover. New frontend work no longer requires manual full-file copy-paste. Git publishing, destructive operations and backend changes retain their approval boundaries.

Record source completion, reported/browser acceptance, backend integration, licensing and production readiness independently. Prior approval is preserved; a discrepancy in the current checkout is not permission to redesign or re-run the entire prior milestone. [DECISIONS](DECISIONS.md) owns genuinely unresolved choices.
