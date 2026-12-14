# Changelog

No formal project release has been recorded. This file starts with the current working tree; it does not invent historical versions or release dates.

## Unreleased

### Fixed

- Addressed the reported SENTINEL editor diagnostics with explicit null guards, public Spring bean factories, unused-import/mapper cleanup, metadata for custom configuration and current Spring Boot property names. Added profile-binding regressions; the complete 34-test backend suite passes against disposable PostgreSQL, including the real TypeScript HTTP probe.

- Renumbered the Sentinel migration to V3 to resolve the duplicate Flyway V2 startup failure. Preserved the existing V1/V2 scripts and Sentinel SQL contents; added an offline migration-version regression check and updated the isolated integration test's migration count.

### Added

- Member authentication R03–R05: normalized-email registration with server-versioned terms acceptance, email/password login, immutable database-ID principal, current account-status checks, CSRF/session/logout handling and configured same-origin frontend adapter. Verified against disposable PostgreSQL HTTP tests; browser Vite/403 and production acceptance remain unresolved.

- R04 passkey enrollment and credential management: injectable `PasskeyManagementAdapter`, typed 11-state registration and management controller (`passkeyManagement.ts`), native `PublicKeyCredential.parseCreationOptionsFromJSON()` / `toJSON()` feature detection with unpadded RFC 4648 base64url fallbacks, AURA profile overlay integration (`PasskeyManagementSection.tsx` inside `UtilityOverlay.tsx`) with inline confirmation, step-up recent-authentication prompts and lockout messaging, R03 contract consistency fixes, plus isolated unit/lifecycle and Chromium virtual-authenticator verification. Production backend WebAuthn endpoints remain unconfigured.

- R03 native WebAuthn passkey frontend engineering: injectable `PasskeyAdapter` on `AuthAdapter`, strict `PublicKeyCredential.parseRequestOptionsFromJSON()` / `toJSON()` feature detection with RFC 4648 base64url fallback helpers, a 10-state passkey controller with `AbortController`/generation cancellation and stale-response rejection, authoritative member-session verification rejecting admin sessions, `PasskeyPanel` controller integration, and dedicated WebAuthn/lifecycle regressions. Production backend WebAuthn integration remains unconfigured.

- SENTINEL dedicated SUPER_ADMIN/MODERATOR realm, additive V2 schema, secure IDs, mandatory encrypted RFC6238 TOTP, one-time enrollment/recovery, explicit console provisioning and role/CSRF/version/expiry-protected sessions. Shared Neon remains untouched.

- Real administrative HTTP adapter, PRISM category/ID/MFA/enrollment/recovery interfaces and minimal server-verified Control Room; isolated PostgreSQL/HTTP and frontend lifecycle regressions plus operator/threat documentation.

- ECLIPSE R03 compact PRISM motion/size controller and focused PHANTOM caption expansion, with measured metadata overflow, line-level reveal and lifecycle regressions. Browser visual acceptance remains unverified.

- ECLIPSE R02 supplied-source Phantom grid and Nimbus Waterline navigation, scoped real-artwork/focus interactions, bounded native physics and reference-comparison controls with build-shipped MIT notices.

- Focused geometry/pool/gesture/section/spring/GL-allocation and lifecycle tests, including keyboard-cell identity and StrictMode/visibility/context-loss regressions.

- ECLIPSE bounded catalogue-backed helical hero, lightweight fallback, DEV-only splash/gallery/dither/auth laboratory and focused geometry/validation/lifecycle regression tests.

- SHIORI ATLAS product README, original local SVG banner/badges, documentation hub, setup/frontend/backend guides and expandable repository map.
- Native PR template, third-party publication-review record and dependency-free documentation validation with negative fixtures.
- Persistent knowledge-maintenance and honest acceptance rules for future approved milestones.

### Changed

- Reduced auth spacing and made phone-region controls progressive; preserved native scrolling, validation, session authority and QR behavior. Added restrained entrance/exit/mode/group/resize feedback without glass optics or dependencies.

- Replaced routine PHANTOM caption scrolling with wrapped previews and explicit full-description expansion. Preserved flight/tilt/return and isolated typing timers so early expansion cannot cancel focus readiness.

- Replaced the provisional landing spiral with Phantom and only public section links with Waterline. Legacy graphics remain DEV-only; authentication, Cinema DNA, AURA, backend and dependencies are preserved.

- PRISM V3 Obsidian Matte replaces authentication tilt, reflective optics and shimmer with natural-height forms, static borders/actions, searchable native country selection and visual-viewport bounds. Validation, QR authority and server-session contracts are preserved.

- Reduced intro panel illumination 20% within existing palette/timing; retained glass hero as a mutually exclusive alternative and lazy-split public routes from AURA. Updated ATLAS inventory for current owner-merged backend source without modifying implementation.

- Reconciled documentation after owner merge bf3dee2: absent local backend implementation is distinguished from pinned origin/backend 1f16fe8 (Java 25 / Boot 4.2.0, PostgreSQL/session-auth source); replaced stale local source links, retained Samriddha Dey and recorded committed artwork/fallback limitations. No backend or frontend application source restored or modified.

- Condensed the contributor handbook while preserving useful team/issue/review guidance; unverified automation and new conventions are explicitly labelled.
- Reconciled documentation with the actual AURA shell, catalogue, incomplete Spring Boot bootstrap and legacy database configuration.

### Removed

- Obsolete proprietary member QR sign-in component (`QrSignIn.tsx`), `AuthAdapter.qr` contract, QR challenge types, and QR-only styles after auditing all references; SENTINEL TOTP enrollment QR remains intact.

- Unreferenced pre-AURA `MemberHomeBoundary` export from the onboarding page; live routes use the existing guarded AppShell. No existing file, adapter, preview, fallback, dependency or backend implementation was removed.

### Existing milestone scope retained

The working tree already contained the public landing, PRISM, Cinema DNA and AURA implementations before ATLAS. Their evidence belongs in [Acceptance](docs/ACCEPTANCE.md) and the [Roadmap](docs/ROADMAP.md), not fabricated releases here. Backend integration, Cinema DNA browser acceptance, independent AURA browser/device verification and licensing remain pending. The owner reported checking AURA; this does not close those other tracks.
