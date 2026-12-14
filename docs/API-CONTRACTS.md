# API contracts

## Admin API

The checkout contains a dedicated administrator adapter and matching Spring API under `/api/admin`. The endpoint, request/response and authorization table in [Admin security](ADMIN-SECURITY.md#implemented-api-contract) is authoritative. The older generic `AuthAdapter.adminSignIn(email)` contract is retained only for compatibility and is not used by administrator routes; administrator login goes through its separate adapter and realm.

Admin mutations require same-origin cookies and a fresh synchronizer token from GET `/api/admin/auth/csrf`, sent in `X-ADMIN-CSRF`. ID/password/category POST returns only an expiring, browser-bound MFA challenge; server TOTP validation may then issue a separate opaque HttpOnly session cookie. Category is never a grant and an ID prefix never authorizes. Protected operations resolve current status, MFA, credential version and role. Provisioning, status changes and audit access are Super Admin-only, with recent MFA for sensitive changes. Source and prior disposable-database HTTP evidence do not establish shared-database or production acceptance.

Frontend presentation updates changed authentication visuals while preserving the member adapter and server authority. The custom member QR flow is retired; native WebAuthn passkeys remain a typed, unavailable boundary until backend support exists. Administrator TOTP enrollment continues to use its own backend-generated QR. Development authentication previews never issue authentication requests or create a session.

## Current member API

The current frontend initializes `createSpringAuthAdapter()` before React renders. It uses same-origin `/api` requests with `credentials: "include"`, the `XSRF-TOKEN` cookie value in `X-XSRF-TOKEN` on mutations, cancellation signals, and fresh `/api/auth/me` verification before navigation. Browser authentication remains unverified; see [Acceptance](ACCEPTANCE.md).

| Request | Contract and authority |
|---|---|
| `GET /api/auth/csrf` | Initializes the member CSRF cookie; the SPA sends the decoded raw cookie value in `X-XSRF-TOKEN`, never the masked JSON token. |
| `GET /api/auth/terms` | Returns the configured terms version and development-only disclosure, or unavailable when no terms document/configuration is approved. |
| `POST /api/auth/register` | `{ "fullName": string, "email": string, "password": string, "acceptedTerms": true, "termsVersion": string }`; returns `201` with no session. The server chooses role/status, normalizes email, hashes the password, records terms transactionally and leaves username null. |
| `POST /api/auth/login` | `{ "email": string, "password": string }`; returns `204` after session fixation protection and session-context persistence. Invalid credentials remain generic. |
| `GET /api/auth/me` | Returns `{ "kind":"member", "userId":string, "role":"USER", "onboardingComplete":boolean }` from the current database account, or `401`. |
| `POST /api/auth/logout` | Requires current CSRF, invalidates the server session and returns `204`. |

The member session uses the HTTP-only `JSESSIONID` cookie and server-side `HttpSessionSecurityContextRepository`; production cookies are Secure/SameSite=Lax. Development's `dev` profile disables Secure only for the loopback HTTP environment. The frontend routes only after a fresh server session lookup: incomplete members to `/onboarding`, completed members to `/app/home`. Registration itself does not authenticate.

The backend-branch observations below are a dated historical snapshot, not the current integration contract.

The current local checkout contains Java/Spring/PostgreSQL/Flyway source. The earlier repository-handover snapshot and pinned branch observations below are historical and do not describe the current local paths. See the [backend guide](../backend/README.md). Root documentation tooling adds no endpoint or production integration.

## Backend branch observations

Read-only inspection of [AuthController](https://github.com/ZenX-Soumyadeep/shiori/blob/1f16fe8a19f273d78d77e357baf9ef05d77769ee/backend/src/main/java/com/shiori/auth/AuthController.java) and [SecurityConfig](https://github.com/ZenX-Soumyadeep/shiori/blob/1f16fe8a19f273d78d77e357baf9ef05d77769ee/backend/src/main/java/com/shiori/security/SecurityConfig.java) at pinned origin/backend **1f16fe8** establishes source declarations only:

| Branch source | Observed shape; not runtime-verified |
|---|---|
| `GET /api/auth/csrf` | Returns Spring CSRF token object |
| `POST /api/auth/register` | Username/email/password request, user response with numeric id, role/status and creation timestamp; 201 declared |
| `POST /api/auth/login` | `usernameOrEmail`/password; creates/persists a security context in the HTTP session and returns message/username/role |
| `GET /api/auth/me` | Returns message/username/role; no immutable userId or onboarding-completion field in this response |
| `/api/auth/logout` security configuration | Invalidates session, clears authentication and deletes JSESSIONID; method/CSRF/client behavior still requires agreement and runtime verification |

Those historical declarations were superseded by the local integration source described above. They remain evidence of the separate branch state at that time only; do not use them as current request/response shapes.

## Current authentication boundary

Source: [AuthAdapter types](../frontend/src/features/auth/auth.types.ts), [service wiring](../frontend/src/features/auth/auth.service.ts), [Spring adapter](../frontend/src/features/auth/springAuthAdapter.ts) and [entry initialization](../frontend/src/main.tsx). The member adapter is configured before render and remains server-authoritative.

| Existing boundary | Declared responsibility |
|---|---|
| `getServerSession(signal)` | Return a backend-confirmed member/admin session or null |
| `memberSignIn(input, signal)` | Email and password; phone sign-in is not advertised as available |
| `register(input, signal)` | Full name, email, password, explicit terms acceptance and server-disclosed terms version; phone and public username are omitted |
| `requestPasswordReset(input, signal)` | Email-based reset request |
| `readResetContext(url)` / `resetPassword(input, signal)` | Adapter-defined reset context and new password; no assumed token parameter name |
| `beginGoogle(signal)` | Backend/provider-controlled Google sign-in boundary |
| `adminSignIn(input, signal)` | Separate admin credentials; next session or MFA challenge |
| `continueAdminMfa?(challengeId, signal)` | Optional real backend/provider verification |
| Native passkey adapter | WebAuthn remains a typed, unavailable boundary until server-generated options and server verification are implemented; member QR challenge polling is retired |
| `destinations`, `termsUrl`, optional `passwordPolicy` | Approved integration configuration; no implemented destination screens implied |

Member `ServerSession` includes `userId` and `onboardingComplete`; admin session includes `userId`. Session completion must perform a fresh server lookup and validate expected member/admin kind before navigating. Form feedback, a QR scan, a timer or a local role must never create authentication.

## Approved authentication behavior requiring integration

- Member login uses email/password. Registration requires full name, email, password/confirmation and terms acceptance; phone is deferred to account settings and username is not public registration data.

- Format validation is not ownership verification. Email verification remains a production requirement before unrestricted registration. Member passwords require at least eight Unicode code points and no more than 72 UTF-8 bytes, without composition rules; login does not apply registration minimums. This is the specified product policy and is not a claim of password-only NIST alignment.

- Recovery links, reset context, expiry, one-time use and credential changes are server-controlled. Do not assume endpoint paths, request/response fields or token query names from UI routes.

- The prior member QR lifecycle is retired in favor of native WebAuthn passkeys. Browser/OS cross-device QR presentation is not authored or controlled by SHIORI. Passkey entry stays unavailable until the backend supplies expiring single-use challenges, origin/RP validation, credential verification and a server session. Administrator TOTP enrollment QR is a distinct retained flow.

- Backend Spring Security must enforce administrator identity, authorization and MFA where required. Admin route separation and frontend checks do not confer privileges. No client-selected administrator role is allowed.

## Contract agreement before a functional module

Agree actual transport/endpoints, input/output types, field/error semantics, identity/permission checks, session and CSRF behavior, cancellation/retry/idempotency rules where relevant, authoritative deadlines/transitions and acceptance fixtures. Do not log or expose credentials while specifying these boundaries. No HTTP method, URL, cookie/JWT strategy or error schema has been approved by this document.

For Cinema Arena, agree room eligibility, nominations/bans, deck freeze, private ballots, two YES-only Priority Picks, Vote Lock acknowledgement, deadlines, Decision Conclusion, Final Cut and host confirmation without overrides. The unresolved production policies are centralized in [DECISIONS](DECISIONS.md); do not lift hardcoded Landing Page demonstration outcomes into server logic.

## Data and mock isolation

[heroArtwork.ts](../frontend/src/features/landing/heroArtwork.ts) provides curated local artwork; it is not a trending endpoint. A future movie-data/trending boundary requires an agreed backend contract and must not expose provider credentials in the frontend. [ArenaDemo](../frontend/src/features/landing/ArenaDemo.tsx) is simulated; QR visual preview is DEV-gated. Future mock adapters must be explicitly isolated/labelled and unable to establish real authentication or authoritative room results.

## User Preferences catalogue: temporary development integration

[MovieCatalogAdapter](../frontend/src/services/movieCatalog/movieCatalog.types.ts) separates onboarding from TMDB transport. Vite's server-only [middleware](../frontend/dev/tmdbProxy.ts) exposes a local `/__dev/catalog` prefix only during development. It permits catalogue GETs for genres, popular/search/discover movies, positive-ID movie details, image configuration, languages and regional provider lists. Unexpected operations/parameters, duplicate parameters, caller credentials and mutations are rejected. Adult results are suppressed where supported and filtered again in mapping; image URLs use HTTPS and fixed TMDB CDN sizes.

The browser never sends a TMDB credential. Requests go to the local prefix; the middleware adds an upstream Authorization header. Errors are sanitized, retries are bounded, Retry-After is respected within the local retry budget, and caches are bounded. Production must supply `configureMovieCatalog` with an approved Spring Boot-backed adapter; no Spring endpoint is invented. The dev proxy is not installed in a production build or Vite preview server.

### Local configuration

Create an ignored `frontend/.env.local` locally with `TMDB_API_KEY` set to the TMDB **API Read Access Token**. [The example](../frontend/.env.example) contains an empty placeholder only. Despite the requested variable name, this value is a Bearer read-access token accepted by TMDB API v3, not the short query-string API key. This avoids putting credentials in upstream URLs. Never use a VITE_ prefix, paste a credential into chat, or add one to source/docs. Restart `bun run dev` from `frontend/` after configuration. The development preview path is `/dev/onboarding` on that server.

With missing/unauthorized configuration, catalogue panels report an error and optional language/mood/habit collection still works; no live movie or genre response is fabricated. On 2026-12-08, live genres, Arrival search and India provider requests through the development proxy returned HTTP 200 with valid result arrays. These transport probes do not establish browser search/animation/poster behavior. Relevant official references: [application authentication](https://developer.themoviedb.org/docs/authentication-application), [image URL guidance](https://developer.themoviedb.org/docs/image-basics), [provider catalogue](https://developer.themoviedb.org/reference/watch-providers-movie-list), [attribution](https://developer.themoviedb.org/docs/faq).

## User Preferences persistence boundary

[OnboardingPreferenceAdapter](../frontend/src/features/onboarding/onboarding.types.ts) defines internal `load`, `saveDraft` and `complete` operations with user-scoped snapshots; these are not HTTP DTOs/endpoints. Drafts contain TMDB genre/favourite/provider IDs, language codes, SHIORI mood IDs, runtime, viewing company, region, progress and completion. `shiori.cinema-dna.preview.v1` stores only non-sensitive development-preview preferences. Production account preferences never fall back to local storage.

Member identity is rechecked before and after asynchronous operations. Client durable writes are serialized per user and dispatched writes settle before completion; cancelling UI interest is not treated as a backend rollback. The production adapter/server still must enforce ownership, version/idempotency protection, durable acknowledgements and monotonic completion. Unknown write outcomes and cross-tab/distributed concurrency remain backend contract concerns. Failed loads do not trigger overwriting autosaves, and completion requires both an acknowledged completed preference snapshot and a fresh completed server session. Configure this adapter and the existing AuthAdapter before real account onboarding is operational.

## TMDB attribution and licensing

User Preferences's Credits disclosure includes the required notice and an unmodified official logo downloaded from [TMDB's attribution page](https://www.themoviedb.org/about/logos-attribution): [logo source](https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg). Keep it subordinate to SHIORI branding and do not imply endorsement. TMDB's developer/commercial terms and artwork rights still require confirmation for the intended distribution. Existing authentication reference-component licensing remains separately unverified; this integration does not resolve it.

## User Dashboard catalogue/account extensions

The same catalogue adapter now optionally supports preference discovery, trailer metadata and per-movie regional availability. Its allowlist adds only `/movie/{id}/videos` and `/movie/{id}/watch/providers`; discovery accepts bounded genre/provider OR-lists, one original language per request, runtime bounds, region and pages 1–3. Adult/video suppression remains server-owned. Responses include actual synopsis/runtime; trailer URLs are constructed only for valid YouTube trailer keys and provider links only for HTTPS TMDB watch pages. JustWatch is explicitly attributed alongside TMDB. These are upstream TMDB operations, not invented Spring routes.

[App account boundaries](../frontend/src/features/app/app.services.ts) inject member profile, identity-scoped logout and personal movie read/set operations. No default adapter persists account actions. DEV preview actions are temporary in-memory preferences; production controls require a successful account state read and durable acknowledgement. Like/Dislike are exclusive and unrelated to Cinema Arena ballots. Remind/Rewatch remain unavailable.

Member identity/completion is checked before and after operations and before publishing combined profile/preferences. A mismatch invalidates the shell immediately. Personal mutations serialize per user/movie beyond UI cancellation; reads wait for dispatched writes. Unknown outcomes disable writes until reloading server state. Dispatched logout settles independently of a dialog, requires a fresh no-session result and invalidates the shell even on failure. The future backend must enforce expected identity, ownership, revisions/idempotency, durable ordering and cross-tab/session revocation. No actual account endpoints or production authentication are configured.
