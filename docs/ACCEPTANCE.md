# Acceptance and evidence

## Backend editor diagnostics (2026-12-11)

The owner supplied 25 warning diagnostics covering five backend files. The unused
`List` import was reported by two editor providers. Five package-private Spring
bean factories were flagged as unused, four null-flow warnings concerned
`current`/`login`, one mapper row-number parameter was unused, eight custom
properties lacked metadata, four Spring property names were deprecated, and one
test import was unused.

Removed both unused imports, made Spring bean factory entry points public, added
explicit null guards while retaining generic credential failures, and used an
unnamed Java 25 lambda parameter for the unused row index. Added manually authored
`META-INF/spring-configuration-metadata.json` for the eight custom properties with
no secret defaults or new dependencies. Updated the profile to the forwarded-header
and error-property replacements confirmed in the installed Spring Boot 4.2.0
metadata. Member contracts, SQL/migrations, frontend source and dependency manifests
were preserved.

| Check | Actual evidence / limitation |
|---|---|
| Before correction | Fresh `mvn -B -o clean verify` compiled 27 main/four test sources; seven tests passed and 24 explicitly gated database tests skipped. The supplied diagnostics were editor warnings, not compiler failures. |
| Regression reproduction | Three new configuration tests failed before the configuration changes: forwarded-header strategy was not bound to the current property, current error settings were unbound, and custom metadata was absent. All three passed after correction. |
| Complete backend verification | `mvn -B -o clean verify` with explicit disposable-loopback JDBC/acknowledgement properties PASS: 34 tests, zero failures/errors/skips. Java 25.0.5.1, Maven 3.9.11, Bun 1.4.5 and a new PostgreSQL 17 container were used. Includes the actual TypeScript adapter → Spring HTTP → database probe and the existing account/MFA/session/authorization/concurrency regressions. |
| Packaged resources | Application JAR contains the eight-property configuration metadata and exactly V1 users, V2 onboarding and V3 admin security migrations. |
| Follow-up QR catch hint | Replaced the QR helper's broad `Exception` catch with explicit ZXing `WriterException` and `RuntimeException` handling, preserving the generic message without exposing encoder/authenticator details. A fresh disposable-PostgreSQL `mvn -B -o clean verify` passed all 34 tests with zero failures/errors/skips, including QR decoding and the real TypeScript HTTP probe. |
| Documentation | Validation on a tracked-files-only snapshot reports the same nine pre-existing issues: 34 documents, 560 local links, 165 important sources and 10 SVG assets. The new metadata and test are mapped. `git diff --check` passed; no validator change was made. |
| Cleanup / limits | The task's disposable container was stopped and its automatic removal verified. No shared database, account, deployment or Git write was performed. Maven/Mockito still emit existing JVM deprecation/dynamic-agent warnings. The live editor Problems counter was not directly inspected; an editor refresh may be needed to replace cached diagnostics. |

This adds fresh isolated backend evidence without replacing earlier records or
claiming production deployment or complete browser acceptance.

## Frontend build baseline (2026-12-11)

Fresh checks in the current `78eef02` checkout restored the incomplete local
frontend dependency installation with Bun 1.4.5 and
`bun install --frozen-lockfile`. The toolchain used Bun 1.4.5 and Node 24.22.2. The
frontend manifest, Bun lockfile and application/backend source were preserved.
This records the existing frontend build; it does not complete member integration
or the remaining application modules.

