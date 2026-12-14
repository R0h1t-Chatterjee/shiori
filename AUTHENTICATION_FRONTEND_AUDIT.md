# Authentication frontend audit: work in progress

## R04: passkey enrollment and credential management

R04 implements authenticated member passkey enrollment and credential management inside AURA's existing profile overlay (`UtilityOverlay.tsx`, backed by `PasskeyManagementSection.tsx`, `passkeyManagement.ts`, and `passkey.ts`). **Production passkey enrollment and management remain unavailable**: `configurePasskeyManagementAdapter` and `AuthAdapter.passkeyManagement` default to `null` (fail closed), no production backend Java/PostgreSQL/Worker files were modified, and all real credential persistence, step-up verification, and account-recovery checks require a future authorized backend milestone.

### Severity-classified findings (EXPOSE & Devil's Advocate)

| Severity | Finding | Resolution / current status |
|---|---|---|
| Critical | AURA's account overlay (`UtilityOverlay.tsx`, `kind="profile"`) only exposed a disabled `"Account settings · pending"` placeholder with no enrollment or credential-management boundary. | Replaced the placeholder with `PasskeyManagementSection.tsx` inside the existing `GlassOverlay` (`wide` profile layout, Obsidian/Graphite/Amber/Platinum/Titanium + Poppins), preserving unconfigured and DEV preview fail-closed states without introducing a duplicate settings page. |
| Critical | Client-side `navigator.credentials.create()` or optimistic UI updates after revoke/rename could mislead users into assuming passkeys were enrolled or deleted when server verification, session confirmation, or lockout checks failed. | `createPasskeyManagementController` enforces fresh `getServerSession` verification before starting, after native creation, and after every mutation, never displays unconfirmed credentials, and explains when a native credential was created (or server-revoked) that it was not automatically removed from the user's device or password manager. |
| High | Concurrent clicks, slow `startRegistration` replies, expired sessions, or rapid account switches could leak a prior member's cached passkeys or complete enrollment on the wrong account. | Added monotonic `opId` generation tokens, dedicated `AbortController`s, `setUserId` immediate inventory wipe + ceremony abort + `onSessionInvalidated`, strict `inventory.userId === expectedUserId` checks (`ACCOUNT_CHANGED`), and single-dispatch `cancelRegistration(challengeId)`. |
| High | R03's initial proposed backend contracts contained documentation contradictions that could propagate into server implementation: padded `<base64url>==` challenge example, `"userVerification": "preferred"` on passwordless options, under-specified `challengeId` cancellation scoping, ambiguous `credType` location, and unmarked historical member QR/phone proposals. | Reconciled in Section 11 fixes below and in the updated R03 contract section & [API-CONTRACTS](docs/API-CONTRACTS.md): canonical unpadded RFC 4648 base64url throughout, `"userVerification": "required"`, ceremony-scoped `{ challengeId }` cancellation, W3C-standard frontend core with `credType` adaptation isolated at the future Spring transport boundary, strict `ServerSession` schema requirements, and `[Superseded]` markings on historical proprietary member QR/phone notes without deleting historical evidence. |
| High | Spring Security 7.2 compatibility & Worker routing gaps remain unimplemented on the server: cached JARs in `~/.m2` (`spring-security-web:7.2.0`, `spring-security-config:7.2.0`) define `WebAuthnConfigurer` (`spring-security-webauthn.js` expects `{ publicKey: { credential, label } }` and `credType`), `spring-security-webauthn:7.2.0` is not declared in `backend/pom.xml` (and offline `mvn -o` resolution failed in sandbox due to `~/.m2/.locks`), `frontend/worker.mjs` only proxies `/api/auth/*` and `/api/admin/*`, and `AuthController.java`'s `GET /api/auth/me` lacks `userId` and `onboardingComplete`. | Documented as explicit backend integration blockers; proposed endpoints stay under `/api/auth/webauthn/...`, recent-authentication / lockout / CSRF enforcement remain mandatory backend requirements, and `AuthAdapter.getServerSession` continues to fail closed on incomplete session DTOs or admin sessions. |
| Medium | Platform authenticator checks (`isUserVerifyingPlatformAuthenticatorAvailable()`) could falsely lock out external FIDO2 security keys or hybrid/synced passkeys, and guessing device/OS names from transports could misrepresent multi-device synced passkeys. | Capability detection gates only on `window.isSecureContext`, `PublicKeyCredential`, `navigator.credentials.create()`, and a configured management adapter; `PasskeyManagementSection` displays only server-supplied metadata (`label`, `createdAt`, `lastUsedAt`, `backedUp` badge as `"Synced passkey"` vs `"Device-bound passkey"` when explicitly provided). |

### Exact modified and created files (R04)

- Created application source:
  - [frontend/src/features/auth/passkeyManagement.ts](frontend/src/features/auth/passkeyManagement.ts)
  - [frontend/src/features/app/PasskeyManagementSection.tsx](frontend/src/features/app/PasskeyManagementSection.tsx)
- Modified application source:
  - [frontend/src/features/auth/passkey.ts](frontend/src/features/auth/passkey.ts) (exported shared RFC 4648 base64url / validator / capability helpers and added `credentialsCreate`, `parseCreationOptionsFromJSON`, and management error codes)
  - [frontend/src/features/auth/auth.types.ts](frontend/src/features/auth/auth.types.ts) (added optional `passkeyManagement?: PasskeyManagementAdapter`)
  - [frontend/src/features/app/app.services.ts](frontend/src/features/app/app.services.ts) (added `configurePasskeyManagementAdapter`, `getPasskeyManagementAdapter`, `hasPasskeyManagementAdapter`, exported `notifyMemberSessionChanged`)
  - [frontend/src/features/app/UtilityOverlay.tsx](frontend/src/features/app/UtilityOverlay.tsx) (integrated `<PasskeyManagementSection>` inside `kind === "profile"` with `wide` overlay layout)
  - [frontend/src/styles/app-shell.css](frontend/src/styles/app-shell.css) (AURA passkey section, list rows, inline confirmation, reauth form, and danger-action styles)
- Created tests:
  - [frontend/tests/passkey-management.test.tsx](frontend/tests/passkey-management.test.tsx)
- Updated documentation:
  - [AUTHENTICATION_FRONTEND_AUDIT.md](AUTHENTICATION_FRONTEND_AUDIT.md)
  - [docs/API-CONTRACTS.md](docs/API-CONTRACTS.md)
  - [docs/REPOSITORY-MAP.md](docs/REPOSITORY-MAP.md)
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
  - [CHANGELOG.md](CHANGELOG.md)
- Preserved untouched: all prior `auth-frontend-refinement` R03 work, backend Java source, PostgreSQL schema, Flyway migrations, Azure/Neon/Cloudflare/Wrangler/Worker configuration, TMDB integration, SENTINEL TOTP/admin authentication, PRISM/ECLIPSE animations, Google OAuth, password recovery, and Git refs.

### Registration & credential management architecture

`PasskeyManagementAdapter` (`passkeyManagement.ts`, injectable via `configurePasskeyManagementAdapter` in `app.services.ts` with fallback to `AuthAdapter.passkeyManagement`) remains unconfigured (`null`) by default:

- `isAvailable?(signal: AbortSignal): Promise<boolean>`
- `listCredentials(userId: string, signal: AbortSignal): Promise<PasskeyCredentialInventory>` — expects backend-owned `{ userId, credentials, reauthenticationRequired?, recoveryPosture? }`, verifying `inventory.userId === expectedUserId`.
- `startRegistration({ userId }, signal: AbortSignal): Promise<WebAuthnCreationOptionsJSON | PasskeyCreationChallenge>` — obtains server-generated creation options and optional `challengeId`.
- `finishRegistration({ userId, credential, label?, challengeId? }, signal: AbortSignal): Promise<PasskeyCredentialSummary | void>` — sends W3C `RegistrationResponseJSON` and optional sanitized label (`<= 64` chars).
- `cancelRegistration?(challengeId: string, signal: AbortSignal): Promise<void>` — best-effort server cleanup scoped strictly to that `challengeId`.
- `renameCredential({ userId, credentialId, label }, signal: AbortSignal): Promise<PasskeyCredentialSummary | void>`
- `revokeCredential({ userId, credentialId }, signal: AbortSignal): Promise<void>` — server determines last-credential lockout eligibility and step-up reauthentication requirements; any server denial triggers `PasskeyProblem` / `PasskeyReauthRequiredError`.
- `reauthenticateWithPassword?` / `reauthenticateWithPasskey?` — step-up verification triggered only when server signals `REAUTH_REQUIRED` (`PasskeyReauthRequiredError`), clearing plaintext password state synchronously before async dispatch and before automatically retrying the queued action once.

### Native WebAuthn registration parsing & serialization

- **Creation options (`parseCreationOptionsFromJSON` in `passkeyManagement.ts`)**: validates unpadded base64url `challenge` (`>= 16` bytes), `rp.{ name, id? }`, `user.{ id, name, displayName }` (`user.id` non-empty unpadded base64url opaque handle <= 64 bytes), `pubKeyCredParams` entries (`type: "public-key"`, integer `alg`), optional `excludeCredentials`, `authenticatorSelection` (`residentKey`, `authenticatorAttachment`, `userVerification`, `requireResidentKey`), `attestation` (`none | indirect | direct | enterprise`), `timeout`, and plain-object `extensions`. Feature-detects `PublicKeyCredential.parseCreationOptionsFromJSON` and falls back to `decodeBase64url`.
- **Registration response (`serializeRegistrationCredential`)**: rejects `null`, non-`PublicKeyCredential` objects, assertion responses (`signature`), and empty `id`/`rawId`/`attestationObject`/`clientDataJSON`. Feature-detects `credential.toJSON()` and falls back to chunk-safe `encodeBase64url`, normalizing `id`, `rawId`, `type: "public-key"`, `authenticatorAttachment`, `response.{ attestationObject, clientDataJSON, transports }`, and `clientExtensionResults`.

