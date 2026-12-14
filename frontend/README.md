# SHIORI frontend

React/TypeScript/Vite implements the Landing Page, User Authentication, User Preferences, User Dashboard and Admin Dashboard. Bun is the package manager. Shared colors, typography and CSS/SVG/Canvas materials provide the visual system. The public hero uses the Interactive Movie Gallery and Liquid Glass Navigation; earlier Three/R3F visuals remain available only in development previews.

[Setup](../docs/SETUP.md) · [Architecture](../docs/ARCHITECTURE.md) · [Design system](../docs/DESIGN-SYSTEM.md) · [Source map](../docs/REPOSITORY-MAP.md#frontend)

## Runtime and installation

Bun 1.4.5 and Node 26.13.0 were used locally. Installed Vite declares Node `^20.19.0 || >=22.12.0`; no engine pin exists. Use [package.json](package.json) and [bun.lock](bun.lock); the npm lock is retained but historical.

From this directory:

```bash
bun install --frozen-lockfile
bun run dev
bun run typecheck
bun run test
bun run build
bun run preview
```

`dev` starts Vite; `typecheck` runs strict `tsc --noEmit`; `test` runs [the Bun suite](tests); `build` type-checks then creates `dist`; `preview` serves that output. Development and production preview are alternatives, not one required long-running sequence. Do not commit generated output/dependencies.

## Structure and routes

| Area | Architectural purpose |
|---|---|
| [src/App.tsx](src/App.tsx) | Router, public auth shell, lazy onboarding and nested application shell |
| [src/features](src/features) | Landing, authentication, onboarding, Home, app services, search and artwork theme |
| [src/components](src/components) | Reusable navigation, optical materials, movies and PaneButton |
| [src/layouts/AppShell.tsx](src/layouts/AppShell.tsx) | User Dashboard shell, session gate and lazy global utilities |
| [dev/tmdbProxy.ts](dev/tmdbProxy.ts) | Restricted development server middleware, never imported by client source |

Development previews: `/dev/onboarding`, `/dev/app/home` with six module destinations, `/dev/optics` and `/dev/preview`. The development preview compares intro treatments, older/static artwork, a dissolve effect and non-authenticating authentication states. Member and administrator routes are described in [Setup](../docs/SETUP.md#routes-and-production-limitations). Production `/onboarding` and `/app/*` require server-confirmed member state. Preview routes and storage cannot create a session.

The public shell is lazy, keeping landing graphics out of User Dashboard routes. User Authentication uses dark matte surfaces, natural content height, native country selection/search and visual-viewport bounds. The Interactive Movie Gallery uses the same catalogue, with scoped interactions and clear unavailable-artwork states; Liquid Glass Navigation drives only public section links. Earlier spiral and glass presentations remain development-only. Production still needs an approved catalogue adapter. See [gallery and navigation evidence](../docs/POSTER-GALLERY-NAVIGATION.md) and [earlier frontend update](../docs/FRONTEND-UPDATES.md).

`/dev/preview` compares the adapted Interactive Movie Gallery, the supplied baseline in its own local document, original/adapted Liquid Glass Navigation materials and CSS fallback. The iframe route `/dev/preview/poster-reference` and all comparison code are DEV-only. Actual rendered parity requires real browser evidence.

## Local catalogue configuration

The empty [example](.env.example) names only `TMDB_API_KEY`. Configure it exclusively in an ignored local environment file as described in [Setup](../docs/SETUP.md#optional-live-movie-catalogue). The value is a **TMDB API Read Access Token**, with no `Bearer` or `VITE_` prefix. Never commit, print or send it through chat.

[vite.config.ts](vite.config.ts) loads it only on the development serve path. Browser requests go to `/__dev/catalog`; the server adds an Authorization header to fixed-origin TMDB v3 GETs. The proxy validates paths/parameters and sanitizes responses, with bounded caching/retries and adult suppression. It is absent from production builds and the preview server.

Missing data/configuration remains an error or optional-content fallback, never a fabricated live response. TMDB/JustWatch attribution is preserved in the UI and [notices](THIRD_PARTY_NOTICES.md). SHIORI does not stream movies.

## Boundaries and tests

The member AuthAdapter starts unconfigured; member identity, email/phone ownership, QR approval, OAuth and recovery require backend integration. [Administrator Authentication](../docs/ADMIN-SECURITY.md) wires `/admin/login`, `/admin/enroll`, `/admin/recover` and `/admin/dashboard` to the Spring administrator API through the fixed development `/api/admin` proxy. Password plus server-confirmed TOTP is mandatory; production deployment and browser acceptance remain unverified. The Admin Dashboard includes overview, invitations, security and audit pages; the administrator directory reports when the API cannot provide a list. User Preferences separates drafts from user-scoped saved preferences. User Dashboard actions require durable acknowledgements; development actions are temporary and independent of Cinema Arena ballots.

Tests cover preference state, account/write ordering, catalogue mapping/errors, proxy restrictions, physics/handler lifecycle, palette/geometry and static markup. They do not prove browser focus, touch, optical rendering or smoothness. See [Acceptance](../docs/ACCEPTANCE.md).

Onboarding selection cards and app details cards have different semantics; similar names do not justify merging them. Retain the feature architecture unless an approved milestone requires a change.