| Check | Actual evidence / limitation |
|---|---|
| TypeScript | `bun --no-env-file run typecheck` PASS; no diagnostics. |
| Frontend tests | `bun --no-env-file run test` PASS: 225 tests across 20 files, 7,373 assertions, zero failures. The separately Java-invoked HTTP probe was not run. |
| Production build | `bun --no-env-file run build` PASS: Vite 7.3.8 transformed 261 modules and generated `frontend/dist/`. React Router's ignored `use client` directive is a nonfatal bundler warning. |
| Documentation fixtures | `bun --no-env-file run docs:test` PASS: 9 tests, 17 assertions. |
| Documentation validation | `bun --no-env-file run docs:check` on a tracked-files-only snapshot reports the same nine existing missing-path/anchor/source-map issues: 34 documents, 556 local links, 164 important sources and 10 SVG assets. Private ignored Markdown was excluded from this check. No validator change or unrelated documentation repair was made. |
| Chromium smoke check | Built landing renders with its unavailable-artwork fallback. At 1440×900 and 390×844, direct `/login` opens the native dialog with its password field, stays within the viewport and has no document horizontal overflow. `/app/home` redirects to `/login` without a configured member session; production `/dev/app/home` renders Not Found. No uncaught JavaScript errors occurred during these route checks. |
| Browser limitations | The browser requested an absent favicon and received HTTP 404. Production catalogue/member adapters remain unconfigured. No real authentication, backend/database request, graphics parity, animation smoothness, full keyboard/screen-reader flow or alternate-engine/device acceptance was established. |

Automatic Bun environment-file loading was disabled for verification scripts;
the tests use isolated fixtures. The local preview is not a deployment. Generated
dependencies/build output are not source changes, and no Git write or backend
operation was performed.

## Flyway duplicate-version correction (2026-12-11)

The supplied Render log reports two V2 migrations in the packaged application.
The administrator migration is now `V3__SentinelRealm.sql`; byte comparison confirms its SQL is
unchanged, and Git comparison confirms V1 and onboarding V2 are unchanged.
The offline classpath migration-version test reproduced the duplicate before the
rename and passed afterward. `mvn clean verify` passed (7 tests passed, 24
explicit PostgreSQL tests skipped); the packaged JAR contains only V1, V2 and V3.

An additional disposable, loopback-only PostgreSQL 17 integration run applied all
three migrations successfully (Flyway history versions 1, 2 and 3 each successful).
Of 31 tests, 30 passed and one errored because its TypeScript-adapter subprocess
requires the unavailable Bun executable. This is not a full integration-suite pass.
Neon, shared account data and production deployment were not accessed or verified.

The documentation validator was invoked with Node because Bun is unavailable:
32 documents, 481 links, 164 sources and 10 SVGs; it reports nine existing missing
links/anchors and source-map entries outside this correction. No validator change
or unrelated documentation repair was made. `git diff --check` passed.

## Admin security implementation

Evidence collected 2026-12-11 IST. [admin security operating/security handover](ADMIN-SECURITY.md) owns the exact contracts, source inventory, configuration/provisioning/recovery procedures and threat model. This is an approved full-stack security milestone, not reopening landing/frontend updates visual design.

| Check | Actual evidence / limitation |
|---|---|
| Frontend | JavaScript source restored after a caught formatter-output incident; typecheck, 225 tests / 7,373 assertions / zero failures, and production build PASS. Includes existing 207 tests unchanged plus dedicated transport/current-component security fixtures. |
| Backend | Java25 / Boot4.2 / Security7.2; clean compile PASS. Complete explicitly isolated suite: 29 tests, zero failures/errors/skips, including RFC vectors, AES-GCM, IDs/collisions, PostgreSQL races, role/CSRF/idle/absolute/session/recovery/final-admin and independent password/MFA-recency guards. |
| Actual integration | Real TypeScript adapter → actual Spring HTTP server → disposable PostgreSQL enrollment/password/MFA/session/logout PASS. Positive MockMvc XOR-CSRF/cookie rotation and member-realm denial PASS. No fake production adapter/session. |
| Persistence/migration | PostgreSQL18.7 disposable loopback only: V1+V2 apply/validate and C-collation case/unique/constraint checks PASS. Historical V1 unchanged. No shared Neon/private record access, migration or account provisioning. Generated fixture identities are test-only. |
| QR/password cost | Local QR matrix decodes to the standard authenticator URI. Final configured cost12 probe: enrollment301.2ms/login235.8ms means over3samples, including local DB/QR. Production sizing/real authenticator scan unverified. |
| Independent review | Passive polling previously refreshed idle; cross-identity UI retained secrets. Both corrected/re-probed with regressions. No remaining concrete hole found in the focused review; not a comprehensive production security clearance. |
| Preservation | Final 159-path non-secret baseline has no missing files; existing modifications limited to five authorized frontend integration/style/config files, frontend README, backend POM and backend README. Member source/security/V1, poster gallery/landing navigation/member app/Movie Preferences and dependencies/locks otherwise match. |
| Browser / production | UNVERIFIED: Interceptor preflight exits2, executable absent. No rendered screenshot/scroll/keyboard/autofill/mobile/engine evidence or production TLS/proxy/key-custody/audit-policy acceptance. |
| Documentation / cleanup | docs:check PASS: 33 documents / 521 links / 161 sources / 8 SVGs. docs:test PASS: 9 tests / 17 assertions; git diff --check PASS. Validator unchanged; backend example placeholder-only; production preview isolation probe PASS. Final clean compile copies the upstream ZXing Apache-2.0 text into application resources. Disposable test container stopped and removal verified; branch/HEAD/index unchanged. No Git write/deployment. |