### Enrollment & management lifecycle state machine

`PasskeyEnrollmentState` exposes all eleven states:

`idle` | `unsupported` | `unavailable` | `reauthentication-required` | `requesting-options` | `awaiting-native` | `verifying-registration` | `refreshing-credentials` | `completed` | `cancelled` | `failed`

- Enforces single active operation (`busy` blocks duplicate submissions across load/enroll/rename/revoke/reauth).
- Every `await` boundary verifies `!disposed`, monotonic `opId`, `!controller.signal.aborted`, and authoritative `member` session matching `currentUserId` (rejecting `admin` sessions and missing/switched accounts).
- Unmount, `dispose()`, `cancel()`, or `setUserId()` immediately aborts the active `AbortController`, clears credential cache, fires `cancelRegistration(challengeId)` at most once if unverified, and never restarts automatically after native `NotAllowedError` / `AbortError`.

### Proposed passkey security policy & backend contracts (NOT implemented)

**Proposed security policy**: discoverable credentials (`authenticatorSelection: { residentKey: "required", userVerification: "required" }`, no restrictive `authenticatorAttachment` filter unless product policy changes), `attestation: "none"` default, opaque random server `user.id` handles (`16–64` bytes, never emails/SQL integers), excluding existing active `excludeCredentials` by ID, and backend enforcement via Spring Security / server persistence (`residentKey`/`UV` browser options are hints that the backend must verify in `authenticatorData` flags `UP` & `UV`).

**Proposed `/api/auth/webauthn/*` endpoints** (aligned with `frontend/worker.mjs` proxying `/api/auth/*`, `X-XSRF-TOKEN` SPA CSRF, `Cache-Control: no-store`, same-origin `HttpOnly; Secure` session cookies, authenticated member session required, `ADMIN` sessions rejected with `403`):

1. `GET /api/auth/webauthn/credentials` (`200 OK`): `{ "userId": string, "credentials": [{ "id": string, "label": string, "createdAt": string, "lastUsedAt"?: string | null, "backedUp"?: boolean, "transports"?: string[] }], "recoveryPosture": { "hasPassword": boolean, "hasGoogle": boolean, "canRevokeLastPasskey": boolean } }`.
2. `POST /api/auth/webauthn/register/options` (`200 OK`, requires fresh auth; may return `428 Precondition Required` / `{ "code": "REAUTH_REQUIRED", "challengeId": string, "methods": ["password" | "passkey"] }`): returns `{ "challengeId": string, "publicKey": PublicKeyCredentialCreationOptionsJSON }` with unpadded base64url `challenge` (`>= 16`–`32` bytes), `rp: { "id": "shiori.cinema-labs.workers.dev", "name": "SHIORI" }`, `user.id` opaque unpadded base64url handle, `authenticatorSelection: { "residentKey": "required", "userVerification": "required" }`, `attestation: "none"`, `excludeCredentials`.
3. `POST /api/auth/webauthn/register` (`201 Created` or `200 OK`): accepts `{ "challengeId": string, "credential": RegistrationResponseJSON, "label"?: string }`, atomically consumes `challengeId`, checks exact origin `https://shiori.cinema-labs.workers.dev` and RP ID `shiori.cinema-labs.workers.dev`, verifies `UP` + `UV`, stores credential (`user_credentials` columns in `spring-security-web-7.2.0` include `credential_id`, `user_entity_user_id`, `public_key`, `signature_count`, `uv_initialized`, `backup_eligible`, `authenticator_transports`, `public_key_credential_type`, `backup_state`, `attestation_object`, `attestation_client_data_json`, `created`, `last_used`, `label`), returns sanitized credential summary; returns generic `400`/`401`/`409` on expired/reused/malformed/duplicate registration.
4. `PATCH /api/auth/webauthn/credentials/{credentialId}` (`200 OK`): validates credential ownership by authenticated `userId`, updates `label`, returns updated summary.
5. `DELETE /api/auth/webauthn/credentials/{credentialId}` (`204 No Content`): validates recent-authentication age (`428` / `REAUTH_REQUIRED` if stale), verifies credential ownership (`404`/`403`), checks alternative recovery/auth methods so final passkey removal cannot lock out a passwordless/Google-less member (`409 Conflict` / `LAST_CREDENTIAL_PROTECTED`), revokes credential server-side, and records audit log.
6. `POST /api/auth/webauthn/reauth/password` & `POST /api/auth/webauthn/reauth/passkey` (`200 OK` / `204 No Content`): validates recent step-up tied to `{ challengeId }` and updates session step-up timestamp without changing primary session identity.
7. `POST /api/auth/webauthn/cancel` (`204 No Content`): requires non-empty `{ "challengeId": string }` matching the caller's HTTP session and pending ceremony ID so cancelling an aborted/old request never invalidates a newer or unrelated ceremony.

**Reconciled R03 contract inconsistencies (Section 11 A–F)**:
- **A (Base64url)**: Canonical **unpadded** base64url everywhere; removed contradictory `==` padding in R03's example below.
- **B (User verification)**: Unified on `"userVerification": "required"` for both authentication and enrollment.
- **C (Ceremony binding)**: `challengeId` binds start -> verify -> cancel per ceremony so cancellation targets only the specific aborted challenge ID.
- **D (Session schema)**: `GET /api/auth/me` must be extended in future backend work with `{ kind: "member", userId, onboardingComplete }`; existing backend gap does not relax frontend checks.
- **E (Spring Security DTO compatibility)**: `spring-security-web-7.2.0.jar`'s `spring-security-webauthn.js` posts `{ publicKey: { credential, label } }` and `credType` to `/webauthn/register`. Frontend core (`passkey.ts`, `passkeyManagement.ts`) stays W3C `type: "public-key"` standard; any future Spring HTTP adapter translates at the transport boundary after verifying the runtime `WebauthnJacksonModule` mapper.
- **F (Historical contracts)**: Earlier member proprietary QR polling and unimplemented phone login proposals below are explicitly marked `[Superseded by R03/R04]` while preserving historical audit evidence.

**Spring Boot dependency note**: `backend/pom.xml` uses `spring-boot-starter-parent:4.2.0` (`spring-security-web` / `config:7.2.0` JARs inspected in `~/.m2`), while `org.springframework.security:spring-security-webauthn:7.2.0` is absent from `backend/pom.xml` and offline Maven dependency resolution failed in this environment (`~/.m2/.locks` channel permission failure). Confirm dependency resolution in an authorized backend build milestone before writing adapter HTTP calls.

### Automated test results (R04)

Executed after final edits (`frontend/`):
- `bun run typecheck`: PASS (`tsc --noEmit`, 0 diagnostics).
- `bun run test`: PASS (**275 tests, 15,761 assertions, 0 failures** across 25 files, including 13 focused R04 controller/serialization/UI/security tests in `passkey-management.test.tsx` alongside preserved R03 sign-in and SENTINEL suites).
- `bun run build`: PASS (`tsc --noEmit && vite build`, 266 modules transformed).
- `git diff --check`: PASS.
- `bun run docs:check`: reports only the 9 pre-existing unrelated errors (0 new map/link/heading errors).

### Browser verification results (R04)

Executed in headless Chromium `159.0.8154.58` over `http://localhost:<port>`:
- **Production build (`frontend/dist`)**: `/login` Passkey panel rendered `data-auth-state="unavailable"`, disabled CTA `"Continue with passkey · unavailable"`, enabled `"← Use password instead"` fallback, zero `navigator.credentials.get`/`create` invocations; unauthenticated `/app/home` redirected cleanly to `/login`.
- **Isolated `UtilityOverlay kind="profile"` (`PasskeyManagementSection`)**:
  - Unconfigured mode rendered `data-passkey-management-state="unavailable"`, disabled `"Add passkey · unavailable"`, zero fabricated credentials, zero `navigator.credentials.create` calls, zero horizontal overflow at `1440×900`.
  - Configured isolated test fixture + CDP Virtual Authenticator (`ctap2`, `internal`, `hasResidentKey: true`, `hasUserVerification: true`, `automaticPresenceSimulation: true`):
    - Keyboard Tab/Enter submitted `"Browser Key 1"`, invoking real `navigator.credentials.create()` (`parseCreationOptionsFromJSON`, `toJSON()`), persisting resident credential in CDP (`isResidentCredential: true`), and refreshing the UI list.
    - Subsequent R03 `createPasskeyController.start()` executed real `navigator.credentials.get()` (`allowCredentials: []`), matched the exact newly enrolled virtual credential ID, confirmed session, and triggered `/app/home` navigation.
    - Renamed credential via UI to `"Desk Passkey"`.
    - With `automaticPresenceSimulation: false` holding `credentials.create()` pending, `Escape` closed the overlay, aborted cleanly, and invoked server `cancelRegistration(challengeId)` without adding a credential.
    - Simulated server rejection after native `credentials.create()` entered `failed` state with explicit non-removal warning and zero new entries in inventory.
    - Clicking `"Remove"` displayed the non-device-deletion warning, `"Keep passkey"` restored focus to `button[data-passkey-action="remove"]`, `"Confirm remove"` triggered inline `reauthentication-required`, password step-up succeeded, and list emptied honestly.
    - Verified `390×844` mobile layout (`scrollWidth: 390 === innerWidth: 390`) for both populated and empty states, and `Escape` dialog dismissal.
