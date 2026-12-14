# API contracts

## SENTINEL implemented administrative contract

The approved SENTINEL task establishes real `/api/admin` request/response contracts and a dedicated production HTTP adapter. [Exact endpoint/DTO/authorization table](SENTINEL.md#implemented-api-contract) is authoritative; the older generic AuthAdapter.adminSignIn(email) is compatibility source and is not used by active administrator routes. Member contracts below describe the current local integration; browser acceptance and production deployment remain separate.

All admin mutations require same-origin cookies and a fresh synchronizer token from GET `/api/admin/auth/csrf`, in `X-SENTINEL-CSRF`. ID/password/category POST returns only an expiring bound MFA challenge; server TOTP validation alone may issue a separate opaque HttpOnly session cookie. Category is never a grant; prefix never authorizes. Every session/protected operation resolves current status/MFA/version/role. Provisioning/status/audit are Super Admin-only, with recent MFA for sensitive mutations. Shared Neon/production/browser verification is not implied by isolated real HTTP tests.

ECLIPSE note (2026-12-10): current integration checkout 14435fd includes owner-merged backend source. The earlier absence statements below refer to bf3dee2. ECLIPSE changes authentication presentation only: AuthAdapter, validation policy, QR challenge/session authority and catalogue transport are byte-preserved. Development form previews validate input but issue no authentication requests; QR preview still renders an explicit non-scannable DEMO. No production session or backend contract is introduced.

The 2026-12-08 frontend snapshot and 2026-12-09 branch observations below are historical. On 2026-12-14, local source and isolated PostgreSQL-backed HTTP tests verified the member registration/login/session contract and same-origin frontend adapter. This is not a claim of browser completion, Neon access or production deployment.

The current integration checkout contains the backend implementation. The prior merged checkout and origin/backend snapshot remain historical evidence; [backend status](../backend/README.md) records current local verification and its limits.

## Current member authentication contract (local integration, 2026-12-14)

The Spring member realm uses same-origin session cookies, CSRF and server-loaded account identity. `GET /api/auth/csrf` returns Spring's token object and sets the raw `XSRF-TOKEN` cookie; mutating requests send that cookie value in `X-XSRF-TOKEN`. `GET /api/auth/terms` returns the configured terms version. In development only, this is an explicitly labelled fixture; production registration stays disabled until published terms are configured.

| Request | Contract | Result |
|---|---|---|
| `POST /api/auth/register` | `{ "fullName": string, "email": string, "password": string, "acceptedTerms": true, "termsVersion": string }` | `201` empty body; no session. User role/status are server-set; username and email verification remain null. Terms acceptance is inserted in the same transaction. Duplicate normalized email is generic `409`; invalid data/terms is `400`; unavailable terms is `503`. |
| `POST /api/auth/login` | `{ "email": string, "password": string }` | `204` empty body and server session only after successful USER authentication. Invalid, unknown, suspended and non-member credentials share generic `401`. Login rotates an existing anonymous session id and clears the prior CSRF token. |
| `GET /api/auth/me` | No request body; requires a current active member session | `200` `{ "kind":"member", "userId":"<database id>", "role":"USER", "onboardingComplete": boolean }`; values are loaded by immutable database id. Unauthenticated/invalidated session is `401`. |
| `POST /api/auth/logout` | Empty JSON body plus fresh CSRF header; requires the current member session | `204`; Spring invalidates the session and clears its cookie/token. |

Member email is trimmed and lowercased with `Locale.ROOT`; PostgreSQL V4 normalized uniqueness remains authoritative under races. Password registration enforces eight Unicode code points and at most 72 UTF-8 bytes; login applies only the BCrypt byte boundary, not the registration minimum. The legacy password hash and username remain untouched; member lookup is email-only. `termsVersion` must exactly match the server's configured current version. The frontend adapter maps only this server session to navigation; registration never creates an authenticated session.

The integration test ran with an explicit loopback Origin and isolated PostgreSQL HTTP server. The previously reported browser/Vite 403 remains unresolved as a historical browser failure: this result does not establish a real browser run through the Vite proxy or production edge.

## Historical backend branch observations

Read-only inspection of [AuthController](https://github.com/ZenX-Soumyadeep/shiori/blob/1f16fe8a19f273d78d77e357baf9ef05d77769ee/backend/src/main/java/com/shiori/auth/AuthController.java) and [SecurityConfig](https://github.com/ZenX-Soumyadeep/shiori/blob/1f16fe8a19f273d78d77e357baf9ef05d77769ee/backend/src/main/java/com/shiori/security/SecurityConfig.java) at pinned origin/backend **1f16fe8** establishes source declarations only:

| Branch source | Observed shape; not runtime-verified |
|---|---|
| `GET /api/auth/csrf` | Returns Spring CSRF token object |
| `POST /api/auth/register` | Username/email/password request, user response with numeric id, role/status and creation timestamp; 201 declared |
| `POST /api/auth/login` | `usernameOrEmail`/password; creates/persists a security context in the HTTP session and returns message/username/role |
| `GET /api/auth/me` | Returns message/username/role; no immutable userId or onboarding-completion field in this response |
| `/api/auth/logout` security configuration | Invalidates session, clears authentication and deletes JSESSIONID; method/CSRF/client behavior still requires agreement and runtime verification |

Those pinned declarations predate the current local member implementation. They are retained as historical source evidence and must not be treated as current runtime behavior.

## Current authentication boundary

Source: [AuthAdapter types](../frontend/src/features/auth/auth.types.ts), [service wiring](../frontend/src/features/auth/auth.service.ts) and [Spring adapter](../frontend/src/features/auth/springAuthAdapter.ts). `main.tsx` configures the real same-origin member adapter before rendering. This local transport integration does not mean browser, external provider or production acceptance has passed.

| Existing boundary | Declared responsibility |
|---|---|
| `getServerSession(signal)` | Return a backend-confirmed member/admin session or null |
| `memberSignIn(input, signal)` | Email and password; phone values are rejected by the Spring member adapter |
| `register(input, signal)` | Full name, email, password, explicit acceptance and fetched `termsVersion`; no username or phone |
| `getRegistrationTerms(signal)` | Optional adapter boundary mapped to `GET /api/auth/terms`; production registration remains unavailable without published terms |
| `requestPasswordReset(input, signal)` | Email-based reset request |
| `readResetContext(url)` / `resetPassword(input, signal)` | Adapter-defined reset context and new password; no assumed token parameter name |
| `beginGoogle(signal)` | Backend/provider-controlled Google sign-in boundary |
| `adminSignIn(input, signal)` | Separate admin credentials; next session or MFA challenge |
| `continueAdminMfa?(challengeId, signal)` | Optional real backend/provider verification |
| `passkey?` | Optional `PasskeyAdapter` (`isAvailable?`, `requestOptions`, `verify`, `cancel?`); absent leaves WebAuthn sign-in unavailable |
| `passkeyManagement?` | Optional `PasskeyManagementAdapter` (`listCredentials`, `startRegistration`, `finishRegistration`, `cancelRegistration?`, `renameCredential`, `revokeCredential`, optional reauth step-ups); absent leaves passkey enrollment and management unavailable |
| `destinations`, `termsUrl`, optional `passwordPolicy` | Approved integration configuration; no implemented destination screens implied |

Member `ServerSession` includes `userId` and `onboardingComplete`; admin session includes `userId`. Session completion must perform a fresh server lookup and validate expected member/admin kind before navigating (rejecting admin sessions in member passkey flows). Form feedback, native passkey assertions/registrations without server confirmation, a timer or a local role must never create authentication.

R03 & R04 (2026-12-13) replace the obsolete proprietary member QR boundary (`QrSignIn.tsx`, `AuthAdapter.qr`) and unimplemented phone-login proposals `[Superseded]` with standards-compatible native WebAuthn passkey authentication (`PasskeyAdapter`) and authenticated member passkey enrollment & credential management (`PasskeyManagementAdapter`). Because `frontend/worker.mjs` proxies only `/api/auth/` and `/api/admin/` and `frontend/wrangler.jsonc` sets `run_worker_first` to `["/api", "/api/*"]`, future Spring Security 7.2 WebAuthn passkey authentication, registration and management endpoints must live under `/api/auth/webauthn/...` (not default `/webauthn/...` or `/login/webauthn`), require `X-XSRF-TOKEN` + `Cache-Control: no-store`, enforce canonical unpadded base64url + `userVerification: "required"` + `residentKey: "required"` + `attestation: "none"`, scope cancellation to `{ challengeId }`, and return JSON responses rather than HTTP redirects. Exact R03/R04 proposals, R03 contract reconciliations, `credType` vs `type` boundary isolation, recent-authentication step-up and server-enforced last-passkey lockout requirements are documented in [R04 audit details](../AUTHENTICATION_FRONTEND_AUDIT.md#r04-passkey-enrollment-and-credential-management) and [R03 audit details](../AUTHENTICATION_FRONTEND_AUDIT.md#r03-native-webauthn-frontend-engineering).

## Historical authentication proposals (superseded where noted)

- The earlier proposal for email/phone member login and mandatory phone/country registration is superseded by the current email-only login and optional/later phone collection. Remember-me persistence is not implemented.

- Format validation is not ownership verification. Email verification and phone OTP remain deferred. The current member registration password policy is eight Unicode code points minimum and at most 72 UTF-8 bytes; administrator policy remains independent.

- Recovery links, reset context, expiry, one-time use and credential changes are server-controlled. Do not assume endpoint paths, request/response fields or token query names from UI routes.

- Native WebAuthn passkey sign-in uses server-generated expiring single-use challenges (`>= 16` bytes), browser/OS credential selection via `navigator.credentials.get()`, serialized assertion verification, and a fresh `getServerSession` confirmation before navigation. Proprietary member QR sign-in has been retired; cross-device passkey flows rely on native browser/OS WebAuthn support rather than custom QR polling.

- Backend Spring Security must enforce administrator identity, authorization and MFA where required. Admin route separation and frontend checks do not confer privileges. No client-selected administrator role is allowed.

## Contract agreement before a functional module

Agree actual transport/endpoints, input/output types, field/error semantics, identity/permission checks, session and CSRF behavior, cancellation/retry/idempotency rules where relevant, authoritative deadlines/transitions and acceptance fixtures. Do not log or expose credentials while specifying these boundaries. No HTTP method, URL, cookie/JWT strategy or error schema has been approved by this document.

For Arena, agree room eligibility, nominations/bans, deck freeze, private ballots, two YES-only Priority Picks, Vote Lock acknowledgement, deadlines, final review, bounded repair, Final Cut and host confirmation without overrides. The unresolved production policies are centralized in [DECISIONS](DECISIONS.md); do not lift hardcoded landing-demo outcomes into server logic.

## Data and mock isolation

[heroArtwork.ts](../frontend/src/features/landing/heroArtwork.ts) provides curated local artwork; it is not a trending endpoint. A future movie-data/trending boundary requires an agreed backend contract and must not expose provider credentials in the frontend. [ArenaDemo](../frontend/src/features/landing/ArenaDemo.tsx) is simulated; QR visual preview is DEV-gated. Future mock adapters must be explicitly isolated/labelled and unable to establish real authentication or authoritative room results.

## Cinema DNA catalogue: temporary development integration

[MovieCatalogAdapter](../frontend/src/services/movieCatalog/movieCatalog.types.ts) separates onboarding from TMDB transport. Vite's server-only [middleware](../frontend/dev/tmdbProxy.ts) exposes a local `/__dev/catalog` prefix only during development. It permits catalogue GETs for genres, popular/search/discover movies, positive-ID movie details, image configuration, languages and regional provider lists. Unexpected operations/parameters, duplicate parameters, caller credentials and mutations are rejected. Adult results are suppressed where supported and filtered again in mapping; image URLs use HTTPS and fixed TMDB CDN sizes.

The browser never sends a TMDB credential. Requests go to the local prefix; the middleware adds an upstream Authorization header. Errors are sanitized, retries are bounded, Retry-After is respected within the local retry budget, and caches are bounded. Production must supply `configureMovieCatalog` with an approved Spring Boot-backed adapter; no Spring endpoint is invented. The dev proxy is not installed in a production build or Vite preview server.

### Local configuration

Create an ignored `frontend/.env.local` locally with `TMDB_API_KEY` set to the TMDB **API Read Access Token**. [The example](../frontend/.env.example) contains an empty placeholder only. Despite the requested variable name, this value is a Bearer read-access token accepted by TMDB API v3, not the short query-string API key. This avoids putting credentials in upstream URLs. Never use a VITE_ prefix, paste a credential into chat, or add one to source/docs. Restart `bun run dev` from `frontend/` after configuration. The development preview path is `/dev/onboarding` on that server.

With missing/unauthorized configuration, catalogue panels report an error and optional language/mood/habit collection still works; no live movie or genre response is fabricated. On 2026-12-08, live genres, Arrival search and India provider requests through the development proxy returned HTTP 200 with valid result arrays. These transport probes do not establish browser search/animation/poster behavior. Relevant official references: [application authentication](https://developer.themoviedb.org/docs/authentication-application), [image URL guidance](https://developer.themoviedb.org/docs/image-basics), [provider catalogue](https://developer.themoviedb.org/reference/watch-providers-movie-list), [attribution](https://developer.themoviedb.org/docs/faq).

## Cinema DNA preference boundary

[OnboardingPreferenceAdapter](../frontend/src/features/onboarding/onboarding.types.ts) defines internal `load`, `saveDraft` and `complete` operations with user-scoped snapshots; these are not HTTP DTOs/endpoints. Drafts contain TMDB genre/favourite/provider IDs, language codes, SHIORI mood IDs, runtime, viewing company, region, progress and completion. `shiori.cinema-dna.preview.v1` stores only non-sensitive development-preview preferences. Production account preferences never fall back to local storage.

Member identity is rechecked before and after asynchronous operations. Client durable writes are serialized per user and dispatched writes settle before completion; cancelling UI interest is not treated as a backend rollback. The production adapter/server still must enforce ownership, version/idempotency protection, durable acknowledgements and monotonic completion. Unknown write outcomes and cross-tab/distributed concurrency remain backend contract concerns. Failed loads do not trigger overwriting autosaves, and completion requires both an acknowledged completed preference snapshot and a fresh completed server session. Configure this adapter and the existing AuthAdapter before real account onboarding is operational.

## TMDB attribution and licensing

Cinema DNA's Credits disclosure includes the required notice and an unmodified official logo downloaded from [TMDB's attribution page](https://www.themoviedb.org/about/logos-attribution): [logo source](https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg). Keep it subordinate to SHIORI branding and do not imply endorsement. TMDB's developer/commercial terms and artwork rights still require confirmation for the intended distribution. Existing PRISM reference-component licensing remains separately unverified; this integration does not resolve it.

## AURA catalogue/account extensions

The same catalogue adapter now optionally supports preference discovery, trailer metadata and per-movie regional availability. Its allowlist adds only `/movie/{id}/videos` and `/movie/{id}/watch/providers`; discovery accepts bounded genre/provider OR-lists, one original language per request, runtime bounds, region and pages 1–3. Adult/video suppression remains server-owned. Responses include actual synopsis/runtime; trailer URLs are constructed only for valid YouTube trailer keys and provider links only for HTTPS TMDB watch pages. JustWatch is explicitly attributed alongside TMDB. These are upstream TMDB operations, not invented Spring routes.

[App account boundaries](../frontend/src/features/app/app.services.ts) inject member profile, identity-scoped logout, personal movie read/set operations and optional `PasskeyManagementAdapter` (`configurePasskeyManagementAdapter`, falling back to `AuthAdapter.passkeyManagement`). No default adapter persists account actions or passkeys. DEV preview actions are temporary in-memory preferences (and preview passkey management remains unavailable); production controls require a successful account state read and durable server acknowledgement. Like/Dislike are exclusive and unrelated to Arena ballots. Remind/Rewatch remain unavailable.

Member identity/completion is checked before and after operations and before publishing combined profile/preferences. A mismatch invalidates the shell immediately. Personal mutations serialize per user/movie beyond UI cancellation; reads wait for dispatched writes. Unknown outcomes disable writes until reloading server state. Dispatched logout settles independently of a dialog, requires a fresh no-session result and invalidates the shell even on failure. The member `/api/auth/me` and `/api/auth/logout` endpoints are implemented and locally tested; app profile and personal movie persistence endpoints remain unconfigured, and production authentication/browser acceptance is not established.