Source and isolated functional authentication are implemented. Shared deployment configuration, migration/provisioning approval, staff identity review and final visual acceptance remain separate; no production-ready claim.

## Frontend update R03: authentication motion and poster gallery captions

Evidence collected 2026-12-11 IST; [focused report](AUTH-CAPTION-UPDATES.md) owns root causes, motion, changed files, performance and reproduction protocol. Both annotated owner screenshots were found as PNG equivalents and viewed; no new browser screenshot is claimed.

| Check | Evidence / limitation |
|---|---|
| Source corrections | Compact matte forms, progressive email/phone region disclosure, one existing dialog scroll owner, bounded size motion and wrapped non-scrolling caption previews with measured Read more. Validation/session/QR boundaries unchanged. |
| Automated | TypeScript/build PASS; 207 frontend tests / 7,303 assertions / zero failures across 18 files. Resize/disclosure/runtime-motion-hook, long metadata and early Read more preserving tilt regressions pass. Geometry doubles do not prove browser dimensions. |
| Independent review | Early expansion cancelled focus readiness; dedicated typing timers and replay/regression now pass. Wrapped-title access uses actual width/height. No remaining concrete source defect found in focused review. |
| Preservation | 177-path non-secret baseline: 7 existing source files and 2 tests changed, no missing files; landing navigation/gallery physics, auth contracts/validation/QR, member app/Movie Preferences/backend/dependencies unchanged. No Git writes. |
| Browser / final visual acceptance | UNVERIFIED at all six sizes. Interceptor missing; permitted CUA fallback reports browser host unavailable. No fresh scroll measurements, before/after captures, native-keyboard/select/zoom or frame-time proof. Owner final visual acceptance pending. |
| Documentation | docs:check PASS: 31 docs / 470 links / 142 sources / 8 SVGs. docs:test PASS: 9 tests / 17 assertions; git diff --check PASS. Validator unchanged. |

This supersedes only R01/R02 auth sizing/motion and focused-caption presentation. Historical evidence and backend/licensing/device gaps remain separate.

## Frontend update R02: poster gallery and landing navigation

The owner-supplied poster gallery ZIP/source and subsequently pasted full landing navigation source were read before adaptation. Both exact component listings identify MIT; attribution/permission notices ship with the build. The new public gallery/navigation replace R01's provisional spiral/plain section links, while earlier auth/onboarding/application evidence remains historical and preserved.

| Check | Evidence / limitation |
|---|---|
| Source/physics | Supplied desktop constants, poster gallery arc/focus/typewriter and landing navigation SDF/springs/optics adopted; responsive/pooling/time/lifecycle/semantic adaptations are recorded in [R02](POSTER-GALLERY-NAVIGATION.md). |
| Automated | Fresh frontend typecheck/tests/build pass; 200 tests / 7,237 assertions / zero failures. New DOM/clock/GL/hook fixtures do not establish browser behavior. |
| Documentation / build isolation | Root docs:check passes 30 docs / 447 links / 139 sources / 8 SVGs; docs:test passes 9 tests / 17 assertions. DEV baseline/legacy graphics/proxy/credential-name/audio markers absent from compiled JS; attribution notice ships. |
| Review corrections | Keyed cell ownership plus keyboard stabilization prevent focused-label recycling; focus perspective is scoped to the gallery. Runtime suspension/cleanup and StrictMode/context-loss fixtures pass. |
| Preservation | 176-path pre-revision fingerprint comparison reports no missing files or protected changes. Authentication/Movie Preferences/member app/backend/dependencies match; no Git write, deployment or admin security implementation. |
| Browser / exact fidelity | UNVERIFIED: missing Interceptor, no screenshots, frame-timing captures, browser-engine or requested six-size acceptance. CSS detection is not refraction proof. |
| Publication | MIT-listed source notices retained; TMDB/artwork rights, older reference provenance and production integration remain separate obligations. No production-readiness claim. |

