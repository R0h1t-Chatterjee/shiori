# Changelog

No formal project release has been recorded. This file starts with the current working tree; it does not invent historical versions or release dates.

## Unreleased

### Fixed

- Integrated the incoming Admin Dashboard naming/routes with the existing member Spring adapter; retained R03–R05 session/CSRF/registration behavior and V1–V5 migrations. Retired member QR UI remains replaced by the native passkey boundary; administrator TOTP enrollment QR remains intact.

- Replaced enrollment QR's broad exception catch with explicit ZXing/runtime failure types while retaining the generic, secret-safe error response.

- Addressed the reported admin security editor diagnostics with explicit null guards, public Spring bean factories, unused-import/mapper cleanup, metadata for custom configuration and current Spring Boot property names. Added profile-binding regressions; the complete 34-test backend suite passes against disposable PostgreSQL, including the real TypeScript HTTP probe.

- Renumbered the administrator migration to V3 to resolve the duplicate Flyway V2 startup failure. Preserved V1/V2 and the existing V3 migration identity and SQL contents; added an offline migration-version regression check and updated the isolated integration test count.

### Added

- Separate SUPER_ADMIN/MODERATOR access with secure IDs, mandatory encrypted RFC6238 TOTP, one-time enrollment/recovery, explicit console provisioning and role/CSRF/version/expiry-protected sessions. Shared Neon remains untouched.

- Real administrative HTTP adapter, authentication category/ID/MFA/enrollment/recovery interfaces and minimal server-verified Admin dashboard; isolated PostgreSQL/HTTP and frontend lifecycle regressions plus operator/threat documentation.

- Frontend update R03: compact authentication motion/size controller and focused poster gallery caption expansion, with measured metadata overflow, line-level reveal and lifecycle regressions. Browser visual acceptance remains unverified.

- Frontend update R02: supplied-source poster gallery and landing navigation, scoped real-artwork/focus interactions, bounded native physics and reference-comparison controls with build-shipped MIT notices.

- Focused geometry/pool/gesture/section/spring/GL-allocation and lifecycle tests, including keyboard-cell identity and StrictMode/visibility/context-loss regressions.

- Frontend presentation update: bounded catalogue-backed poster hero, lightweight fallback, development-only intro/gallery/dissolve/authentication previews and focused geometry/validation/lifecycle regression tests.

- Repository documentation: product README, original local SVG banner/badges, documentation hub, setup/frontend/backend guides and expandable repository map.
- Native PR template, third-party publication-review record and dependency-free documentation validation with negative fixtures.
- Persistent knowledge-maintenance and honest acceptance rules for future approved milestones.

### Changed

- Standardized current interface and product-documentation terms: Landing Page, Interactive Movie Gallery, Liquid Glass Navigation, User Authentication, User Preferences, User Dashboard, Administrator Authentication, Admin Dashboard and Decision Conclusion. Preserved the six approved navigation categories, protected Cinema Arena feature names, and existing implementation routes/contracts/schema.

- Renamed internal code and file references to plain descriptive terms, grouped administrator files under `frontend/src/features/admin/`, and added [Naming](docs/NAMING.md) with former labels and compatibility exceptions. The Super Admin dashboard remains separate from the existing sign-in choices; the login forms were left unchanged. Existing migration/table identifiers and legacy profile/environment aliases remain stable.

- Reduced auth spacing and made phone-region controls progressive; preserved native scrolling, validation, session authority and QR behavior. Added restrained entrance/exit/mode/group/resize feedback without glass optics or dependencies.

- Replaced routine poster gallery caption scrolling with wrapped previews and explicit full-description expansion. Preserved flight/tilt/return and isolated typing timers so early expansion cannot cancel focus readiness.

- Replaced the provisional landing spiral with the poster gallery and changed public section links to landing navigation. Earlier graphics remain development-only; authentication, Movie Preferences, member app, backend and dependencies are preserved.

- Authentication now uses dark matte surfaces instead of tilt, reflective optics and shimmer, with natural-height forms, static borders/actions, searchable native country selection and visual-viewport bounds. Validation, QR authority and server-session contracts are preserved.

- Reduced intro panel illumination 20% within existing palette/timing; retained glass hero as a mutually exclusive alternative and lazy-split public routes from member app. Updated repository handover inventory for current owner-merged backend source without modifying implementation.

- Reconciled documentation after owner merge bf3dee2: the earlier snapshot without backend source is distinguished from pinned origin/backend 1f16fe8 (Java 25 / Boot 4.2.0, PostgreSQL/session-auth source); replaced stale local source links, retained Samriddha Dey and recorded committed artwork/fallback limitations. No application source was restored in that documentation-only milestone.

- Condensed the contributor handbook while preserving useful team/issue/review guidance; unverified automation and new conventions are explicitly labelled.
- Reconciled documentation with the current member app shell, catalogue, incomplete Spring Boot bootstrap and existing database configuration.

### Removed

- Unreferenced pre-member app `MemberHomeBoundary` export from the onboarding page; live routes use the existing guarded AppShell. No existing file, adapter, preview, fallback, dependency or backend implementation was removed.

### Existing milestone scope retained

The working tree already contained the public landing, authentication, Movie Preferences and member app implementations before repository handover. Their evidence belongs in [Acceptance](docs/ACCEPTANCE.md) and the [Roadmap](docs/ROADMAP.md), not fabricated releases here. Backend integration, Movie Preferences browser acceptance, independent member app browser/device verification and licensing remain pending. The owner reported checking member app; this does not close those other tracks.