- **Physical device & browser caveat**: Virtual authenticator verification in headless Chromium does **not** certify physical hardware keys (YubiKey/USB/NFC), iOS/macOS Touch ID / Face ID, Android Credential Manager, Windows Hello, Firefox, Safari, or cross-device caBLE/hybrid QR flows.

### Remaining backend blockers

- No Spring Security `spring-security-webauthn` endpoints, PostgreSQL credential tables, Flyway migrations, or `GET /api/auth/me` `userId`/`onboardingComplete` fields exist in this checkout; production `configurePasskeyManagementAdapter` and `configureAuthAdapter` stay `null`.

## R03: native WebAuthn frontend engineering

R03 completes the frontend native WebAuthn passkey authentication engineering and connects the frozen ECLIPSE passkey reveal (`PasskeyPanel.tsx`) to an injectable typed passkey controller (`passkey.ts`) and authoritative member session verification (`auth.service.ts`). **Production passkey authentication remains unavailable**: no backend WebAuthn adapter is registered (`getAuthAdapter()` starts `null`), backend Java/PostgreSQL/Worker files were not modified, and all real credential verification and session issuance require a future authorized backend milestone.

### Severity-classified findings (EXPOSE & Devil's Advocate)

| Severity | Finding | Resolution / current status |
|---|---|---|
| Critical | `PasskeyPanel.tsx` had a hardcoded disabled button (`Continue with passkey · unavailable`) and was completely disconnected from `passkey.ts`. | Connected `PasskeyPanel` to `createPasskeyController`, preserving particle reveal/reverse, anchor remeasurement, occlusion clearing, keyboard focus, and password fallback. |
| Critical | Preliminary `PasskeyAdapter` accepted browser-decoded `PublicKeyCredentialRequestOptions` and raw `PublicKeyCredential` objects instead of JSON transport DTOs, lacked native `parseRequestOptionsFromJSON()`/`toJSON()` feature detection, had no fallback base64url decoder/encoder, and never checked authoritative member sessions. | Redesigned `PasskeyAdapter` around JSON WebAuthn transport (`WebAuthnRequestOptionsJSON` / `PasskeyOptionsChallenge` and `WebAuthnAuthenticationResponseJSON`), added strict schema/challenge validation (`>= 16` bytes), feature-detected native WebAuthn JSON helpers with RFC 4648 base64url fallbacks, and mandated `completeConfirmedAuthentication(adapter, "member", ...)` before navigation. |
| Critical | Cloudflare Worker routing (`frontend/worker.mjs`, `frontend/wrangler.jsonc`) only executes worker logic first for `/api` and `/api/*` and only proxies `/api/auth/` and `/api/admin/` to `SHIORI_BACKEND`. Spring Security's default WebAuthn routes (`/webauthn/authenticate/options`, `/login/webauthn`) would bypass the proxy and receive SPA `index.html` (`200 OK`) on `https://shiori.cinema-labs.workers.dev`. | Documented as a required backend contract adjustment: Spring Security WebAuthn endpoints must be mounted under `/api/auth/webauthn/...` and permitted/CSRF-integrated in `SecurityConfig.java` without altering existing Worker routing in this phase. |
| High | Obsolete proprietary member QR implementation (`QrSignIn.tsx`, `QrChallenge`, `QrUpdate`, `QrStatus`, `AuthAdapter.qr`, `data-view="qr"`, and ~180 lines of QR-only CSS) remained in the repository despite being superseded by WebAuthn passkeys. | Audited every reference across `src/`, `tests/`, and `docs/`; retired `QrSignIn.tsx`, `AuthAdapter.qr`, QR challenge types, and QR-only CSS while preserving SENTINEL TOTP enrollment QR (`SentinelAuth.tsx`), `.prism-eyebrow` (`ControlRoom.tsx`), `.prism-demo-controls`, and migrated coverage. |
| High | Resolved backend dependencies (`spring-boot-starter-parent` 4.2.0 / `spring-security-web` 7.2.0 / `spring-security-config` 7.2.0) include `WebAuthnConfigurer` in `spring-security-config`, while runtime WebAuthn filter/API classes live in `org.springframework.security:spring-security-webauthn:7.2.0` (absent from `backend/pom.xml`). Furthermore, `spring-security-web-7.2.0.jar`'s bundled `spring-security-webauthn.js` submits `credType` rather than standard `type` on `/login/webauthn`. | Documented in Spring Security compatibility findings; frontend controller outputs W3C standard `AuthenticationResponseJSON` (`type: "public-key"`), isolating any future Spring Security DTO adaptation inside the unimplemented HTTP adapter. |
| High | Aborting an active operation via `cancel()`/`dispose()` could fire `adapter.cancel(challengeId)` twice if the pending promise later settled after cancellation, and late `requestOptions`/`credentials.get`/`verify`/`getServerSession` resolutions could race with closure or password fallback. | Added `opId` generation tokens, `AbortController` propagation, single-dispatch `cancelledSent` tracking, and immediate `controller.cancel()` on `← Use password instead`, dialog closure (`active = false`), mode switches, and unmount. |
| Medium | `PasskeyPanel` `.prism-passkey p` CSS rule (`color: var(--titanium)`) overrode `.prism-notice` foreground contrast (`var(--platinum)`), and `ResizeObserver` did not observe `copy.current` when dynamic error/status text changed occlusion geometry. | Scoped `.prism-passkey p:not(.prism-notice)` and observed `copy.current` with the existing `ResizeObserver` without spawning a second RAF or altering animation timing. |
| Medium | Inspecting `backend/src/main/java/com/shiori/auth/AuthController.java` confirms `GET /api/auth/me` currently returns `LoginResponse(message, username, role)` without an immutable `userId` or `onboardingComplete` boolean required by `ServerSession`, and `SecurityConfig.java` lacks WebAuthn endpoints. | Recorded as an unagreed backend gap; frontend continues to require a valid `member` session with non-empty `userId` and boolean `onboardingComplete` and rejects `admin` sessions. |

### Exact modified and removed files

- Modified application source:
  - [frontend/src/features/auth/passkey.ts](frontend/src/features/auth/passkey.ts)
  - [frontend/src/features/auth/PasskeyPanel.tsx](frontend/src/features/auth/PasskeyPanel.tsx)
  - [frontend/src/features/auth/auth.types.ts](frontend/src/features/auth/auth.types.ts)
  - [frontend/src/features/auth/auth.service.ts](frontend/src/features/auth/auth.service.ts)
  - [frontend/src/features/auth/AuthDialog.tsx](frontend/src/features/auth/AuthDialog.tsx)
  - [frontend/src/features/auth/AuthForm.tsx](frontend/src/features/auth/AuthForm.tsx)
  - [frontend/src/pages/public/DevelopmentPreview.tsx](frontend/src/pages/public/DevelopmentPreview.tsx)
  - [frontend/src/styles/auth.css](frontend/src/styles/auth.css)
- Removed obsolete application source:
  - `frontend/src/features/auth/QrSignIn.tsx` (deleted after full consumer audit)
- Modified tests:
  - [frontend/tests/passkey.test.ts](frontend/tests/passkey.test.ts)
  - [frontend/tests/passkey-lifecycle.test.ts](frontend/tests/passkey-lifecycle.test.ts)
  - [frontend/tests/development-preview.test.tsx](frontend/tests/development-preview.test.tsx)
  - [frontend/tests/development-preview.lifecycle.test.ts](frontend/tests/development-preview.lifecycle.test.ts)
  - [frontend/tests/r03-layout-motion.test.tsx](frontend/tests/r03-layout-motion.test.tsx)
  - [frontend/tests/onboarding.persistence.test.ts](frontend/tests/onboarding.persistence.test.ts)
- Modified documentation:
  - [AUTHENTICATION_FRONTEND_AUDIT.md](AUTHENTICATION_FRONTEND_AUDIT.md)
  - [docs/REPOSITORY-MAP.md](docs/REPOSITORY-MAP.md)
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
  - [docs/API-CONTRACTS.md](docs/API-CONTRACTS.md)
  - [CHANGELOG.md](CHANGELOG.md)
- Preserved untouched: all existing uncommitted `auth-frontend-refinement` work, backend Java source, Flyway migrations, Wrangler/Worker files, SENTINEL implementation, PRISM/ECLIPSE visual animation systems, and `docs/ECLIPSE*` evidence.

### Final adapter architecture

`AuthAdapter` in `auth.types.ts` declares an optional `passkey?: PasskeyAdapter` boundary (`configureAuthAdapter` remains `null` by default, failing closed):

- `PasskeyAdapter`:
  - `isAvailable?(signal: AbortSignal): Promise<boolean>` — optional backend capability check.
  - `requestOptions(signal: AbortSignal): Promise<WebAuthnRequestOptionsJSON | PasskeyOptionsChallenge>` — obtains server-generated assertion options (supporting discoverable credentials without requiring a typed email, plus an optional `challengeId` ceremony handle).
  - `verify(assertion: WebAuthnAuthenticationResponseJSON, signal: AbortSignal, challengeId?: string): Promise<void>` — submits the serialized W3C `AuthenticationResponseJSON` assertion for backend verification.
  - `cancel?(challengeId: string, signal: AbortSignal): Promise<void>` — optional best-effort challenge invalidation when a ceremony aborts client-side before verification.