Evidence snapshot: 2026-12-08. This document separates implementation facts, approved intent, reported acceptance and unverified behavior. It does not repeat the earlier 81-requirement audit.

## Frontend presentation update evidence (2026-12-10)

The owner-approved authentication V3 matte refactor supersedes V2 decorative optics; earlier acceptance/discrepancies below remain historical. Current source has darker splash panels, primary lazy helical gallery/static fallbacks, retained glass alternative, DEV-only dither and content-driven matte auth. See [frontend updates](FRONTEND-UPDATES.md) for reference inspection, measured bundles and limitations.

| Evidence | Status / scope |
|---|---|
| TypeScript / tests / build | PASS: fresh `bun run typecheck`, `bun run test` (172 tests, 6,062 assertions, zero failures), `bun run build` |
| Existing catalogue transport | PASS: development popular catalogue returns HTTP 200, 20 results and poster paths. No browser or artwork-rights claim. |
| Regression/source checks | Independent review found and corrected glass observer mount, DEV auth reopen/password fallback and canvas-readiness issues. Current-source handler tests cover glass mount, reopening, QR fallback and interrupted transitions; no browser pass inferred. |
| Backend / contracts / dependencies | Preserved: integration checkout contains owner-merged backend source; no backend implementation, auth service/types/validation, production QR authority, catalogue transport or dependency changes. |
| Production isolation / performance | DEV laboratory/route/dither controls and proxy/credential variable names absent from compiled JS. Entry chunk 610.15 → 265.31 kB; all-JS totals 1,634.68 → 1,639.42 kB raw. member app static import closure excludes landing/Three/R3F. Existing large graphics chunk warning remains; GPU/device timing unverified. |
| Browser acceptance | DEFERRED-VERIFY: Interceptor executable absent, preflight exit 2. No captures at requested six sizes; visual quality, focus/zoom/keyboard/virtual-keyboard/dropdown/QR-motion/GPU acceptance remains unverified. |
| Licensing / real authentication | Pending independently of source checks; no production session or new licence clearance claimed. |

No commits, deployment, backend restoration or database operation was performed. Documentation checks pass: 29 documents, 411 local links, 123 important-source entries and 8 SVGs; validator tests pass 9 tests/17 assertions. These counts describe this final documentation inventory, not historical snapshots below.

## Status vocabulary

| Label | Meaning |
|---|---|
| PASS, source-confirmed | The named inspection or executable check passed in the inspected checkout; not a browser/backend claim |
| Reported PASS | Acceptance reported by the project owner; retain scope and provenance without inventing logs or screenshots |
| Approved specification | Required intent; implementation is not implied |
| FAIL / discrepancy | A specific check failed or source contradicts the claimed state |
| Pending / UNVERIFIED | Evidence or implementation is missing; never counted as a pass |

## Established milestone record

| Track | Recorded status | Evidence and limits |
|---|---|---|
| Public landing | Implementation and visual approval completed, as reported | Development Workflow V2 states completion; matching landing modules exist. No new browser audit performed here. |
| authentication manual acceptance | Reported PASS, all 12 final manual checks | Development Workflow V2 reports animations, validation, QR interfaces, administrator portal, accessibility, responsiveness and final build. Exact 12-item checklist, capture set and accepted source revision were not supplied with this report; do not fabricate them. |
| Current authentication source parity | Discrepancy; reconciliation pending | Concrete checkout markers below differ from the approved correction direction. Reported acceptance is retained, not recast as fresh verification of this checkout. |
| Operational authentication at 2026-12-08 bootstrap | Historical pending snapshot; superseded by the member integration described below | Adapter absence and the separate-branch observation applied only to that dated checkout. The current local integration branch configures the Spring adapter before render; browser authentication must still be verified independently. |
| Browser behavior | Reported manual acceptance retained; independent current-checkout verification UNVERIFIED | No new motion, focus, screen-reader, mobile-keyboard or cross-browser evidence gathered for this docs task. |
| Component licensing | Pending / UNVERIFIED | repository handover adds the previously missing [notices record](../frontend/THIRD_PARTY_NOTICES.md); it does not verify AuthGlass's asserted MIT adaptation or provide missing original licence evidence. |
| Production readiness | Pending / UNVERIFIED | No production service, deployment, security, load or full device verification in this milestone. |

