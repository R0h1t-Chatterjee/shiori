# Architecture

## SENTINEL current extension

The approved full-stack SENTINEL task adds a dedicated JDBC administrative realm beside unchanged member JPA/security. SUPER_ADMIN/MODERATOR accounts, encrypted TOTP, hashed single-use invitations/challenges/recovery codes and opaque administrative sessions are additive in V2. Legacy users/ADMIN records are retained without elevation. An ordered default-deny Spring chain ignores the member SecurityContext; current account/MFA/version/expiry checks create a request-only admin principal. The separate HttpOnly cookie and synchronizer CSRF context avoid privilege inheritance. [SENTINEL](SENTINEL.md) owns exact API/schema/provisioning and isolated PostgreSQL/real HTTP evidence.

`/admin/login`, `/admin/enroll`, `/admin/recover` share PRISM's matte dialog; `/admin/control-room` is a lazy minimal server-verified destination. The administrator adapter calls `/api/admin` in its separate realm. The member AuthAdapter now calls the local Spring `/api/auth` session contract; browser and production acceptance remain separate. Historical backend absence notes below are not current SENTINEL status.

Frontend milestone snapshot: 2026-12-08; post-merge backend reconciliation: 2026-12-09 at bf3dee2 / origin/backend 1f16fe8. These are source/branch observations, not deployment claims.