- `PasskeyController` (`createPasskeyController(deps)` in `passkey.ts`):
  1. Checks environment capability (`inspectPasskeyEnvironment`: `window.isSecureContext`, `PublicKeyCredential`, `navigator.credentials.get`) and configured `AuthAdapter` / `PasskeyAdapter` (and rejects `preview` mode).
  2. Never gates support on `isUserVerifyingPlatformAuthenticatorAvailable()`, allowing external security keys and cross-device hybrid passkeys handled natively by the browser/OS.
  3. Probes optional `PublicKeyCredential.isConditionalMediationAvailable()` and `passkeyAdapter.isAvailable?.()` non-blockingly.
  4. Executes the 9-step sequence on explicit user trigger (`start()`): capability check -> `requestOptions(signal)` -> strict validation & `parseRequestOptionsFromJSON` -> `navigator.credentials.get({ publicKey, signal })` -> `serializeAuthenticationCredential(credential)` -> `verify(assertion, signal, challengeId)` -> `completeConfirmedAuthentication(authAdapter, "member", signal)` -> navigate to `/onboarding` or `/app/home`.
  5. `authenticatePasskey()` wraps the exact same pipeline for single-shot callers.

### Native credential serialization strategy

- **Request options parsing (`parseRequestOptionsFromJSON`)**:
  - Validates JSON options before conversion: plain-object root, non-empty unpadded base64url `challenge` decoding to at least 16 bytes (W3C WebAuthn §13.4.3), hostname-safe `rpId`, positive finite `timeout`, valid `userVerification` enum (`required | preferred | discouraged`), valid `allowCredentials` descriptors (`type: "public-key"`, non-empty base64url `id`, valid `transports`), string `hints`, and plain-object `extensions`. Malformed options throw `PasskeyProblem("MALFORMED_OPTIONS")` before `navigator.credentials.get()` can be called.
  - Feature-detects `PublicKeyCredential.parseRequestOptionsFromJSON(options)` and delegates when available (re-validating the decoded challenge buffer); otherwise uses a standards-compatible fallback using `decodeBase64url` (`atob` with RFC 4648 `-`/`_` normalization and strict character/length-mod-4 checks).
- **Assertion serialization (`serializeAuthenticationCredential`)**:
  - Rejects `null`/`undefined`, non-`PublicKeyCredential` objects (when `PublicKeyCredential` exists), registration responses containing `attestationObject`, non-`AuthenticatorAssertionResponse` objects, and empty `id`/`rawId`/`authenticatorData`/`clientDataJSON`/`signature`.
  - Feature-detects `credential.toJSON()`, validates and normalizes its output (`id`, `rawId`, `type: "public-key"`, `authenticatorAttachment`, `response.{authenticatorData, clientDataJSON, signature}`, optional non-empty `userHandle`, and `clientExtensionResults`).
  - Falls back when `toJSON()` is absent to chunk-safe `encodeBase64url` (never spreading large `Uint8Array`s into `String.fromCharCode`, preserving `ArrayBufferView` `byteOffset`/`byteLength`), omitting `userHandle` when `null`, `undefined`, or 0 bytes.

### Authentication state machine

`PasskeyAuthState` implements all ten explicit states:

`idle` | `unsupported` | `unavailable` | `requesting-options` | `awaiting-native` | `verifying-assertion` | `checking-session` | `authenticated` | `cancelled` | `failed`

- Transition guards ensure `start()` is rejected if already in a busy state (`requesting-options`, `awaiting-native`, `verifying-assertion`, `checking-session`), `authenticated`, `preview`, `unsupported`, or `unavailable`.
- `NotAllowedError` and `AbortError` transition to `cancelled` without automatic retry; the `NotAllowedError` message explicitly avoids guessing whether the browser aborted due to user cancellation, timeout, or no matching passkey.
- `SecurityError`, `InvalidStateError`, `NotSupportedError`, `EncodingError`, malformed options, empty/malformed credentials, expired challenges, server rejections, `TypeError` network failures, missing sessions, and administrative sessions transition to `failed` with concise, actionable user-facing errors and preserved password fallback.
- Passkey flow runs independently of the 1,450 ms / 950 ms `PasskeyPanel` canvas particle reveal.

### Cancellation and session-security behavior

- **Single active operation & stale-response rejection**: Every `start()` creates a dedicated `AbortController` and increments a monotonic `opId` generation counter (`cancel()` and `dispose()` also increment `opId`). Every `await` boundary re-checks `!disposed && activeOp?.id === opId && !opController.signal.aborted`. Late resolutions or rejections from superseded/cancelled operations are discarded silently—preventing late `requestOptions` from invoking `navigator.credentials.get()`, late credentials from calling `verify()`, late `verify()` acknowledgements from calling `getServerSession()`, and late sessions from navigating.
- **Immediate abort triggers**: Clicking `← Use password instead` cancels the controller immediately before the 950 ms particle reverse animation begins; closing the dialog (`Escape`/`×` sets `active = false`), switching auth mode, or unmounting cancels/disposes immediately.
- **Best-effort server challenge cleanup**: Because aborting a client `fetch` does not guarantee server cancellation, `cancelOpChallenge()` calls `adapter.cancel?.(challengeId, ...)` at most once when an unverified `challengeId` was issued. Future backends must enforce short challenge expiry (e.g., 2–5 minutes) and single-use deletion on first verification or overwrite.
- **Session authority**: `completeConfirmedAuthentication(adapter, "member", signal)` confirms `getServerSession(signal)` returns `{ kind: "member", userId, onboardingComplete }` (non-empty `userId`, boolean `onboardingComplete`), rejects `null` or `{ kind: "admin" }` sessions, validates same-origin non-auth destination paths (`/onboarding` or `/app/home`), and navigates only via `window.location.replace`.
- **Zero sensitive persistence or logging**: Neither challenges, assertions, credential identifiers, nor session IDs are logged or persisted to `localStorage`, `sessionStorage`, cookies, or URLs.

### Removed or retained obsolete QR code

- **Removed**: `frontend/src/features/auth/QrSignIn.tsx`, `QrStatus`, `QrChallenge`, `QrUpdate`, `AuthAdapter.qr`, `AuthView` `"qr"` variant (replaced by `"passkey"`), `onQr` / `qrOpen` props/state in `AuthDialog.tsx` / `AuthForm.tsx`, `.prism-qr*` / `.prism-code*` / `.prism-scan-line` / `.prism-phone-stamp` / `.prism-confirmed-stamp` / `.prism-countdown` / `.prism-demo-pattern` / `.prism-demo-label` / `@keyframes prism-scan` CSS rules, and the `QrSignInPreview` fixture (migrated to `PasskeyPanel` preview assertion in `development-preview.test.tsx`).
- **Retained (authorized & distinct)**: administrator local authenticator TOTP enrollment QR (`<svg className="sentinel-enrollment-qr">` in `frontend/src/features/admin/AdminAuth.tsx`), `.prism-eyebrow` (used by `AdminDashboard.tsx`), `.prism-demo-controls` (used by `AuthDialog.tsx` DEV controls), and dormant `AuthAdapter.adminSignIn` / `continueAdminMfa` compatibility fields.

### Proposed backend contracts (NOT implemented)

All backend contracts below remain unimplemented proposals for a future authorized backend milestone, aligned with `SecurityConfig.java` (`X-XSRF-TOKEN` SPA CSRF + same-origin cookies):

1. **Capability discovery** (`GET /api/auth/webauthn/capabilities`, `200 OK`): `{ "enabled": true, "rpId": "shiori.cinema-labs.workers.dev", "allowDiscoverable": true }` (or `enabled: false` when feature-flagged off).
2. **Authentication options** (`POST /api/auth/webauthn/authenticate/options`, requires valid `X-XSRF-TOKEN`, `Cache-Control: no-store`, `200 OK`): optional `{ "email"?: string }` (omitted for discoverable username-free login); returns `{ "challengeId": "<ceremony-id>", "publicKey": { "challenge": "<unpadded-base64url>", "timeout": 300000, "rpId": "shiori.cinema-labs.workers.dev", "allowCredentials": [], "userVerification": "required", "extensions": {} } }` (or bare `PublicKeyCredentialRequestOptionsJSON` with the same unpadded base64url challenge and `"userVerification": "required"` when session-scoped cancellation handles are not separated).
3. **Assertion verification** (`POST /api/auth/webauthn/authenticate` or `/api/auth/login/webauthn`, requires valid `X-XSRF-TOKEN`, `Cache-Control: no-store`): accepts `{ "challengeId"?: "<ceremony-id>", "credential": WebAuthnAuthenticationResponseJSON }` (W3C `type: "public-key"` from frontend core; any future Spring transport adapter handles `credType` conversion at the HTTP edge); responds `200 OK` `{ "status": "AUTHENTICATED" }` with rotated `JSESSIONID` `HttpOnly; Secure; SameSite=...` cookie, or `400`/`401` generic error JSON (never `302` redirect, because `worker.mjs` uses `redirect: "manual"` with `fetch_redirect_error`).
4. **Challenge cancellation** (`POST /api/auth/webauthn/cancel`, requires `X-XSRF-TOKEN`): accepts `{ "challengeId": "<ceremony-id>" }` and invalidates only that pending session-bound challenge (`204 No Content`), never canceling a newer or unrelated ceremony.
5. **Member session verification** (`GET /api/auth/me`, `Cache-Control: no-store`): must return `{ "kind": "member", "userId": "<immutable-id>", "onboardingComplete": boolean }` for authenticated members (`401` when unauthenticated), while excluding/rejecting SENTINEL administrative sessions.

