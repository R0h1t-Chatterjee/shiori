# Decisions

## Admin security: approved administrator access

The supplied admin security specification explicitly authorizes relevant backend/security/migration source, superseding earlier frontend-only/admin security-deferred boundaries for this milestone. Shared Neon access, shared account provisioning, deployment and Git writes remain prohibited. Preserve ordinary member identity/contracts and all approved product surfaces.

Use dedicated JDBC tables/explicit row locks with existing dependencies, request-only Spring admin authority and a separate hash-backed cookie, not client tokens/roles or legacy ADMIN elevation. Keep category immutable through this API; provision reviewed identities explicitly. Bootstrap/offline recovery are separate opt-in console programs requiring database-operator authority, never startup/public endpoints. Only one small dependency, ZXing Core3.5.4 Apache-2.0, is justified for local enrollment QR. No new frontend library.

Isolated PostgreSQL18 validates additive migration and races; no shared data was inspected. Passive polls and failed reauthentication do not extend idle; identity replacement clears client secrets/actions. [admin security](ADMIN-SECURITY.md) owns threat/contract/operator detail and distinguishes isolated real integration from pending browser, deployment, key-custody and audit-policy review.

## Frontend update R03: approved focused correction

The R03 specification and two viewed annotated screenshots establish the correction target. Keep authentication surfaces dark and matte, with restrained CSS/WAAPI motion. Natural child sizing and one dialog scroll owner take precedence over hiding scrollbars. Keep native country selection and progressive phone context. Preserve validation, session and administrator identity boundaries; admin security remains separate.

The poster gallery keeps supplied physics and focus motion. Captions gain wrapping, full-text measurements, line expansion and Read more; expanded constrained content may use one bounded scroll owner. Dedicated typing timers cannot cancel focus readiness. No dependency or new reference-source import. [R03](AUTH-CAPTION-UPDATES.md) records independent review corrections and unavailable browser evidence.

## Frontend update R02: supplied-source fidelity

Adopt the supplied poster gallery and landing navigation sources under their exact MIT-labelled component listings; retain source attribution and a build-shipped permission notice. The prior independently approximated helix is replaced as the primary hero. Preserve old source as recoverable DEV-only alternatives, not concurrent production scenes. Do not recreate a generic carousel or sliding pill in their place.

Keep the original desktop constants. Justified differences: scoped hero coordinates/layers rather than global fixed body effects, keyed viewport cells instead of 400 fixed cells, time-normalized 60Hz easing, finite inertia, periodic negative indexing/rebasing, native touch pan-y, accessible keyboard focus and tracked lifecycle ownership. Small/coarse/reduced-motion contexts simplify arc/parallax/tilt; huge viewports enlarge cells only when needed to preserve coverage under 600 cells. Landing navigation keeps original spring coefficients and subdivides slow frames; reference sound and unrelated icon animations are removed. Native anchors own scrolling, while actual section geometry owns the active indicator.

Development comparison uses a separate copy of the supplied poster gallery with real data and cleanup fixes; landing navigation compares the supplied material against the SHIORI palette using the hardened physics. These are development aids, not rendered fidelity evidence. Missing browser inspection tooling keeps reference screenshots, frame timing and device acceptance deferred.

## Frontend update: approved 2026-12-10

The supplied frontend specification replaces decorative authentication optics with a dark matte style. Preserve validation, fields, recovery, QR authority, administrator separation and server-session safeguards. Natural dialog height and platform-native selects are preferred to measured optical shells and custom dropdown popup infrastructure. A visual-viewport bound supplements dynamic viewport units for mobile keyboards.

Independently implement a bounded scroll-driven helix with existing R3F/catalogue utilities. Retain the old glass visual as a mutually exclusive selectable alternative; constrained contexts use static posters. Demand rendering avoids a continuous decorative loop. The dither treatment stays DEV-only pending actual visual/performance acceptance. No reference component source, paid bundle or new runtime dependency is adopted.