## Focused checkout discrepancies

These findings came from limited source checks during the documentation bootstrap, not a reopened full audit. That task changed no authentication code; Movie Preferences subsequently changes only the member destination selection, not authentication's forms or optics.

| Approved direction | Source found on 2026-12-08 |
|---|---|
| Approximately 600–700ms mode transition | [AuthDialog.tsx](../frontend/src/features/auth/AuthDialog.tsx) uses 1020ms completion; [auth.css](../frontend/src/styles/auth.css) uses 1020ms fragment/flare/ripple animations |
| Remember me preference | [AuthForm.tsx](../frontend/src/features/auth/AuthForm.tsx) shows identifier copy instead; [auth.types.ts](../frontend/src/features/auth/auth.types.ts) has no persistence-preference field |
| Distinct awaiting phone approval | QrStatus currently has waiting/scanned/confirmed/expired only; see [API-CONTRACTS](API-CONTRACTS.md) |
| Admin dashboard administrator heading | AuthDialog currently says Administrator access. |

Locate the accepted authentication version or authorize a focused source reconciliation before asserting parity. A documentation task or Movie Preferences implementation is not permission to apply an older correction bundle or redesign authentication.

## Documentation bootstrap checks (historical milestone)

| Criterion | Result / probe |
|---|---|
| Eight requested guides exist and have distinct ownership | PASS: 8/8 exist, have titles/useful content and remain below 100 lines each |
| Local Markdown links resolve to repository files | PASS: all 78 local links across the guides and three existing documents resolve |
| Approved rules, pending decisions and evidence provenance are retained | PASS: focused coverage assertions include product, design, Arena rules, unresolved policies and source/report separation; 17 documentation checks passed overall |
| Existing useful documentation remains intact with conflict notices | PASS: all three existing documents match their original content after removing only the newly inserted context notice |
| Application source, backend and dependency files are unchanged | PASS: 42 before/after SHA-256 fingerprints match; source-file inventory is unchanged |
| Frontend type check / build / validation suite | Not run for this documentation-only milestone; no fresh application-test pass claimed |

These are the prior bootstrap's deterministic documentation checks, not renewed product/browser acceptance. That bootstrap performed no Git command, dependency installation, backend edit, application redesign or onboarding implementation.

## Movie Preferences: Milestone 03 evidence

Implemented on 2026-12-08 against the supplied four-act specification. **Frontend source implementation and three live catalogue transport probes pass; browser acceptance remains UNVERIFIED.** No production authentication/catalogue/preference adapter is configured by this milestone.