ECLIPSE, 2026-12-10: the owner-created integration checkout already contained backend source. Earlier backend absence statements below describe pinned historical snapshots. This reconstruction updates the member auth transport and server session contract; the [current inventory](REPOSITORY-MAP.md#backend) distinguishes current paths and historical evidence.

## Verified frontend

ECLIPSE R02 replaces the primary helical visual with [PhantomGallery](../frontend/src/features/landing/phantom/PhantomGallery.tsx) and the public section links with [Waterline](../frontend/src/features/landing/waterline/LiquidNavbar.tsx). Phantom uses a scoped DOM/CSS controller and actual movie backdrops; Waterline owns one small WebGL canvas with CSS fallback. The production landing no longer imports Three/R3F, SpiralCanvas or GlassCanvas. Legacy renderers remain recoverable inside the DEV laboratory. Auth route state suspends both new effects without changing AuthDialog or its service boundary. [Reference and runtime limitations](ECLIPSE-R02.md) are explicit; earlier helical descriptions below describe R01.

The [manifest](../frontend/package.json) declares React/React DOM 19.3.1, TypeScript 5.9.3, Vite 7.3.8, React Router 7.18.7, Three.js 0.187.0, React Three Fiber 9.8.2, libphonenumber-js 1.13.18 and Poppins 5.3.1. Bun is the approved workflow; [bun.lock](../frontend/bun.lock) includes current dependencies. Node type definitions 22.20.7 type-check the middleware. The historical npm lock differs from the manifest and is intentionally retained pending team package-manager cleanup. [Repository map](REPOSITORY-MAP.md) owns detailed file responsibilities; [Setup](SETUP.md) owns observed runtime requirements.

| Surface | Current responsibility / source |
|---|---|
| Entry | [main.tsx](../frontend/src/main.tsx): StrictMode, Poppins imports and global CSS |
| Routing | [App.tsx](../frontend/src/App.tsx): BrowserRouter, public shell, URL-derived auth mode and not-found page |
| Public landing | [LandingPage.tsx](../frontend/src/pages/public/LandingPage.tsx): intro, navigation, hero, sections and footer |
| Hero | [PhantomGallery.tsx](../frontend/src/features/landing/phantom/PhantomGallery.tsx): primary supplied-source DOM grid/focus; [SpiralGallery.tsx](../frontend/src/features/landing/SpiralGallery.tsx) / [HeroScene.tsx](../frontend/src/features/landing/HeroScene.tsx): DEV-only recoverable alternatives |
| Rendering | [Waterline GL owner](../frontend/src/features/landing/waterline/waterlineGL.ts): current public navigation shader; [GlassCanvas.tsx](../frontend/src/features/landing/GlassCanvas.tsx), [GlassPanels.tsx](../frontend/src/features/landing/GlassPanels.tsx), [glass shader](../frontend/src/features/landing/shaders/glass.ts): retained DEV legacy optics |
| Landing preview | [ArenaDemo.tsx](../frontend/src/features/landing/ArenaDemo.tsx), [arenaDemoModel.ts](../frontend/src/features/landing/arenaDemoModel.ts): local, explicitly simulated room exercise |
| PRISM | [AuthDialog.tsx](../frontend/src/features/auth/AuthDialog.tsx), [AuthGlass.tsx](../frontend/src/features/auth/AuthGlass.tsx), [AuthForm.tsx](../frontend/src/features/auth/AuthForm.tsx), [PasskeyPanel.tsx](../frontend/src/features/auth/PasskeyPanel.tsx), [passkey.ts](../frontend/src/features/auth/passkey.ts): shared V3 matte modal, natural content sizing, member/admin forms and native WebAuthn passkey controller boundary (obsolete member QR retired) |
| Auth boundary | [auth.types.ts](../frontend/src/features/auth/auth.types.ts), [auth.service.ts](../frontend/src/features/auth/auth.service.ts), [passkeyManagement.ts](../frontend/src/features/auth/passkeyManagement.ts): typed login/registration/passkey/management adapters, unavailable-by-default service and fresh server-session requirement |
| Styling | [theme.css](../frontend/src/styles/theme.css), [global.css](../frontend/src/styles/global.css) and feature stylesheets; no auth-specific Three.js scene |
| AURA application | [AppShell.tsx](../frontend/src/layouts/AppShell.tsx): persistent header, member gate, account context and lazy overlays (`PasskeyManagementSection.tsx` inside profile overlay); [HomePage.tsx](../frontend/src/pages/app/HomePage.tsx): catalogue-backed Home |
| Optical/navigation foundation | [OpticalGlass.tsx](../frontend/src/components/glass/OpticalGlass.tsx), [LiquidGlassTabBar.tsx](../frontend/src/components/navigation/LiquidGlassTabBar.tsx): cached Canvas/SVG enhancement, frosted fallback and native RAF springs |
| Cinema DNA | [OnboardingPage.tsx](../frontend/src/pages/onboarding/OnboardingPage.tsx), [onboarding feature](../frontend/src/features/onboarding/onboarding.types.ts): lazy full-page four-act experience, local preview and session-gated production entry |
| Catalogue | [movieCatalog.ts](../frontend/src/services/movieCatalog/movieCatalog.ts): typed replaceable adapter; [Vite configuration](../frontend/vite.config.ts) / [development proxy](../frontend/dev/tmdbProxy.ts): server-only restricted TMDB v3 access |
| Preference persistence | [onboarding.service.ts](../frontend/src/features/onboarding/onboarding.service.ts): isolated preview storage, injected member adapter, identity rechecks and serialized durable writes |
| Artwork tint | [artworkColor.ts](../frontend/src/utils/artworkColor.ts): shared weighted pixel buckets extracted without changing the landing shader's color conversion |

AdminAuthForm is an export in AuthForm.tsx, not a separate module. That reuse is intentional; admin credentials use a separate service method. Design requirements belong in [DESIGN-SYSTEM](DESIGN-SYSTEM.md), including source/approval discrepancies linked through [ACCEPTANCE](ACCEPTANCE.md).

## Current routes

The public route shell is now lazy. It retains the landing between auth routes, while AURA and onboarding do not import new landing graphics. The primary helix and retained glass renderer are mutually exclusive, lazy children sharing the existing Three/R3F runtime. The helix consumes the existing catalogue and artwork sampler; bounded native-scroll poses use refs, demand rendering and no pointer-following loop. Unsupported/coarse/mobile/reduced-motion contexts use static posters or labelled artwork placeholders. DEV-only `/dev/eclipse` contains splash comparison, forced fallback, one-shot dither and non-authenticating form/QR previews; production has no such route.

PRISM V3 replaces V2 optical presentation with matte surfaces. R03 adds a bounded outer-card size animation observing an independent natural-content child; no optical viewport, tilt or clipping wrapper returns. One dialog scroll area is limited by dynamic/visual viewport height. Short signup fields share desktop columns. Native country selection owns popup collision/keyboard behavior, with an optional filter and progressive sign-in disclosure. Route/session/validation/QR adapters remain unchanged. Focused Phantom captions have a scoped measurement/line-animation controller and full-metadata expansion separate from gallery physics. Browser overflow, virtual keyboard, focus and motion remain unverified; see [R03 evidence](ECLIPSE-R03.md).

`/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/admin/login`, `/onboarding` and `/app/home` are declared in App.tsx. Direct auth mode derives from pathname; location state tracks modal origin. Existing landing stays mounted behind authentication. Cinema DNA is a separate page; DEV-only `/dev/onboarding` previews it without claiming an account session. Production refresh additionally depends on host SPA rewrites, which remain unverified.

Member auth completion uses `/onboarding` for incomplete server sessions and `/app/home` for completed ones; admin destinations remain adapter-owned. AURA V3 replaces the handoff notice with Home inside the persistent `/app` shell. `/app/discover`, `/app/arena`, `/app/social`, `/app/planner` and `/app/library` are honest module boundaries. DEV-only `/dev/app/home` and sibling modules preview the same shell without creating a session; `/dev/optics` compares materials. AuthAdapter's older member destination fields remain for compatibility. No complete non-Home modules were added. [AURA handover](AURA-V3.md) records evidence and integration limits.

## Backend: current local integration and historical branch evidence

The current branch contains the Java 25 / Spring Boot 4.2.0 backend described in [backend/README.md](../backend/README.md). R03–R05 use JPA/PostgreSQL/Flyway, server-side sessions and the configured V1–V5 migrations. Verification ran only against disposable loopback PostgreSQL 18.7; neither Neon project was accessed. Main-line removal commit `08a9949` and origin/backend `1f16fe8` are retained below as historical snapshots, not current source state.

| Area | Current local implementation | Evidence and limit |
|---|---|---|
| Persistence | User entity/repository/service, normalized email uniqueness, V1–V5 Flyway schema and transactional terms acceptance | Clean migrations validated/applied to disposable loopback PostgreSQL 18.7; no Neon access |
| Registration | Full name, normalized email, password, explicit terms version; null username; no session or fabricated email verification | HTTP tests cover 201/400/409, concurrent duplicate, rollback and stored fields |
| Login/session | Email-only USER authentication; immutable database ID principal; HTTP session, CSRF, fixation rotation, logout and current status recheck | Isolated HTTP tests pass; browser through Vite and production deployment are not verified |
| Frontend adapter | `main.tsx` configures the same-origin Spring adapter for auth and account logout/profile | Typecheck/tests/build pass; the historical browser 403 remains unresolved |
| Deferred | Onboarding preference persistence, email verification, Google OAuth, reset and WebAuthn backend | Not implemented in this milestone |

The original ATLAS snapshot described an older Java 21 / Boot 4.0.10 MySQL-configured bootstrap. Preserve that dated record in [ATLAS](ATLAS.md), without treating it as today's checkout. The pinned backend branch observation remains at [historical API evidence](API-CONTRACTS.md#historical-backend-branch-observations).

## Integration boundary

Keep frontend rendering and transient interaction state separate from server authority. Member login and registration use the configured Spring adapter; future preference, catalogue-write and unfinished auth methods remain separate contracts. New mocks must be isolated and explicitly labelled. Current hero artwork is curated local data, not a live trending feed. See [API-CONTRACTS](API-CONTRACTS.md).

## Application flow

```mermaid
flowchart TD
  Landing[Public landing] --> PRISM[PRISM member or separate admin interface]
  PRISM --> Check[Fresh server-confirmed session]
  Check -->|incomplete member| DNA[Cinema DNA load/resume]
  Check -->|complete member| Shell[AURA persistent shell]
  DNA -->|saved completion and fresh session| Shell
  Check -->|administrator| Admin[Adapter-owned admin destination]
  Shell --> Home[Home catalogue and global tools]
  Shell --> Boundaries[Five honest module boundaries]
```

Member session checking now reads the Spring session endpoint and routes using server-returned onboarding status. This is locally HTTP-tested, but no real browser flow through Vite or production edge was completed. DEV preview branches remain isolated and cannot establish production authentication.

## System architecture

```mermaid
flowchart LR
  subgraph Frontend[React frontend today]
    UI[Landing / PRISM / DNA / AURA] --> Adapters[Auth / preference / account boundaries]
    UI --> Catalog[MovieCatalogAdapter]
    UI --> Optics[CSS / SVG / Canvas optics and artwork palette]
  end
  Catalog -->|development only| Proxy[Vite GET allowlist proxy]
  Proxy --> TMDB[TMDB v3 and image CDN]
  Adapters -->|same-origin local member auth| Spring[Spring Boot member and SENTINEL realms]
  Catalog -. production adapter pending .-> Spring
  Spring -->|isolated tests| Database[PostgreSQL / JPA / Flyway]
  Spring -. Neon and production connectivity unverified .-> Hosted[Neon and hosting]
  Spring -. future .-> Future[pgvector / Caffeine]
```

Member HTTP and persistence integration was tested against disposable PostgreSQL. Browser/proxy acceptance, shared Neon connectivity, production deployment and onboarding preference persistence remain unverified or deferred. The earlier ATLAS cleanup remains historical evidence.

Concurrent root work added `neon.ts`, a sample `hello.ts` function, Neon config/env packages, a root npm lock and ignore entries during ATLAS. The source declares Neon auth/realtime/function/bucket/branch settings but is not wired to the React adapters or separate Java implementation. Preserve it as a separate unverified workstream; declarations are not proof of provisioning or an approved switch away from Spring Security. No Neon, database or deployment operation was run by ATLAS or this reconciliation.
