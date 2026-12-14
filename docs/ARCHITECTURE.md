# Architecture

## Admin security

The approved full-stack admin security task adds a dedicated JDBC administrative realm beside unchanged member JPA/security. SUPER_ADMIN/MODERATOR accounts, encrypted TOTP, hashed single-use invitations/challenges/recovery codes and opaque administrative sessions are additive in V2. Legacy users/ADMIN records are retained without elevation. An ordered default-deny Spring chain ignores the member SecurityContext; current account/MFA/version/expiry checks create a request-only admin principal. The separate HttpOnly cookie and synchronizer CSRF context avoid privilege inheritance. [admin security](ADMIN-SECURITY.md) owns exact API/schema/provisioning and isolated PostgreSQL/real HTTP evidence.

`/admin/login`, `/admin/enroll` and `/admin/recover` provide Administrator Authentication through the shared matte dialog; `/admin/dashboard` is a lazy, server-verified Admin Dashboard with overview, administrator, security and audit pages. A dedicated adapter calls the implemented `/api/admin` namespace, with fixed development proxying. The member Spring adapter is configured before React renders and uses the server session contract; actual browser acceptance remains pending. The administrator security work does not redesign the Landing Page, Interactive Movie Gallery, Liquid Glass Navigation, User Dashboard or User Preferences. Historical backend absence/integration observations below remain dated evidence, not current administrator security status.

Frontend milestone snapshot: 2026-12-08; post-merge backend reconciliation: 2026-12-09 at bf3dee2 / origin/backend 1f16fe8. These are source/branch observations, not deployment claims.