| Requirement / check | Result and limit |
|---|---|
| Four acts, optional tour/favourites/habits and deterministic reveal | Implemented; preference/navigation and static React markup checks pass. Static rendering does not prove visual quality or actual keyboard interaction. |
| Retained selections, skip, isolated preview resume and honest write failures | Focused model/storage/service tests pass. Account persistence remains an injected, unconnected boundary. |
| Member/admin routing and completion safeguards | Tests prove fresh member confirmation, completed-member/admin bypass, no anonymous navigation, identity rechecks and serialized save/complete ordering under explicit fixtures. Real server behavior remains unverified. |
| TypeScript | PASS: frontend, catalogue middleware and Vite configuration type-check. A development-only @types/node package resolved missing Node declarations. |
| Production build | PASS with lazy onboarding chunk; existing large landing/3D chunk advisories and React Router directive warning are nonfatal. |
| Focused automated suite | 87 tests passed across five files, covering preferences, catalogue mapping/failures, proxy restrictions, static markup and persistence/routing races. Fixtures are isolated tests, not live TMDB responses or real sessions. |
| Independent security review | Two reproduced races were corrected and independently re-probed: session switch during load/save, and aborted older save overwriting completion. Backend still must enforce authoritative ordering/version protection. |
| Development runtime transport | On port 5178, app-shell requests and official logo return 200; unconfigured catalogue returns 503; forbidden query parameters return 400; POST returns 405; direct dev-server source access returns 403. HTTP delivery is not browser/SPA-flow verification. |
| Production isolation / credential protection | Eleven focused boundary checks pass, including admin security absence from generated client assets, absence of dev route/proxy/preview storage in production, empty env example and ignored local-env pattern. No real key was printed or embedded. |
| Existing work preservation | A 27-file baseline detects no unexpected authentication, landing or backend changes. Reconstruction confirms auth service changes only approved member destinations and GlassPanels only extracts the existing pixel bucket sampler; optical conversion/shaders remain unchanged. |
| Pointer/hover/selection/tour/progress/reveal/completion animation | Implemented in CSS/SVG/React; rendered motion and interaction quality remain UNVERIFIED. No new Three.js scene or runtime/animation dependency. |
| Mobile, keyboard, reduced motion and overflow | Responsive, semantic, focus and motion alternatives implemented; actual browser/device/screen-reader behavior UNVERIFIED because Interceptor preflight reports no executable. |
| Live genres/search/provider data | PASS at the API transport boundary on 2026-12-08 after the locally configured token was corrected and Vite restarted: genre list HTTP 200/19 records, Arrival search HTTP 200/20 records, India provider list HTTP 200/90 records; all expected response arrays present. No token value was inspected or printed. Browser search interaction, poster rendering and other upstream operations are not verified by these three probes. |
| TMDB attribution | Required notice and official unmodified logo are included in Credits; logo was downloaded from the official attribution page and viewed as a rasterized asset. Intended-use licensing/artwork obligations and existing authentication component licensing remain separate pending items. |

Source/file groups changed: `src/features/onboarding/`, `src/pages/onboarding/`, `src/services/movieCatalog/`, `src/utils/artworkColor.ts`, `src/styles/onboarding.css`, `dev/tmdbProxy.ts`, `vite.config.ts`, `.env.example`, `tests/`, App routing, the two scoped existing source changes above, package/lock/typecheck configuration and the owning project docs/ISA. No backend source or Git operation was involved. Run from `frontend/`: `bun run test`, `bun run typecheck`, `bun run build`. Preview path: `/dev/onboarding` on the development Vite origin, not a deployed public URL.

Before production, agree and connect AuthAdapter, OnboardingPreferenceAdapter and the Spring Boot-backed MovieCatalogAdapter; verify ownership, persistence, monotonic completion, retries/unknown write outcomes, real identity transitions and host SPA rewrites. At the Movie Preferences milestone `/app/home` was a guarded handoff; member app subsequently replaces that notice within its approved scope.

## Member app shell and Home: milestone evidence

See [the focused handover](MEMBER-AREA.md) for implementation inventory, automated probes, independently reproduced reliability corrections, live catalogue transport evidence and browser/performance limitations. Browser acceptance is deferred: Interceptor preflight exits 2 because its executable is not on PATH. No source/static/unit-test result is described as optical, keyboard, motion or device acceptance. Backend integration, licensing and production readiness remain separate.

## Repository documentation milestone

repository handover follows the owner-selected written visual specification. The [handover](REPOSITORY-HANDOVER.md) records current read-only inspection, one unused-export cleanup, preservation of the dirty tree/backend and the independent documentation/standalone-SVG review. Fresh frontend typecheck/build pass; all 157 frontend tests and 9 documentation-validator fixtures pass. Documentation validation checks 22 documents, 367 relative links, 99 important source/tool paths and 8 owned SVGs in the recorded run.

The owner reported member app visual checking in the repository handover request; this is **reported acceptance**, not independent browser/device/security/production proof. Movie Preferences's earlier pending browser checks remain pending. repository handover's standalone assets were rendered/viewed; actual GitHub/browser rendering is UNVERIFIED because the Interceptor preflight reports no executable. Reference-component/poster rights and production services remain separate blockers. Concurrent root Neon work is preserved under explicit owner instruction and is not an repository handover implementation or integration claim.