### Spring Security compatibility findings

- **Resolved dependency versions**: `backend/pom.xml` inherits `spring-boot-starter-parent` `4.2.0`, resolving `spring-security-web` `7.2.0` and `spring-security-config` `7.2.0` (verified in local Maven repository). `WebAuthnConfigurer` is present in `spring-security-config-7.2.0.jar`, while runtime WebAuthn filters (`WebAuthnAuthenticationFilter`, `PublicKeyCredentialRequestOptionsFilter`), API types, and persistence repositories reside in `org.springframework.security:spring-security-webauthn:7.2.0` (from `spring-security-bom:7.2.0`), which is not yet declared in `backend/pom.xml`.
- **Cloudflare Worker routing incompatibility with Spring defaults**: `frontend/wrangler.jsonc` sets `"run_worker_first": ["/api", "/api/*"]` and `not_found_handling: "single-page-application"`; `frontend/worker.mjs` forwards only `/api/auth/*` and `/api/admin/*` to `SHIORI_BACKEND`. Spring Security's default WebAuthn URLs (`POST /webauthn/authenticate/options`, `POST /login/webauthn`) do not begin with `/api/auth/` and would therefore be served static SPA HTML by `env.ASSETS.fetch` in production unless Spring Security's filter URLs (or custom controller delegating to `WebAuthnRelyingPartyOperations`) are mounted under `/api/auth/webauthn/...` and explicitly allowed in `SecurityConfig.java`.
- **`credType` vs `type` discrepancy**: Inspecting `org/springframework/security/spring-security-webauthn.js` inside `spring-security-web-7.2.0.jar` shows Spring Security's built-in authentication script sends `"credType": credType` instead of W3C `PublicKeyCredential.toJSON()`'s `"type": "public-key"` when posting to `/login/webauthn`. A future `SpringPasskeyAdapter` must reconcile/verify the exact `WebauthnJacksonModule` deserialization field expected by `spring-security-webauthn:7.2.0` at backend integration time rather than distorting the W3C frontend core.
- **Required backend security controls (not implemented in frontend JS)**: cryptographically random server-generated challenges (`>= 16` / 32 bytes), short TTL (`~2–5 min`), single-use atomic consumption, session/ceremony binding, exact origin check (`https://shiori.cinema-labs.workers.dev`), RP ID validation, credential ownership & `signCount` / replay tracking, user presence (`UP`) and required user verification (`UV`), COSE signature verification, session ID rotation on login, `X-XSRF-TOKEN` CSRF enforcement, per-IP/account rate limiting, account recovery, and safe credential revocation.

### Production origin and relying-party ID decisions

- **Production origin**: `https://shiori.cinema-labs.workers.dev`
- **Proposed RP ID**: `shiori.cinema-labs.workers.dev`
- **WebAuthn domain validity**: `workers.dev` is listed on the Public Suffix List (PSL). Therefore `cinema-labs.workers.dev` acts as a registrable domain boundary and `shiori.cinema-labs.workers.dev` matches the production origin's host (`RP ID === origin.hostname`) and is **not** a public suffix. Using `shiori.cinema-labs.workers.dev` satisfies W3C WebAuthn RP ID scoping rules and provides the narrowest isolation boundary (preventing credential sharing across unrelated `*.workers.dev` workers).
- **Localhost development settings**: Browser development on `http://localhost:<port>` (`window.isSecureContext === true` in Chromium) must use `rpId: "localhost"` and `allowedOrigins` matching the exact local origin (`http://localhost:5173`, `http://localhost:4173`, etc.). Note that `127.0.0.1` is an IP literal and is **not** a valid WebAuthn `rpId` (WebAuthn requires a domain string); local passkey testing must use `localhost` rather than `127.0.0.1`. Also note `SecurityConfig.java`'s `CookieCsrfTokenRepository` `.sameSite("None").secure(true)` must be profile-adjusted for plain HTTP `localhost` dev.
- **Custom domain migration implications**: WebAuthn passkeys are cryptographically bound at enrollment to the RP ID (`shiori.cinema-labs.workers.dev`). Moving production to an unrelated custom domain (e.g. `shiori.app`) later will **invalidate all passkeys enrolled under `shiori.cinema-labs.workers.dev`** unless Related Origin Requests (`/.well-known/webauthn`, limited browser/platform coverage and still bound to the original RP ID) or an explicit account-recovery + password/email re-enrollment migration flow is deployed before switching domains.

### Automated test results

Executed after final source edits (`frontend/`):
- `bun run typecheck`: PASS (`tsc --noEmit`, 0 diagnostics).
- `bun run test`: PASS (**262 tests, 15,637 assertions, 0 failures** across 24 files, including 16 WebAuthn tests in `passkey.test.ts` and 5 lifecycle tests in `passkey-lifecycle.test.ts` exercising the actual `createPasskeyController` and wired `PasskeyPanel` component).
- `bun run build`: PASS (`tsc --noEmit && vite build`, 264 modules transformed).
- `git diff --check`: PASS.
- `bun run docs:check` (root): reports only the 9 pre-existing unrelated issues (0 new link/inventory errors).

### Browser verification results

Executed in headless Chromium `159.0.8154.58` against the production `frontend/dist` build served on `http://localhost:<port>` (`1440×900` and `390×844`):
- **Unconfigured backend (`/login` opened from landing `"Sign In"`)**:
  - Keyboard Tab reached `.prism-passkey-entry` (`type="button"`), `Enter` opened `PasskeyPanel` and focused its `<h2>` (`"Sign in with a passkey"`).
  - `PasskeyPanel` rendered `data-auth-state="unavailable"`, disabled button `"Continue with passkey · unavailable"`, status `"Passkey sign-in is not available yet. The server integration is pending."`, and `navigator.credentials.get` spy call count remained `0`.
  - Particle reveal animation rendered active canvas pixels (`1,661` non-transparent pixels mid-reveal, `data-reveal-state="revealing"` -> `"revealed"`, SVG symbol `opacity: "1"`).
  - Clicking `"← Use password instead"` reversed cleanly and restored focus to `.prism-passkey-entry`; email/password form controls and client validation worked normally.
  - Pressing `Escape` closed `<dialog>` cleanly, navigated back to `/`, and restored focus to the landing `"Sign In"` opener (`href="/login"`).
  - Emulated `prefers-reduced-motion: reduce` settled immediately (`data-reveal-state="revealed"`, SVG `opacity: "1"`, `0` native credential calls).
  - Zero uncaught runtime exceptions (`errors: []`).
- **Isolated Chromium Virtual Authenticator (`WebAuthn.enable` + `WebAuthn.addVirtualAuthenticator` on `/__probe/passkey-test.html`)**:
  - Verified compiled `passkey.ts` (`createPasskeyController`) in Chromium 159 against real `PublicKeyCredential.parseRequestOptionsFromJSON()`, `navigator.credentials.get()`, `PublicKeyCredential.prototype.toJSON()`, `isConditionalMediationAvailable()`, and `AbortController` (`AbortError`), producing full `public-key` assertion serialization (`authenticatorData`, `clientDataJSON`, `signature`, `userHandle`) and navigating to `/onboarding` only after mock `getServerSession()` confirmation.
- **Real-device verification (separate and UNVERIFIED)**: Virtual authenticator testing in headless Chromium does **not** prove behavior on real Android Credential Manager, iOS/macOS Face ID / Touch ID, Windows Hello, Firefox/Safari browsers, or hardware FIDO2 USB/NFC security keys.

### Remaining limitations

- No production backend WebAuthn endpoints or Spring Security `spring-security-webauthn` integration exist in this checkout; member `configureAuthAdapter(...)` remains unconfigured.
- Passkey enrollment and credential management (R04) are intentionally out of scope for R03.
- Real cross-device QR/Bluetooth hybrid passkey flows, platform authenticators (Android, iOS, Windows Hello), physical security keys, and non-Chromium engines remain unverified on actual hardware.

## R02.2: final ECLIPSE corrections

R02.2 addresses the three targeted defects without rewriting the completed particle engine: the source control remains measurable while the panel is open, native keyboard activation is preserved, and decorative particles are clipped away from the instructional copy. Passkey authentication remains intentionally unavailable until the WebAuthn backend phase.