The current integration checkout already contains backend code. Update inventory context without restoring or modifying implementation. Browser acceptance is deferred because required Interceptor tooling is unavailable; passing source/handler tests cannot close visual, motion, zoom or virtual-keyboard criteria.

Recorded 2026-12-08. Status is explicit: approved, source-confirmed, proposed or pending. This is a compact decision register, not a transcript or a substitute for the owning specification.

| ID | Status | Decision / consequence | Source / owner |
|---|---|---|---|
| D01 | Approved | Direct agent implementation replaces manual copy-paste for approved frontend milestones and project docs. No blanket backend/Git/destructive-operation authorization. | Development Workflow V2; [AGENTS](../AGENTS.md) |
| D02 | Approved | Preserve accepted landing and authentication visual/interaction architecture; do not simplify glass effects or meaningful motion. | Supplied design specifications; [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| D03 | Approved direction; local source confirmed | Java/Spring/Security/PostgreSQL direction retained. The current checkout contains Java 25 / Spring Boot, PostgreSQL/JPA/Flyway and member/admin source. Database connection, member frontend integration and production operation remain unverified. | [Architecture](ARCHITECTURE.md), current source inspection |
| D04 | Approved | Backend authority for identities, sessions, admin access and Cinema Arena state/results. Isolated mocks are allowed only as explicit demonstrations. | Supplied authentication/Cinema Arena rules; [API-CONTRACTS](API-CONTRACTS.md) |
| D05 | Approved | Core target navigation is Home, Discover, Cinema Arena, Social, Planner, Library; labels do not imply implemented modules. | Development Workflow V2; [PRODUCT](PRODUCT.md) |
| D06 | Approved; prerequisite now supplied | Movie Preferences's interactive design was supplied and approved in Milestone 03 on 2026-12-08. Implement that scope directly; other module designs remain unapproved. | Milestone 03 specification; [ROADMAP](ROADMAP.md) |
| D07 | Historical requirement conflict retained | The original academic brief and repository handover bootstrap referenced MySQL. The current backend source uses PostgreSQL/Flyway; this does not settle academic requirement reconciliation or prove production migration execution. The original scope file was removed and its full text is unavailable. | [Product](PRODUCT.md), [backend guide](../backend/README.md) |
| D08 | Reported acceptance; checkout reconciliation pending | Preserve the report of 12/12 final authentication manual checks. Do not pretend the current checkout includes changes its source lacks; record concrete differences without applying a prior bundle in a docs-only task. | Development Workflow V2; [ACCEPTANCE](ACCEPTANCE.md) |
| D09 | Approved | Movie Preferences uses an isolated DEV preview and restricted temporary TMDB proxy; real sessions/preferences and production catalogue use approved injected adapters. No new dashboard or Spring endpoint. | Milestone 03 specification; [API-CONTRACTS](API-CONTRACTS.md) |
| D10 | Approved | member app V3 supersedes D09's dashboard restriction only for persistent shell/Home. Six top-only links; full non-Home modules remain boundaries. Reuse catalogue/theme infrastructure and native animation; no new runtime dependency. | Milestone 04 specification; [member app](MEMBER-AREA.md) |
| D11 | Source-confirmed implementation; browser pending | Supplied navigation source and compiled glass reference files were inspected. The independently implemented material and gesture behavior retains the spring baseline; no compiled reference bundle is imported. Desktop Chromium enhancement is conservative, not proof of optical rendering; the CSS fallback remains. | [DESIGN-SYSTEM](DESIGN-SYSTEM.md); no reference-specific license supplied |
| D12 | Approved | Repository documentation uses the written visual specification; no screenshot match is claimed. Direct frontend/docs edits and read-only Git only; owner retains all Git writes and publication. | Repository handover request and explicit reference reply |
| D13 | Source-confirmed cleanup | Remove only the unreferenced pre-member app MemberHomeBoundary export. Retain adapters, previews, distinct card semantics, diagnostics, scaffold markers and legacy lock; uncertain cleanup remains proposed. | [repository handover ledger](REPOSITORY-HANDOVER.md#cleanup-ledger) |
| D14 | Proposed team convention | Condensed contribution/PR recommendations and optional future docs CI require team approval; repository handover installs no workflow, deployment, licence or code-of-conduct policy. | [Contributing](../CONTRIBUTING.md) |
| D15 | Owner-confirmed preservation; integration unverified | Root Neon config/sample/dependencies/lock and ignore additions appeared concurrently. Preserve as separate ongoing work; do not provision, deploy, replace Spring auth or attribute those edits to repository handover. | Explicit owner reply during repository handover; [handover](REPOSITORY-HANDOVER.md#manual-git-handover) |
| D16 | Post-merge source reconciliation | Owner completed bf3dee2. Main-line 08a9949 removed backend code; reason unconfirmed. The current integration checkout later restored backend source. Keep the local backend guide and pinned branch links distinct; do not infer the removal reason. Samriddha Dey is retained from incoming contributor history. | Owner request; read-only commit/tree/POM inspection |
| D17 | Approved terminology standard | Use the approved names in user-facing labels and active product documentation. This is a wording-only change; preserve internal source names, CSS selectors, routes, storage keys, Java packages, API contracts and schemas. | Owner request; [Naming](NAMING.md) |
| D18 | Approved dashboard direction; source present | After administrator sign-in, provide a Super Admin dashboard using the supplied analytics dashboard as the layout reference and the supplied cell contribution chart for activity. Use SHIORI colors and leave both administrator sign-in cards unchanged. Moderator access remains role-restricted. | Owner instructions and supplied references; [Admin security](ADMIN-SECURITY.md), [Design system](DESIGN-SYSTEM.md) |
| D19 | Approved feature terminology | Use the protected Cinema Arena vocabulary and workflow in [Product](PRODUCT.md), including AI Fusion, Request Ban, Priority Picks, Vote Lock, Decision Conclusion, Final Cut and Collective Winner Confirmation. This does not implement unfinished modules or resolve pending voting rules. | Owner-approved naming standard; [Naming](NAMING.md), [Product](PRODUCT.md) |

## Pending decisions and evidence

| ID | Status | Unresolved item | What requires agreement / evidence |
|---|---|---|---|
| P01 | Pending approval | Cinema Arena movie acceptance threshold | Exact production policy; no default inferred from the demo |
| P02 | Pending approval | Cinema Arena ranking formula | Eligibility and ordering for final review/Final Cut |
| P03 | Pending approval | Final Cut tie resolution | Exact bounded mechanism; no arbitrary host winner |
| P04 | Pending approval | Incomplete-ballot handling | Submission/deadline treatment; demo complete-ballot checks do not set production rules |
| P06 | Pending | Membership plans/prices/limits | Product definition before pricing or entitlement claims |
| P07 | Pending contract agreement | Authentication and other functional module APIs | Actual server transport, semantics and integration tests; do not invent endpoints |
| P08 | Pending evidence | authentication/reference component licensing | Exact upstream code/license provenance and required notices; code comments do not establish a license grant |
| P09 | Pending reconciliation | Accepted authentication version versus current checkout | Locate the accepted source version or approve a focused reconciliation milestone; no full audit by default |
| P10 | Pending scope reconciliation | Legacy academic MySQL requirement | Confirm whether the academic deliverable must retain it or may be updated to the approved PostgreSQL direction; no blocker to documentation |

No unapproved implementation proposal is selected by this register. Resolve decisions in their owning document when approved, preserving enough provenance to explain the result.

P05 was resolved by the supplied Milestone 03 specification on 2026-12-08; live API, browser acceptance and backend integration remain separate evidence tracks.