## Post-merge documentation reconciliation

Snapshot: merged frontend **bf3dee2**, separate local remote-tracking **origin/backend 1f16fe8**. Main-line **08a9949** removes backend implementation; the reason is unconfirmed. Read-only POM/source inspection verifies branch Java **25**, Boot **4.2.0**, PostgreSQL/JPA/Flyway and registration/session-auth foundations. No source was restored, backend run or production integration claimed. [The branch guide](../backend/README.md) records observed interfaces and gaps.

Owner-reported post-merge validation is retained as **157 frontend tests, zero failures; TypeScript/build PASS**. This task does not rerun that application audit. Fresh **docs:check PASS** covers 28 Markdown documents, 365 local links, 97 local important sources and 8 SVG assets; **docs:test PASS** is 9 tests / 17 assertions. The nine original missing-path errors are resolved. Tracked-file hashes confirm frontend application source, validation scripts, manifests/locks and backend implementation state are unchanged; only Markdown and the Java documentation badge changed. Git refs/index remain unchanged. No source was restored, staged or committed.

| Committed repository item at bf3dee2 | Evidence / limitation |
|---|---|
| frontend/bun.lock | PRESENT, verified in HEAD tree/blob; current Bun lockfile is committed |
| frontend/.env.example | PRESENT; only TMDB_API_KEY with empty value. Values were not printed; real local environment files were not inspected. |
| TMDB credit logo | PRESENT under frontend/public/credits, with existing notices; not general artwork-rights clearance |
| Four curated movie images | ABSENT from committed public assets despite metadata references; local ignored copies do not establish reproducibility or rights |
| Missing-artwork / GPU fallback source | PRESENT: GlassPanels keeps artwork mix at zero on failed load, HeroFallback plus hero-scene.css supplies a static background, onboarding Poster and app MovieCard render placeholders on image failure |
| Fallback browser behavior / permitted artwork | Runtime appearance not retested; no permission-cleared curated image set established. Resolve assets/rights or accept the fallback experience explicitly before publication. |

Samriddha Dey is included from incoming commit 2f0eb86. Original repository handover, authentication, Movie Preferences and member app evidence is preserved with its original scope. Backend contracts/runtime acceptance, licensing, main-removal rationale and independent browser/device verification remain open.

## Evidence required for future implementation completion

For a frontend code milestone, record actual commands/results for `bun run typecheck`, `bun run build` and focused assertions against repository source. `bun run test` discovers the current suite in frontend/tests, now eleven files. Scope previous results by milestone/version; a scratch proposal passing tests does not prove that applied source passed.

For visual/interaction work, separately record browser, viewport, motion-preference, keyboard/focus, error/loading, overflow and tall/mobile-keyboard checks and any available captures. A build or CSS keyframe is insufficient. For live authentication/domain work, add server-side identity/authorization, recovery, real QR approval and authoritative transition tests. Track licensing independently.

## Plain naming and administrator dashboard (2026-12-13 IST)

Source and documentation use ordinary names for current folders, components, routes, CSS selectors, Java packages and test files. The former project labels are listed in [Naming](NAMING.md). The Super Admin dashboard is under `frontend/src/features/admin/`; it has overview, administrator invitation, security and audit sections, with activity counts drawn from server audit events. The backend does not list existing administrator accounts, and the UI reports that gap instead of inventing rows or analytics.

The existing Super Admin/Moderator sign-in choices and forms were left unchanged. The dashboard uses the SHIORI dark, gray, amber and cyan colors. Historical migration/table identifiers, legacy configuration aliases and the saved development preference key remain unchanged for compatibility; no database schema was renamed.

Checks for this naming cleanup: `bun run docs:check` PASS (36 documents, 634 local links, 169 inventoried sources, 10 SVG assets); `bun run typecheck` PASS; `bun run build` PASS (Vite 7.3.8, 264 modules). The build reports React Router's existing ignored `use client` directive as a nonfatal bundler warning. No test suite was run. Browser appearance, responsive layout, motion and keyboard behavior remain UNVERIFIED until checked in the running application.