| R02.2 criterion | Status | Evidence |
|---|---|---|
| Responsive source anchor after resize, scroll and breakpoint crossing | PASS | `AuthDialog.tsx` retains the original sign-in button in an `inert` noninteractive underlay; `PasskeyPanel.tsx` re-reads its `anchorRef` only on resize/scroll/observer callbacks, rebases canvas geometry and uses the current source dimensions. Chromium output: desktop button `(441.7,673.4)` → mobile `(125.3,556.4)`, canvas `(30,161,331,486)`, `sourceWithinCanvas=true`; the reverse breakpoint probe returned a newly rendered desktop button location. |
| No stale anchor or per-frame DOM measurement | PASS | The RAF loop uses cached `sourceRect`, `artwork` and `occlusionBounds`; DOM reads are confined to setup and geometry callbacks. `passkey-lifecycle.test.ts` verifies retained-anchor remeasurement without scheduling a second RAF. |
| Native keyboard activation and focus behavior | PASS | `.prism-qr-entry` remains `type="button"`; Chromium Tab reached it, Enter and Space opened the panel, the heading received focus, password fallback restored focus to the real button, and Escape closed the dialog. `eclipse.test.tsx` guards native non-submitting semantics; underlay is `inert`. |
| Instructional text remains readable during particle motion | PASS | The decorative canvas is pointer-transparent and lower in the stack; measured copy rectangles are cleared from the cached canvas frame before presentation. Inspected `desktop-early.png`, `desktop-assembled.png` and `mobile-assembled.png` show readable heading/instructions with the key still visible. |
| Reduced-motion equivalent functionality | PASS | Chromium emulation reports `state:"revealed"`, static symbol opacity `1` and focused heading without waiting for the reveal. Existing lifecycle tests cover immediate reduced-motion settlement. |
| Lifecycle safety during reverse/reopen, resize, visibility and unmount | PASS in source/tests; browser partial | `PasskeyPanel.tsx` cancels one owned RAF, disconnects observers and removes resize/scroll/visibility listeners; `passkey-lifecycle.test.ts` covers reverse/reopen, resize, visibility and cleanup. Chromium covered resize during reveal, reverse across a breakpoint and rapid reopening. Hidden-tab suspension and a full recording remain unverified. |
| No authentication or pointer-boundary regression | PASS | Canvas remains `aria-hidden` with `pointer-events:none`; disabled passkey action cannot establish a session; no backend, WebAuthn transport, SENTINEL or production secret was changed. |

Evidence captures: desktop button (local screenshot: `docs/assets/eclipse-r022/desktop-button.png`), desktop early (local screenshot: `docs/assets/eclipse-r022/desktop-early.png`), desktop assembled (local screenshot: `docs/assets/eclipse-r022/desktop-assembled.png`), desktop reverse (local screenshot: `docs/assets/eclipse-r022/desktop-reverse-mid.png`), mobile button (local screenshot: `docs/assets/eclipse-r022/mobile-button.png`), mobile early (local screenshot: `docs/assets/eclipse-r022/mobile-early.png`), mobile assembled (local screenshot: `docs/assets/eclipse-r022/mobile-assembled.png`) and mobile reverse (local screenshot: `docs/assets/eclipse-r022/mobile-reverse-mid.png`). No animation recording was produced in this run.

Verification for R02.2: `bun run typecheck`, `bun run test` (**246 tests, 15,466 assertions**), `bun run build`, `git diff --check`, and the authorized Chromium CDP probe passed. The probe covered 1440 × 900 and 390 × 844, Tab/Enter/Space, focus restoration, Escape, desktop↔mobile resizing and reduced motion. The nine pre-existing documentation-validator errors remain outside this focused task.

## R02.1: button anchoring and lifecycle

The reference component and recording were re-inspected. The source control is now read through a React ref and `getBoundingClientRect()` before the sign-in form is replaced. Its snapshot is carried into the panel. `canvasGeometry` maps that rectangle and the artwork into a bounded dialog-level canvas; seeded particles start across the button rectangle and follow the existing quadratic paths. Reverse uses the same coordinates. Canvas backing resolution is capped at DPR 2 and 2,048 pixels per longest dimension. No geometry is read inside the RAF loop.

| Outstanding criterion | Status | Evidence / limitation |
|---|---|---|
| Actual button snapshot and canvas conversion | PASS | `AuthForm.tsx`, `AuthDialog.tsx`, `PasskeyPanel.tsx`, `passkeyParticles.ts`; geometry tests cover source, artwork, clipping and DPR. |
| First visible particles originate at recorded control | PASS with limitation | Chromium pixel centroids: desktop (523.5, 668.5), button x=441.7–581.0/y=673.4–717.4; mobile (194.7, 538.1), button x=125.4–264.6/y=548.7–592.7. The old button has already disappeared when particles become visible, and particles cross instructional text. |
| Reverse toward recorded control | PASS with limitation | A late reverse centroid was (516.2, 672.8) desktop and (196.6, 526.7) mobile against the same respective button rectangles. The source button is no longer visible during that return. |
| Viewport change re-anchors to the control's new position | FAIL | ResizeObserver recalculates artwork/canvas geometry, but the original control is unmounted and its saved viewport rectangle is not re-measured or reliably rebased after a viewport change. A resize during motion can therefore return toward a stale location. |
| Reveal/reverse interruption, rapid reopening and one RAF | PASS in fixtures | `passkey-lifecycle.test.ts` executes the component's hook logic with deterministic RAF and checks reverse/reopen and a single scheduled frame; Chromium also observed revealing → reversing → revealing → revealed. Native ordering on all browsers remains unverified. |
| Visibility suspension, resize callback, reduced-motion change and cleanup | PASS in fixtures | Component-hook tests cover visibility, resize, inactive state, observer/listener cleanup and runtime reduced motion. Chromium checked resize at DPR 2, reduced motion and inactive state after dialog closure. Actual hidden-tab suspension and unmount in a browser remain unverified. |
| Canvas unavailable fallback | PASS in fixtures | A null Canvas context preserves the static symbol and password fallback in component-hook tests. |
| Escape, keyboard activation, focus movement/restoration and screen readers | UNVERIFIED | A Chromium CDP probe focused the passkey button, but injected Enter did not change the view; whether this is a synthetic-input limitation or a keyboard defect is unresolved. Escape closed the dialog in that probe, but restoration and a complete keyboard/screen-reader walkthrough were not established. |
| No pointer interception, fake sessions or WebAuthn changes | PASS by source | Canvas is decorative and `pointer-events:none`; passkey transport and SENTINEL were not changed. |
| Desktop/mobile rendered evidence | PARTIAL | Chromium captures at 1440 × 900 and 390 × 844; no recording. The source and early frames show the button-to-particle relationship only across separate images. A pre-existing R01 mobile curve covered the sign-in form; its starting geometry was corrected as necessary to access the control. |

Desktop evidence: button (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-button.png`), first particles (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-first.png`), midpoint (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-middle.png`), assembled (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-assembled.png`), reverse (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-reverse.png`), near return (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-return.png`), rapid reversal (local screenshot: `docs/assets/eclipse-r021/shiori-r021-desktop-rapid-reversal.png`). Mobile: button (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-button.png`), first particles (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-first.png`), midpoint (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-middle.png`), assembled (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-assembled.png`), reverse (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-reverse.png`), near return (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-return.png`), rapid reversal (local screenshot: `docs/assets/eclipse-r021/shiori-r021-mobile-rapid-reversal.png`). Resized state (local screenshot: `docs/assets/eclipse-r021/shiori-r021-resized.png`) and reduced motion (local screenshot: `docs/assets/eclipse-r021/shiori-r02-reduced.png`). Captures were inspected; near-return particles can be faint.

Verification: typecheck, 243 tests / 15,458 assertions and production build pass; baseline was 239 tests. `git diff --check` passes. The nine established documentation validation errors remain outside scope. R02.1 is not complete: viewport-change re-anchoring, the unresolved Enter probe and visual/accessibility issues remain. Passkey authentication remains unavailable.

## R02: ECLIPSE particle reveal

The supplied QR Reveal source and recording were inspected. Its seeded grains follow curved paths from the control, stagger by distance and progressively solidify over approximately 1,450 ms; reversal uses approximately 950 ms. The supplied QR matrix and branding were not reused. The previous 700-point cloud had no meaningful formation or reverse path.

| Criterion | Status | Evidence / remaining limitation |
|---|---|---|
| Original recognizable formation, no fake QR | PASS | `passkeyParticles.ts` generates a key silhouette; `PasskeyPanel.tsx` draws its final SVG; desktop/mobile captures show no QR. |
| Deterministic bounded geometry and curved trajectories | PASS | 1,600 cached particles, capped at 2,000; seeded coordinates, distance delays and quadratic trajectories; geometry tests pass. |
| Forward/reverse timing and partial reversal | PASS | Progress uses 1,450/950 ms and reverses from the current value; timeline unit test and Chromium forward/reverse captures. |
| Particle origin at actual entry button | FAIL | Particles originate at the lower edge of the animation canvas, not the measured entry button. This remains a visible fidelity difference. |
| Rapid reverse/reopen | UNVERIFIED | The UI exposes a keep-panel action and a Chromium screenshot was captured, but no behavioral assertion proves continuity or repeated-activation ordering. |
| Cleanup, visibility, resize and duplicate RAF prevention | UNVERIFIED | Source cancels RAF, disconnects ResizeObserver and removes visibility listener; lifecycle behavior lacks focused tests and real hidden-tab/resize validation. |
| Reduced motion and Canvas fallback | UNVERIFIED | Reduced-motion Chromium capture and static-markup test pass; actual Canvas failure and runtime preference changes were not exercised. |
| Focus and keyboard behavior | UNVERIFIED | Existing dialog focus handling and password fallback remain, but a complete keyboard/screen-reader walkthrough was not run. |
| Authentication security | PASS | Continue is disabled, no transport code changed; `passkey.test.ts` confirms an unconfigured adapter does not invoke native credentials. SENTINEL remains separate. |
| Rendering performance | UNVERIFIED | One headless Chromium sample with GPU disabled: 138 intervals over approximately 2.3 s, median 16.7 ms, p95 16.7 ms, zero intervals over 33 ms. It is not a device benchmark or guarantee. |