Frontend update record, 2026-12-10: the current owner-created integration checkout is 14435fd and already contains backend source. Earlier backend absence statements below describe their pinned historical snapshot. That frontend update left the backend implementation and all service contracts unchanged; the [current inventory](REPOSITORY-MAP.md#backend) distinguishes both states.

## Verified frontend

The Interactive Movie Gallery and Liquid Glass Navigation update replaces the primary helical visual with [PosterGallery](../frontend/src/features/landing/poster-gallery/PosterGallery.tsx) and the public section links with [Liquid Glass Navigation](../frontend/src/features/landing/navigation/LiquidNavbar.tsx). The Interactive Movie Gallery uses a scoped DOM/CSS controller and actual movie backdrops; Liquid Glass Navigation owns one small WebGL canvas with CSS fallback. The production landing no longer imports Three/R3F, SpiralCanvas or GlassCanvas. Legacy renderers remain recoverable inside the DEV laboratory. Auth route state suspends both new effects without changing AuthDialog or its service boundary. [Reference and runtime limitations](POSTER-GALLERY-NAVIGATION.md) are explicit; earlier helical descriptions below describe R01.

The [manifest](../frontend/package.json) declares React/React DOM 19.3.1, TypeScript 5.9.3, Vite 7.3.8, React Router 7.18.7, Three.js 0.187.0, React Three Fiber 9.8.2, libphonenumber-js 1.13.18 and Poppins 5.3.1. Bun is the approved workflow; [bun.lock](../frontend/bun.lock) includes current dependencies. Node type definitions 22.20.7 type-check the middleware. The historical npm lock differs from the manifest and is intentionally retained pending team package-manager cleanup. [Repository map](REPOSITORY-MAP.md) owns detailed file responsibilities; [Setup](SETUP.md) owns observed runtime requirements.

| Surface | Current responsibility / source |
|---|---|
| Entry | [main.tsx](../frontend/src/main.tsx): StrictMode, Poppins imports and global CSS |
| Routing | [App.tsx](../frontend/src/App.tsx): BrowserRouter, public shell, URL-derived auth mode and not-found page |
| Landing Page | [LandingPage.tsx](../frontend/src/pages/public/LandingPage.tsx): intro, navigation, hero, sections and footer |
| Hero | [PosterGallery.tsx](../frontend/src/features/landing/poster-gallery/PosterGallery.tsx): primary supplied-source DOM grid/focus; [SpiralGallery.tsx](../frontend/src/features/landing/SpiralGallery.tsx) / [HeroScene.tsx](../frontend/src/features/landing/HeroScene.tsx): DEV-only recoverable alternatives |
| Rendering | [Liquid Glass Navigation GL owner](../frontend/src/features/landing/navigation/navigationGL.ts): current public navigation shader; [GlassCanvas.tsx](../frontend/src/features/landing/GlassCanvas.tsx), [GlassPanels.tsx](../frontend/src/features/landing/GlassPanels.tsx), [glass shader](../frontend/src/features/landing/shaders/glass.ts): retained DEV legacy optics |
| Landing preview | [ArenaDemo.tsx](../frontend/src/features/landing/ArenaDemo.tsx), [arenaDemoModel.ts](../frontend/src/features/landing/arenaDemoModel.ts): local, explicitly simulated room exercise |
| User Authentication | [AuthDialog.tsx](../frontend/src/features/auth/AuthDialog.tsx), [AuthGlass.tsx](../frontend/src/features/auth/AuthGlass.tsx), [AuthForm.tsx](../frontend/src/features/auth/AuthForm.tsx), [PasskeyPanel.tsx](../frontend/src/features/auth/PasskeyPanel.tsx), [AdminAuth.tsx](../frontend/src/features/admin/AdminAuth.tsx): shared matte member shell, native passkey boundary and separate admin MFA UI |
| Auth boundary | [auth.types.ts](../frontend/src/features/auth/auth.types.ts), [auth.service.ts](../frontend/src/features/auth/auth.service.ts), [springAuthAdapter.ts](../frontend/src/features/auth/springAuthAdapter.ts): typed member adapter, current Spring contract and fresh server-session requirement |
| Styling | [theme.css](../frontend/src/styles/theme.css), [global.css](../frontend/src/styles/global.css) and feature stylesheets; no auth-specific Three.js scene |
| User Dashboard | [AppShell.tsx](../frontend/src/layouts/AppShell.tsx): persistent header, member gate, account context and lazy overlays; [HomePage.tsx](../frontend/src/pages/app/HomePage.tsx): catalogue-backed Home |
| User Dashboard glass and Liquid Glass Navigation | [OpticalGlass.tsx](../frontend/src/components/glass/OpticalGlass.tsx), [LiquidGlassTabBar.tsx](../frontend/src/components/navigation/LiquidGlassTabBar.tsx): cached Canvas/SVG enhancement, frosted fallback and native RAF springs |
| User Preferences | [OnboardingPage.tsx](../frontend/src/pages/onboarding/OnboardingPage.tsx), [onboarding feature](../frontend/src/features/onboarding/onboarding.types.ts): lazy full-page four-act experience, local preview and session-gated production entry |
| Catalogue | [movieCatalog.ts](../frontend/src/services/movieCatalog/movieCatalog.ts): typed replaceable adapter; [Vite configuration](../frontend/vite.config.ts) / [development proxy](../frontend/dev/tmdbProxy.ts): server-only restricted TMDB v3 access |
| Preference persistence | [onboarding.service.ts](../frontend/src/features/onboarding/onboarding.service.ts): isolated preview storage, injected member adapter, identity rechecks and serialized durable writes |
| Artwork tint | [artworkColor.ts](../frontend/src/utils/artworkColor.ts): shared weighted pixel buckets extracted without changing the landing shader's color conversion |

Administrator credentials, MFA, enrollment and recovery are implemented by the separate `features/admin/AdminAuth.tsx` and admin adapter; member `AuthForm.tsx` cannot submit administrator credentials. Design requirements belong in [DESIGN-SYSTEM](DESIGN-SYSTEM.md), including source/approval discrepancies linked through [ACCEPTANCE](ACCEPTANCE.md).

## Current routes

The public route shell is now lazy. It retains the landing between auth routes, while User Dashboard and onboarding do not import new landing graphics. The primary helix and retained glass renderer are mutually exclusive, lazy children sharing the existing Three/R3F runtime. The helix consumes the existing catalogue and artwork sampler; bounded native-scroll poses use refs, demand rendering and no pointer-following loop. Unsupported/coarse/mobile/reduced-motion contexts use static posters or labelled artwork placeholders. DEV-only `/dev/preview` contains splash comparison, forced fallback, one-shot dither and non-authenticating member form/passkey presentation; production has no such route.

The current authentication design replaces V2 optical presentation with matte surfaces. R03 adds a bounded outer-card size animation observing an independent natural-content child; no optical viewport, tilt or clipping wrapper returns. One dialog scroll area is limited by dynamic/visual viewport height. Member login is email-only, signup uses name/email/password/confirmation/terms, and the member QR presentation has been retired for native passkey entry. The active adapter uses Spring session/CSRF contracts; WebAuthn server operations remain unavailable. Administrator TOTP enrollment retains its separate QR. Focused Interactive Movie Gallery captions have a scoped measurement/line-animation controller and full-metadata expansion separate from gallery physics. Browser overflow, virtual keyboard, focus and motion remain unverified; see [R03 evidence](AUTH-CAPTION-UPDATES.md).

`/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/admin/login`, `/onboarding` and `/app/home` are declared in App.tsx. Direct auth mode derives from pathname; location state tracks modal origin. The Landing Page stays mounted behind User Authentication. User Preferences is a separate page; DEV-only `/dev/onboarding` previews it without claiming an account session. Production refresh additionally depends on host SPA rewrites, which remain unverified.

Member auth completion uses `/onboarding` for incomplete server sessions and `/app/home` for completed ones; admin destinations remain adapter-owned. The User Dashboard implementation replaces the handoff notice with Home inside the persistent `/app` shell. `/app/discover`, `/app/arena`, `/app/social`, `/app/planner` and `/app/library` are honest module boundaries. DEV-only `/dev/app/home` and sibling modules preview the same shell without creating a session; `/dev/optics` compares materials. AuthAdapter's older member destination fields remain for compatibility. No complete non-Home modules were added. [User Dashboard handover](MEMBER-AREA.md) records evidence and integration limits.

## Backend: current integration checkout

This checkout contains the restored Java source under `backend/`, including member authentication and the separate `com.shiori.admin` security package. Flyway migrations V1–V5 provide the member identity/terms foundation, onboarding state and separate administrator schema. [Backend README](../backend/README.md) owns the current source map and safe commands.

Source inspection does not prove a connected database, live server, production profile, deployed migration or working member browser session. The admin frontend adapter is wired to the implemented `/api/admin` source boundary; production routing and browser acceptance remain unverified. Earlier backend-absent and origin/backend snapshots remain dated history in [Repository handover](REPOSITORY-HANDOVER.md) and [Acceptance](ACCEPTANCE.md).

## Integration boundary

Keep frontend rendering and transient interaction state separate from server authority. The configured member adapter uses `/api/auth` with CSRF-protected mutations and validates `/api/auth/me` before routing; native passkey transport, OAuth and recovery remain unavailable. New mocks must be isolated and explicitly labelled. Current hero artwork is curated local data, not a live trending feed. See [API-CONTRACTS](API-CONTRACTS.md).

## Application flow

```mermaid
flowchart TD
  Landing[Landing Page] --> UserAuth[User Authentication]
  Landing --> AdminAuth[Administrator Authentication]
  UserAuth --> Check[Fresh server-confirmed session]
  Check -->|incomplete member| Preferences[User Preferences load/resume]
  Check -->|complete member| Shell[User Dashboard persistent shell]
  Preferences -->|saved completion and fresh session| Shell
  AdminAuth -->|server-confirmed administrator| Admin[Admin Dashboard]
  Shell --> Home[Home catalogue and global tools]
  Shell --> Boundaries[Five honest module boundaries]
```

Session checking represents an implemented frontend boundary, not a connected auth server. DEV preview branches are isolated and excluded from production access behavior.

## System architecture

```mermaid
flowchart LR
  subgraph Frontend[React frontend today]
    UI[Landing Page / User Authentication / Administrator Authentication / User Preferences / User Dashboard / Admin Dashboard] --> Adapters[Auth / preference / account boundaries]
    UI --> Catalog[MovieCatalogAdapter]
    UI --> Optics[CSS / SVG / Canvas optics and artwork palette]
  end
  Catalog -->|development only| Proxy[Vite GET allowlist proxy]
  Proxy --> TMDB[TMDB v3 and image CDN]
  Adapters -. integration pending .-> Spring[Separate backend branch source]
  Catalog -. production adapter pending .-> Spring
  Spring -. connectivity unverified .-> Database[PostgreSQL / JPA / Flyway source]
  Spring -. future .-> Future[pgvector / Caffeine]
```

Java implementation is on the pinned backend branch, not in this checkout. Database connectivity, frontend auth/persistence contracts and deployment rewrites remain unverified. This reconciliation changes documentation only; the earlier repository handover cleanup remains historical evidence.

Concurrent root work added `neon.ts`, a sample `hello.ts` function, Neon config/env packages, a root npm lock and ignore entries during repository handover. The source declares Neon auth/realtime/function/bucket/branch settings but is not wired to the React adapters or separate Java implementation. Preserve it as a separate unverified workstream; declarations are not proof of provisioning or an approved switch away from Spring Security. No Neon, database or deployment operation was run by repository handover or this reconciliation.