## Feature terminology standardization (2026-12-14 IST)

Updated current frontend labels and active product/engineering documentation to the approved vocabulary in [Naming](NAMING.md). Source checks found no former feature names in rendered frontend copy; two remaining test matches intentionally assert that old labels do not render. Other retained matches are the mapping itself, compatibility identifiers, exact third-party attribution and dated milestone evidence. Component names, filenames, selectors, routes, API contracts, storage keys, packages and schema were preserved by this terminology pass. No visual design, authentication/security behavior or product rules were changed. Browser appearance and interaction acceptance remain UNVERIFIED.

| Check | Actual result / limitation |
|---|---|
| `bun --no-env-file run typecheck` in `frontend/` | PASS; no TypeScript diagnostics. |
| `bun --no-env-file run test` in `frontend/` | FAIL: 192 pass, 25 fail and one module error across 20 files / 6,214 assertions. Failures outside the terminology edits: 24 attempts to assign read-only `globalThis` properties, one `AdminDashboard is not defined` in a lifecycle harness, and one stale `navigation` import. The changed terminology assertions for navigation/utility names, Cinema Arena names, User Preferences and Administrator Authentication passed. No test was weakened or unrelated functionality changed. |
| `bun --no-env-file run build` in `frontend/` | PASS; Vite 7.3.8 built 264 modules. React Router's ignored `use client` directive remains a nonfatal warning. |
| `bun --no-env-file run docs:check` at repository root | PASS: 36 documents, 638 local links, 169 inventoried sources and 10 SVG assets. |
| `bun --no-env-file run docs:test` at repository root | PASS: 9 tests, 17 assertions. |
| `git diff --check` | PASS. No staging, commit, push, merge or branch change was performed. |

## Frontend/admin merge integration (2026-12-14 IST)

This merge joins the existing member auth backend to the frontend/Admin naming update. Member registration, login, server session, CSRF, logout, terms behavior and V1–V5 remain unchanged. The administrator interface now has one `frontend/src/features/admin/` implementation; member QR login remains retired while administrator TOTP enrollment QR remains. Login returns 204, and test/profile configuration uses the current `shiori.admin.*` property names.

| Check | Evidence / limitation |
|---|---|
| Backend regression | `mvn -B -o -f backend/pom.xml clean test` with explicitly named disposable loopback PostgreSQL databases: 61 tests, 0 failures, 0 errors, 0 skips. PostgreSQL 18.7 was used; Neon was not accessed. |
| Frontend regression | In `frontend/`, `bun run typecheck`, `bun test`, and `bun run build` pass; 283 tests / 15,795 assertions. Vite reports the existing ignored React Router `use client` directive as a nonfatal warning. |
| Documentation | Root `bun run docs:check` passes (36 documents, 644 local links, 190 important sources, 10 SVGs); `bun run docs:test` passes (9 tests / 17 assertions). |
| Migration integrity | SHA-256 for V1–V5 exactly matches commit `1b3ae53`; no migration changes were made. |
| Browser integration | UNVERIFIED: browser access host returned unavailable. Local backend and Vite started, but no browser session could be opened. Automated real-HTTP persistence/session tests passed; they are not browser evidence. |
| Runtime scope | Both local servers use the isolated loopback PostgreSQL test database and development terms fixture. No Neon or production service was accessed. Development preview route source is guarded by `import.meta.env.DEV`; production bundle check remains source/build evidence, not a browser route attempt. |

The historical browser 403 is not declared fixed. Manual browser verification, with the local backend and Vite running, is: open `http://127.0.0.1:5173/register`; use a disposable name/email/password, accept the clearly labelled development terms fixture and submit; then open `/login`, sign in with the same credentials and verify the browser reaches `/onboarding` and `/api/auth/me` reports that account's real ID with `onboardingComplete:false`. Independently open `/dev/onboarding`, `/dev/app/home`, `/dev/app/discover` and `/dev/preview` to check the development-only previews. Logout is covered by the isolated real-HTTP integration test; the authenticated dashboard journey still requires a persisted account with onboarding complete, which this merge does not implement. After testing, stop the local Spring/Vite/PostgreSQL processes; no shared database is involved.