Desktop captures: early (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-early.png`), midpoint (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-middle.png`), late (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-late.png`), assembled (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-assembled.png`), reverse (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-reverse.png`), closed (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-closed.png`), rapid reversal (local screenshot: `docs/assets/eclipse-r02/shiori-r02-desktop-rapid-reversal.png`). Mobile: early (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-early.png`), midpoint (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-middle.png`), late (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-late.png`), assembled (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-assembled.png`), reverse (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-reverse.png`), closed (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-closed.png`), rapid reversal (local screenshot: `docs/assets/eclipse-r02/shiori-r02-mobile-rapid-reversal.png`). Reduced motion (local screenshot: `docs/assets/eclipse-r02/shiori-r02-reduced.png`). No recording was produced.

Files changed: `PasskeyPanel.tsx`, `passkeyParticles.ts`, `auth.css`, `passkey-particles.test.ts`, repository map, this report and screenshot assets. Typecheck, 239 tests / 15,426 assertions and production build pass. The original baseline was 236 tests. No runtime dependency was added. R02 remains incomplete because button anchoring and the lifecycle/visual acceptance evidence above are outstanding; passkey authentication is not operational.

## R01: member Auto Switch reconstruction

The supplied Auto Switch source and both recordings were inspected. The reference uses a large circle moving over approximately 1.7 seconds, with a delayed form handoff and desktop horizontal/mobile vertical geometry. R01 independently implements that motion without copying the unlicensed reference source or adding dependencies. The prior preliminary-shell description below is historical; R01 supersedes its switch observations only.

| Acceptance criterion | Status | Evidence and limit |
|---|---|---|
| Desktop sign-in/registration arrangement and amber curved surface | PASS | `AuthDialog.tsx`, `AuthGlass.tsx`, `auth.css`; rendered Chromium captures at 1440 × 900. |
| Desktop forward and reverse sweep | PASS | 1,700 ms target-driven surface transform with 850 ms form handoff; captured both directions. The form changes grid position under the moving surface rather than tracking the reference's exact panel trajectory. |
| Mobile stacked arrangement and vertical sweep, both directions | PASS | Responsive circle transform and content-driven flex layout in `auth.css`; rendered Chromium captures at 390 × 844. |
| Reversal and rapid consecutive route changes | PASS | `eclipse.lifecycle.test.ts` exercises reversal before and after handoff and checks stale timers; visual frame-by-frame fidelity remains unverified. |
| No blank midpoint or interactive outgoing controls | PASS | Invitation remains visible during motion; `AuthGlass.tsx` applies `inert`, while `AuthForm` receives `active=false`. Midpoint screenshots and lifecycle tests; screen-reader verification remains unverified. |
| Form fields, validation and server-authoritative behavior | PASS | Existing member form and `prism-member.test.ts` preserved; full suite passes. No backend or SENTINEL implementation changed. |
| Password cleanup, dialog closure and timer cleanup | PASS | Existing form cleanup plus `eclipse.lifecycle.test.ts` closure and transition lifecycle checks. Native browser autofill and password-manager behavior remain unverified. |
| Reduced motion | PASS | Runtime preference switches immediately in lifecycle tests and Chromium emulation; CSS media query suppresses transitions. |
| Widths 320, 375, 390, 768, 1024, 1440 and 1920 | PASS | Chromium DOM checks at heights 568 or 720: no document horizontal overflow, registration submit reachable after scrolling, and reverse returns to sign-in. Screenshots were inspected at 390 × 844 and 1440 × 900 only. |
| Short-height/landscape, zoom, mobile keyboard, long errors and alternate engines | UNVERIFIED | The 320–390 checks used 568px height; landscape, actual virtual keyboard, zoom, long-error screenshots and other browser engines were not tested. |
| Resize during transition and precise animation smoothness | UNVERIFIED | CSS uses container-relative geometry, but no live resize during movement or frame-time measurement was performed. |
| Keyboard navigation, focus restoration and visual accessibility | UNVERIFIED | Existing focus trap, visible focus and reduced-motion code remain; no complete real-browser keyboard or screen-reader walkthrough was performed. |

Chromium captures: desktop sign-in (local screenshot: `docs/assets/prism-r01/shiori-r01-desktop-signin.png`), forward midpoint (local screenshot: `docs/assets/prism-r01/shiori-r01-desktop-midpoint.png`), registration (local screenshot: `docs/assets/prism-r01/shiori-r01-desktop-signup.png`), reverse midpoint (local screenshot: `docs/assets/prism-r01/shiori-r01-desktop-reverse-midpoint.png`), reverse end (local screenshot: `docs/assets/prism-r01/shiori-r01-desktop-reverse-signin.png`) and reduced motion (local screenshot: `docs/assets/prism-r01/shiori-r01-desktop-reduced-signup.png`); mobile sign-in (local screenshot: `docs/assets/prism-r01/shiori-r01-mobile-signin.png`), forward midpoint (local screenshot: `docs/assets/prism-r01/shiori-r01-mobile-midpoint.png`), registration (local screenshot: `docs/assets/prism-r01/shiori-r01-mobile-signup.png`), reverse midpoint (local screenshot: `docs/assets/prism-r01/shiori-r01-mobile-reverse-midpoint.png`), reverse end (local screenshot: `docs/assets/prism-r01/shiori-r01-mobile-reverse-signin.png`) and reduced motion (local screenshot: `docs/assets/prism-r01/shiori-r01-mobile-reduced-signup.png`). Initial captures revealed empty midpoint and mobile invitation contrast issues; both were corrected before these final captures.

Verification: `bun run typecheck`, `bun run test` (236 tests / 7,415 assertions) and `bun run build` passed. Changes for R01 are in `AuthDialog.tsx`, `AuthGlass.tsx`, `auth.css`, `eclipse.lifecycle.test.ts`, this report and the screenshot assets. Existing uncommitted work is preserved. No production deployment or browser acceptance beyond the scope above is claimed.

## PRISM × ECLIPSE reconstruction: incomplete

The two supplied component sources and three recordings were inspected. Auto Switch uses a large circle and delayed form/panel transitions, with horizontal desktop and vertical mobile motion. QR Reveal uses a seeded particle cloud to form a real reference-specific code; that matrix and external label were not copied. The archives do not establish a redistribution licence, so the preliminary implementation is independent. No new runtime dependency was added.

Changes so far: the active member QR entry opens `PasskeyPanel.tsx`, an honestly unavailable panel with a decorative canvas, static symbol and password fallback. `passkey.ts` defines an unconfigured native credential boundary; it is not wired to the panel, no server contract exists, and no passkey authentication is operational. `AuthDialog.tsx`, `AuthForm.tsx` and `auth.css` contain preliminary member layout changes; SENTINEL source, backend and infrastructure were not changed. Legacy `QrSignIn.tsx` and its contract remain in the tree and require a safe reference audit before removal.

Known deficiencies: the current CSS is only a partial approximation of the reference and does not supply the required mobile sweep, coordinated reversible handoff or final focus behavior. The preliminary 700-particle animation does not reproduce the reference formation, reverse animation or full lifecycle requirements. Authenticated passkey enrollment/management boundaries, native credential serialization and server-session connection are not implemented. The canvas and layout have not been visually verified. The requested full lifecycle regression coverage remains incomplete. These are implementation gaps, not browser-only acceptance gaps.

Current checks: baseline 232 tests; preliminary changes pass typecheck, 233 tests / 7,398 assertions and production build. The new test only proves that an unconfigured adapter cannot call native credentials. No rendered browser comparison was obtained; the Interceptor executable was previously unavailable. The archive supplies no component licence. No dependency upgrade, backend modification, shared database access, Git operation or deployment occurred.

Future server integration is unimplemented. The [Spring Security 7.2 passkey reference](https://docs.spring.io/spring-security/reference/7.2-SNAPSHOT/servlet/authentication/passkeys.html) documents registration and authentication option/verification flows; confirm the exact resolved version and mappings before adopting them. The exact production origin supplied for evaluation is `https://shiori.cinema-labs.workers.dev`; a proposed narrow RP ID is `shiori.cinema-labs.workers.dev`, subject to deployment and ownership validation. Credentials scoped to that RP ID cannot ordinarily be reused at an unrelated future domain: plan account recovery and re-enrollment before migration. Localhost requires independent development settings. Server work must enforce challenge expiry and single use, origin/RP ID, user verification, ownership, signatures, session rotation, CSRF, rate limits and account recovery.

## PRISM member login and registration refinement

Scope: member login and account creation only. Source and automated checks are complete for this refinement; rendered browser/device acceptance and the member backend integration remain unverified. Earlier QR, Google, recovery and SENTINEL notes below are historical audit observations, not work implemented in this refinement.

| Severity | Before | After |
|---|---|---|
| High | Sign-in offered phone numbers without backend support. | Sign-in requires email and a nonempty password; no new-account minimum applies to existing passwords. |
| High | Registration collected a phone number even though the inspected backend DTO has no phone field. | Only full name, email, password, confirmation and terms are collected; no phone or generated username is sent. |
| High | New member password policy conflicted with the backend. | Minimum eight Unicode code points; maximum 72 UTF-8 bytes; no composition rules or truncation. Backend DTO uses Java string-length validation as well, so Unicode boundary compatibility still needs a coordinated contract. |
| Medium | A late request could clear fields after a user returned to the form. | Secret controls clear at request start and when the form deactivates; aborted sign-in does not proceed to a session query. The action hook suppresses duplicates and discards stale responses. |
| Medium | Registration requires a username on the server while the UI asks for a full name. | No username is fabricated. The member adapter is unconfigured and registration remains unavailable until contracts are agreed. |

Login fields are email (`type=email`, `autocomplete=username`) and password (`autocomplete=current-password`), both required, with visibility control and a pending state. Registration fields are full name (`autocomplete=name`), email, new password and confirmation (`autocomplete=new-password`), and terms acceptance; all are required. Passwords support paste and password managers. Google and QR entries remain available as boundaries and do not establish a session without a real adapter. Published terms must be configured before account creation.

Proposed, not implemented: `POST /api/auth/register` with `{fullName,email,password,acceptedTermsVersion}` → `202 {status:"verification_pending"}`; `POST /api/auth/login` with `{email,password}` → acknowledgement followed by a server session query. The actual backend currently uses `{username,email,password}` and `{usernameOrEmail,password}`. Backend agreement must settle account verification, CSRF/session cookie policy and safe errors before an adapter can use these proposals. Potential schema changes include a full-name column, immutable internal user ID, unique normalized email and versioned terms acceptance; inspect the existing schema and agree migrations rather than assuming these are absent.

Files changed for member refinement: `frontend/src/features/auth/AuthForm.tsx` (fields, payload, cleanup); `auth.validation.ts` (email and password validation); `auth.types.ts` (registration input); `frontend/tests/prism-member.test.ts` (new boundary and async tests); `frontend/tests/development-preview.test.tsx` and `frontend/tests/r03-layout-motion.test.tsx` (updated field expectations); `ISA.md` and this report (scope and evidence). The current integrated API contract and evidence are maintained in [docs/API-CONTRACTS.md](docs/API-CONTRACTS.md) and [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md).

Verification: Bun typecheck, 232 tests / 7,395 assertions and Vite production build pass. Dedicated tests cover seven/eight characters, UTF-8 byte limits, absent phone, invalid email, empty name, terms, confirmation, short login password, unconfigured adapter, duplicate suppression, cancellation and stale server-session response. Handler doubles do not prove browser autofill, keyboard behavior, layout or device rendering. The existing nine unrelated documentation-check failures reproduce at committed HEAD.

This is a partial audit, not a declaration that authentication is complete or production-ready. The member adapter is unconfigured in this checkout; SENTINEL uses a separate real administrative API boundary. Browser acceptance has not been performed.

## Findings and changes

| Severity | Finding | Current status |
|---|---|---|
| High | Member registration and reset required 15 characters while the member backend's registration DTO specifies eight. | Frontend minimum changed to eight code points; BCrypt's 72 UTF-8 byte limit is enforced. Existing login only requires a nonempty password. |
| High | Registration required a phone number despite the inspected member backend registration model having no phone field. | Phone is optional and is included in the frontend adapter input only when valid and supplied. The adapter remains unconfigured. |
| Medium | Administrative enrollment did not ask users to confirm their password before starting authenticator setup. | A confirmation field now checks equality locally; the confirmation is not sent to the server. SENTINEL's 15-character and 72-byte policy remains separate. |
| Medium | The obsolete member adapter still declares an email-based administrator flow, although the active administrator interface uses SENTINEL. | Retained pending a complete usage and compatibility audit. |
| High | The member registration DTO expects username, email and password; the frontend collects full name, email and optional phone. | Contract mismatch remains unresolved. No username is silently fabricated and no backend source was changed. |
| Medium | Phone sign-in, Google, QR and password recovery require a configured member adapter and authoritative backend support. | Their full UX, cancellation and error paths require further audit. |

An eight-character password-only minimum is a product usability trade-off against current NIST guidance; longer passwords are encouraged. Published terms, ownership verification, reset tokens and provider delivery require explicit backend/legal contracts. Optional phone collection does not establish ownership or enable phone login.

## Verification and limitations

The initial frontend baseline passed 225 tests. After phase 2, typecheck, 226 tests (7,383 assertions) and production build passed. Focused coverage includes eight-character and UTF-8 boundaries, optional phone and administrator enrollment confirmation. Tests use fixtures and do not prove browser behavior. Interceptor, Chromium and Chrome were not found on PATH; browser verification was not performed. No backend, infrastructure, deployment or Git operations were performed.

An isolated `git archive HEAD` of commit `c77574d` reproduces all nine documentation errors: five references to missing `docs/PROJECT_SCOPE.md`, two missing `backend/README.md#validation` anchors, and two undocumented backend source files. None was introduced by the authentication changes. The validator was not weakened; its nine tests pass.

## Flow and contract observations

> [!NOTE]
> **[Superseded by R03/R04]** The proprietary member QR challenge/polling flow and member telephone-login proposals captured below are superseded by native WebAuthn passkeys (`passkey.ts` / `passkeyManagement.ts`). Historical paragraphs are preserved untouched below as audit evidence.

Historical phase 2 observation: the member form previously offered email or telephone. The current member path is email-only as described above. The backend currently accepts username or email; no product requirement for public usernames was established. Telephone ownership and login are not implemented by the inspected member contract.

Registration now collects full name, email, password, confirmation and terms. Confirmation is local only. The backend currently accepts `username`, `email`, `password`, and does not accept full name or terms as its documented DTO. Full name must not be converted into a username implicitly. Agree on a server-side display-name/identity contract and terms version before connecting registration. Published terms remain unavailable without a configured adapter.

Google: an adapter starts provider authentication, then a fresh session check determines navigation. Abort on close or mode switch and duplicate suppression are implemented by the shared action hook. OAuth callback, server-side state/nonce and PKCE handling, provider failure, account-linking policy and delivery remain unimplemented contracts; the entry does not authenticate by itself.

Member QR: creation → polling waiting/scanned → confirmed → fresh member session check. Local expiry halts polling; cleanup aborts outstanding requests and removes timers/listeners. Refresh requests a new challenge; the adapter contract requires server rotation. Scanning alone cannot authorize entry. The current adapter has no server-side cancellation method or distinct approval/cancel state, so closing the view only cancels locally and backend expiry/revocation remains necessary. The module renderer supplies a four-module quiet zone; supplied image quiet-zone correctness requires provider validation. Development preview is marked non-authenticating.

Recovery: forgot-password validation accepts an email, and the acknowledgement is deliberately conditional rather than asserting delivery. Reset requires adapter-provided context and matching new passwords. Server-side expiry, one-use token consumption, mail delivery, rate limits and generic responses are pending; no email or password change is claimed without adapter acknowledgement.

Administrator: category hint + exact case-sensitive administrator ID + password → server MFA challenge → explicit authenticator code → fresh server session → protected Control Room. The separate SENTINEL adapter handles cancellation, enrollment, recovery and session verification; provisioning is Super Admin restricted by the server. Enrollment now confirms the individual password locally and clears it after submission/closure. Recovery codes and invitation tokens are transient. The legacy email-admin member adapter/component still exists as unused compatibility code and needs a complete usage review before removal.

## Proposed member backend contract, not implemented

The following payloads are design proposals for team approval, not existing endpoints: `POST /api/auth/register` `{fullName,email,password,acceptedTermsVersion,phoneE164?}` → `202 {status:"verification_pending"}`; `POST /api/auth/login` `{identifier,password}` → generic acknowledgement followed by `GET /api/auth/me`; recovery request `{email}` → generic `202`, reset `{token,newPassword}` → generic acknowledgement. The current backend actually uses `{username,email,password}` for registration and `{usernameOrEmail,password}` for login. Exact status, error, CSRF and field semantics require agreement before implementing an adapter.

Proposed persistence requires a display name, normalized unique verified email, email-verification state, optional phone plus ownership-verification state, terms version/acceptance time, hashed expiring single-use verification/reset challenges and session revocation metadata. These are requirements to review, not migrations. Google needs backend-owned authorization state, nonce, PKCE, callback and explicit safe account linking. The retired member QR proposal required random expiring single-use server challenges, explicit approval from an authenticated device, polling/cancel operations and a newly verified browser session; it is not the current passkey transport. Cookie-authenticated mutations require CSRF protection, session rotation and secure cookie configuration. Current administrator contracts and operator instructions are in [docs/ADMIN-SECURITY.md](docs/ADMIN-SECURITY.md).

Recommended backend order: agree identity and terms semantics; implement email verification and secure sessions; implement reset and delivery; connect the member adapter; implement OAuth and safe linking; then implement verified-phone and QR approval flows. No endpoint, schema or deployment was changed here.

## Remaining audit work

Google cancellation/failure, QR expiration/rotation/cancellation, recovery boundaries, duplicate submission, password-manager behavior and session/navigation races need dedicated additional behavioral regression tests. Administrator confirmation is covered by the actual-handler fixture. Keyboard, focus, zoom, reduced motion and all requested viewport widths remain unverified in a real browser. This report is not yet the complete requested field-level and security audit.

Backend work needs an agreed registration identity model and terms record, verified phone ownership before phone login, email delivery and expiring one-use reset tokens, a secure OAuth linking contract, and server-issued QR challenges with explicit approval and session verification. Database changes cannot be specified safely until those contracts are agreed.
