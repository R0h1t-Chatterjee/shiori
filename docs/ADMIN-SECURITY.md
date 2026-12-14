# Admin security

**Implemented source and isolated integration evidence; not production-ready.** This milestone explicitly authorizes relevant frontend/backend security source, an additive migration and isolated tests. It does not authorize shared Neon access, shared account provisioning, deployment or Git writes. Evidence date: 2026-12-11 IST. [Acceptance](ACCEPTANCE.md) owns final command results.

## Existing architecture and scope

Inspected local POM: Java25, Spring Boot4.2.0, Maven, Security7.2, JPA/JDBC, PostgreSQL and Flyway. The shell initially selected Java21; compilation/tests explicitly selected installed Java25. Existing member `/api/auth` uses a persisted Spring HTTP-session context, BCrypt default cost10, username/email credentials and USER/legacy ADMIN. Public registration constructs USER. authentication's member adapter remains unconfigured because its full phone/onboarding/verification contract is still unresolved.

admin security adds a separate real administrative HTTP adapter and realm. It does not reconfigure the member adapter or change member entities, V1 migration, controller, password encoder or security chain. Landing, poster gallery, landing navigation, Movie Preferences and member app remain out of scope. The old email-based admin form/adapter declarations remain compatibility source, but no active administrator route uses them.

## Role and identity model

| Identity | Authority |
|---|---|
| SUPER_ADMIN | Authenticated Admin dashboard, administrator provisioning/revocation/reinvitation and restricted security audit. Member-management/moderation/configuration are future boundaries, not implemented business modules. |
| MODERATOR | Restricted Admin dashboard with moderation/report-handling boundaries only. No administrator provisioning, escalation, security-audit or platform configuration authority. |
| USER / legacy ADMIN in users | No admin security authority, no automatic migration/elevation. Existing records/constraints remain. Shared records were not inspected; ambiguous identities require explicit new provisioning/review. |

Category is immutable through this API. A selector cannot promote an account; login resolves the stored category and returns the same generic401 for wrong category/credentials/inactive account. HTTP API identifiers travel only in JSON bodies. The generated ID prefix is never an authorization decision.

IDs are case-sensitive,12–16 characters; server generation defaults to16 (`SA@` or `MD@` plus13 random characters). Approved alphabet: uppercase/lowercase ASCII, digits and `@#$%&*!_-`. The suffix independently contains all four classes. SecureRandom.nextInt performs unbiased alphabet selection; rejection sampling selects uniformly among suffixes with valid composition (maximum128 attempts). PostgreSQL `VARCHAR COLLATE "C"`, CHECKs and UNIQUE enforce format/case-sensitive uniqueness. Insert-on-conflict retries at most8 times without poisoning the transaction or leaving an orphan account. The exact lookup does not trim/lowercase IDs.

## Persistence and migration

[V3__SentinelRealm.sql](../backend/src/main/resources/db/migration/V3__SentinelRealm.sql) is additive. V1 and the existing V2 onboarding migration are unchanged. The admin security script was renumbered from V2 to V3 to resolve the duplicate version in the merged repository; its SQL contents are unchanged. Eight dedicated tables have lifecycle reasons:

| Table | Responsibility |
|---|---|
| sentinel_accounts | Immutable UUID, unique ID, display name, BCrypt hash, category/status, enrolled flag, encrypted seed/key version, last accepted step, credential version, creator FK and timestamps |
| sentinel_guard | Durable single row serializing bootstrap, final-admin and single-use security mutations across application instances |
| sentinel_invitations | SHA256 token hash, account FK,24h expiry and consumption |
| sentinel_challenges | Hash of256-bit challenge, account/browser-context binding, kind, credential version,5min expiry, maximum5 attempts and consumption |
| sentinel_sessions | Hash of256-bit opaque token, account/version, originating challenge/context hashes, password/MFA timestamps, last successful activity and absolute expiry |
| sentinel_recovery_codes | Ten256-bit hashed single-use codes per current set; no stored plaintext |
| sentinel_rate_limits | Hashed account/source/context buckets,5min windows, at most10,000 active buckets |
| sentinel_audit | Internal actor/target UUIDs, fixed event labels and timestamp; no credentials, OTPs, seed, token or password hash |

Dedicated JdbcTemplate SQL exposes locks and conditional writes; it reuses existing JDBC dependencies and does not duplicate member JPA entities. A guard lock serializes the small administrative security workload. BCrypt happens outside that lock. Expected business denials commit attempt/consumption/audit changes; unexpected failures roll back. Administrative failure timing/HTTP responses do not reveal existence or suspension.

States: PENDING_ENROLLMENT → ACTIVE after verified enrollment; explicit SUSPENDED/REVOKED deny access. Controlled recovery returns to PENDING_ENROLLMENT and requires a new authenticator. Revoked identities cannot use offline recovery. The final active Super Admin cannot be suspended/revoked, including concurrent cross-revocation attempts. An explicitly requested recovery may temporarily leave no active Super Admin while reenrollment completes.

The migration was executed only in an explicitly created disposable PostgreSQL18.7 loopback container; Flyway applied/validated V1+V2 there. No H2 substitute, shared Neon connection, private-record inspection or shared migration execution occurred. Production database version/collation/permissions and migration approval remain separate prerequisites.

## Password, MFA and secrets

Administrator BCrypt cost12 preserves the supported BCrypt format while leaving member cost10 unchanged. Passwords permit passphrases/Unicode: minimum15 codepoints, maximum72 UTF-8 bytes; no composition requirement or silent truncation. Unknown IDs still perform a same-cost dummy verification. The final three-sample configured-service probe measured enrollment301.2ms and login235.8ms mean, including local DB/QR work. This supports the local cost choice, not deployment sizing; measure on deployment hardware. Invalid invitation tokens are checked before expensive enrollment hashing, then rechecked atomically afterward.

TOTP is RFC6238 HMAC-SHA1,6 digits,30s steps with ±1 step clock tolerance. The seed is160 random bits. All18 RFC AppendixB vectors for SHA1/SHA256/SHA512 pass at the primitive level; production uses the interoperable SHA1 baseline. Success atomically advances the accepted step, so a consumed or older timestep cannot be reused even with another challenge. Challenge expiry, attempt limits, account status/version and browser binding are checked on the server. Clock synchronization is an operational requirement.

Seeds use AES-256-GCM: fresh96-bit nonce,128-bit tag, account UUID and key version as authenticated data. Only ciphertext/nonce/tag and version are stored in PostgreSQL. A base64-encoded32-byte key is injected externally. Current and previous versions can be configured; ordinary account APIs never return enrolled secrets. Missing/invalid key configuration fails closed. Key rotation/backup procedures require separate operator planning and authorization; do not regenerate a deployment key on every startup.

Enrollment QR matrices are generated locally with ZXing Core3.5.4 and include a four-module quiet zone. The URI uses a correctly encoded SHIORI/account label, SHA1/6digits/30s. The frontend draws the server-produced matrix locally and offers manual Base32 entry. This is authenticator enrollment, not member QR login. Secret/QR material is returned only for the new single-use enrollment attempt, never for an ACTIVE account.

## Provisioning lifecycle

There is no HTTP bootstrap, public administrator registration, default account or startup provisioning bean. [AdminProvisioning](../backend/src/main/java/com/shiori/admin/AdminProvisioning.java) is a separately invoked console-only class. It does not run Flyway. It requires an interactive terminal, explicit action and `ADMIN_PROVISIONING_ENABLED=true`; ordinary startup ignores it. Bootstrap locks the guard, refuses an existing active/pending initial Super Admin or an already-used bootstrap marker, creates a pending identity and returns a private 24-hour invitation. Password and authenticator are established during enrollment, not hardcoded at bootstrap.

After an authorized operator has separately applied migrations to the intended database:

1. Select Java 25. Configure database credentials and the same durable key/version through an approved secret manager or private shell session with tracing disabled. Use the placeholder-only [environment example](../backend/.env.example); it is not automatically loaded by Spring. Never paste credentials into chat or command arguments.
2. From `backend/`, run `mvn compile dependency:build-classpath -Dmdep.outputFile=target/admin-classpath.txt`. This builds code/classpath, not a running application or migration.
3. Supply `DB_URL` as a PostgreSQL JDBC URL without embedded user/password; `DB_USERNAME`, `DB_PASSWORD`, `ADMIN_TOTP_KEY` and optional `ADMIN_TOTP_KEY_VERSION` are required by the console program. Existing web application configuration instead uses DB_HOST/DB_DIRECT_HOST/DB_NAME.
4. Invoke the explicit command below. The one-time token is intentionally printed only to your interactive console. Deliver it directly through an approved private channel; no email/SMS service or delivery is claimed. Do not put invitations in URLs or logs.
5. Open `/admin/enroll`, paste the invitation into the form, choose an individual password, enroll an authenticator and explicitly verify its code. Save the ten returned recovery codes privately. Then sign in at `/admin/login` using a fresh code; enrollment alone does not create an administrative session.

```bash
# From backend/, with secrets already injected privately and shell tracing disabled:
ADMIN_PROVISIONING_ENABLED=true java -cp "target/classes:$(cat target/admin-classpath.txt)" com.shiori.admin.AdminProvisioning bootstrap
```

Subsequent provisioning requires a real Super Admin session with password+MFA verified within five minutes. The minimal Admin dashboard provisioning form calls the protected API. The server generates the ID and private invitation; it does not send delivery. Reinvitation of PENDING_ENROLLMENT identities is a Super Admin-only API action. If enrollment is cancelled, its invitation has already been consumed: request an authorized reissue, not reuse or a hidden bypass.

## Recovery and revocation

`/admin/recover` accepts exact ID, individual password and a single-use recovery code. Atomic code consumption revokes existing sessions/challenges, increments the credential version, clears the old seed/codes and returns a private reenrollment invitation. It never creates an authenticated session or disables mandatory MFA. Recovery codes are shown only during initial generation or an authorized fresh-MFA replacement; old plaintext is unrecoverable. New generation invalidates the old set.

If the final Super Admin loses both authenticator and recovery codes, a separately authorized database operator may run the documented console recovery action. It requires the extra flag, exact ID and typed confirmation; it resets to pending enrollment, revokes credentials/sessions and audits OFFLINE_RECOVERY. It does not reactivate a revoked account or bypass enrollment. Database-operator credentials are already a powerful trust boundary; this is an explicit offline procedure, not a public backdoor.

```bash
# Same private configuration/classpath requirements; separate operator approval is required:
ADMIN_PROVISIONING_ENABLED=true ADMIN_OFFLINE_RECOVERY_ENABLED=true java -cp "target/classes:$(cat target/admin-classpath.txt)" com.shiori.admin.AdminProvisioning offline-recover
```

Super Admin status changes permit only suspension/revocation. The final-active guard is transactional. Every request checks current status/version; recovery, password change or revocation invalidates sessions promptly. No role-change endpoint exists. Changing category requires explicit provisioning/review of a separate identity rather than silently promoting an account.

## Session and authorization boundary

An ordered `/api/admin/**` Spring chain uses NullSecurityContextRepository and explicit admin security authorities. A member's Spring session or legacy ROLE_ADMIN cannot supply them. The request filter resolves the opaque `SHIORI_ADMIN_SESSION` cookie through the database, validates ACTIVE/enrolled status, version and idle/absolute deadlines, then creates a request-only principal. Password verification returns only an MFA challenge.

The administrative cookie is HttpOnly, SameSite Strict, host-scoped, path `/api/admin`, Secure by default and nonpersistent. Verified MFA generates a new token and rotates the existing JSESSIONID. Spring's independent synchronizer/XOR CSRF token is held in HttpSession under a separate attribute; that session is browser binding/CSRF context, not administrative authority. MFA/logout rotate CSRF; logout also invalidates bound challenges. Member context is neither promoted nor removed by administrative logout. No credentialed wildcard CORS is enabled; use same-origin deployment or the fixed Vite admin proxy.

Idle default900s (configurable60–1800), absolute maximum28800s. Passive polls and failed authentication do not renew idle; only successful authenticated security operations do. Sensitive operations require **both password and MFA verification less than300s old**. Password time survives a delayed MFA challenge; successful reauthentication refreshes both. A failing-before/passing-after PostgreSQL regression proves delayed MFA cannot rejuvenate an old password check. One admin session per identity is retained on successful login. Every sensitive service rechecks account/session/version transactionally; controller method checks additionally distinguish roles. Unclassified administrative endpoints default-deny.

Cancellation is browser-bound and serialized with verification. If a session was already minted by that same challenge, cancellation revokes it. Client unmount/mode switching aborts pending requests and attempts cancellation with a separate bounded request. Network failures can leave an operation's outcome unknown; the UI never claims confirmed cancellation/authentication from an aborted request, and a later protected entry rechecks the server. Server expiry remains the ultimate bound when the network cannot deliver cancellation.

## Implemented API contract

All mutation bodies are JSON, cookie/CSRF protected; every response is no-store. First GET `/api/admin/auth/csrf` returns `{headerName:"X-ADMIN-CSRF",token}` and establishes the browser session. Send its token in that exact header; the adapter fetches a current token before each mutation. Secrets never travel in query/path parameters.

| Method/path under `/api/admin` | Request → response / authority |
|---|---|
| POST `/auth/login` | `{administratorId,password,category}` → `{status:"MFA_REQUIRED",challengeId,expiresAt}`; no privileged cookie |
| POST `/auth/mfa/verify` | `{challengeId,code}` → confirmed session view + new admin cookie; password-bound live challenge/OTP required |
| POST `/auth/mfa/cancel` | `{challengeId}` →204; only current browser binding can consume/revoke its attempt |
| GET `/auth/session` | Confirmed session view or401; requires role+MFA |
| POST `/auth/logout` | `{}` →204 only after session/context invalidation; clears cookie |
| POST `/auth/enrollment/start` | `{invitationToken,password}` → `{status:"ENROLLMENT_REQUIRED",challengeId,expiresAt,manualSecret,modules}`; pending, live single-use invitation only |
| POST `/auth/enrollment/verify` | `{challengeId,code}` → `{status:"ENROLLED",recoveryCodes}`; no session minted |
| POST `/auth/recovery` | `{administratorId,password,recoveryCode}` → invitation object; forces reenrollment, never privilege |
| POST `/auth/reauthenticate` | `{password,code}` → `{status:"VERIFIED"}`; current admin session and fresh unused TOTP |
| POST `/auth/recovery-codes` | `{}` → `{recoveryCodes}`; current admin/recent MFA |
| POST `/auth/password` | `{password}` → `{status:"SIGNED_OUT"}`; current admin/recent MFA, new password policy, revokes sessions |
| GET `/dashboard` | `{session,capabilities}`; valid Super Admin or Moderator MFA session; no fabricated business data |
| POST `/identities` | `{category,displayName}` → invitation object; Super Admin/recent MFA |
| POST `/identities/invitation` | `{accountId}` → replacement invitation for pending identity; Super Admin/recent MFA |
| POST `/identities/status` | `{accountId,status:"SUSPENDED"|"REVOKED"}` → `{status:"UPDATED"}`; Super Admin/recent MFA/final-active guard |
| GET `/security/audit` | Latest100 `{id,actor_id,target_id,event,occurred_at}` records; Super Admin only |

Session view: `{status:"AUTHENTICATED",accountId,administratorId,displayName,category,authenticatedAt,mfaAt,expiresAt}`. Invitation: `{accountId,administratorId,invitationToken,expiresAt}`. No DTO exposes password/hash/enrolled seed/session hash. Generic errors use `{status,message}` with INVALID_CREDENTIALS401, INVALID_CODE401, INVALID_CHALLENGE401, RATE_LIMITED429/Retry-After300, UNAUTHENTICATED401, ACCESS_DENIED403, REAUTH_REQUIRED403, FINAL_SUPER_ADMIN409, PASSWORD_POLICY400 or UNAVAILABLE503. Syntactically malformed JSON/validation uses existing Spring400 handling. Credential failures do not reveal which supplied field or account status failed.

## Rate limits and audit

Five-minute bounded buckets: source120 per action; credential identifier10; recovery identifier5; enrollment context10; MFA context30, account20 and challenge5; reauthentication account5. Expired rate buckets are removed and active buckets capped at10,000. New challenges are bounded by account/context; sessions by account. Limits are not permanent account lockouts. Request.remoteAddr is used; arbitrary forwarded headers are ignored. Production reverse-proxy source attribution requires a deliberate trusted-network configuration, not accepting public X-Forwarded-For.

Audit records cover password/MFA outcomes, enrollment, provisioning, recovery/code generation, status/password changes, logout and denied operations. Repeated unauthenticated access-denial audit entries are sampled at30 per source/five minutes to avoid unlimited log amplification. Audit retention, backup, tamper-evident external export and operational alerting remain deployment policy, not claimed implemented services.

## Frontend and configuration

`/admin/login`, `/admin/enroll` and `/admin/recover` use the current dark matte authentication surfaces, motion/size/focus/reduced-motion behavior and dedicated adapter. Super Admin accent is amber; Moderator is cyan. IDs remain text/case-sensitive, OTP is one semantic six-digit input with paste support and explicit submit. No public administrator registration, OAuth or member-QR option exists. Enrollment/recovery state is memory-only; no privileged token or secret goes into localStorage/sessionStorage. The dashboard revalidates direct/refresh/history entry and on focus/visibility/15-second checks, clears secrets on identity loss/replacement, and confirms logout server-side. It includes overview, administrator invitations, session security and audit pages; listing existing administrators and business analytics are not available.

Vite proxies only `/api/admin` to fixed loopback `http://127.0.0.1:8080`. It adds no member proxy or arbitrary forwarding. Activate the `admin` Spring profile and supply `ADMIN_ENABLED=true` plus a durable `ADMIN_TOTP_KEY`. Secure cookies default true. For HTTP-only isolated development, `ADMIN_SECURE_COOKIE=false` is accepted only with explicit `server.address=127.0.0.1`. The old `sentinel` profile and `SENTINEL_*` configuration names remain compatibility aliases. Production TLS/cookie/SPA-rewrite/proxy setup remains unverified. Never start Spring with shared database configuration merely to preview the UI: ordinary Spring startup can apply migrations.

The profile uses Spring Boot 4.2's `server.request.header.forwarded.strategy=none`
and `spring.web.error.include-message`, `include-stacktrace` and
`include-binding-errors` set to `never`. The older `server.forward-headers-strategy`
and `server.error.*` names are deprecated. The application ships
[configuration metadata](../backend/src/main/resources/META-INF/spring-configuration-metadata.json)
for all eight custom `shiori.admin.*` properties so Spring-aware editors can
recognize their names and types. Secret key values have no metadata defaults.
The existing `@Value` wiring and environment names are retained; no configuration
processor or additional dependency is required.

With Java25 selected, approved database/migration permission already granted, and all configuration injected privately, the actual web startup command is:

```bash
ADMIN_ENABLED=true SPRING_PROFILES_ACTIVE=admin mvn -f backend/pom.xml spring-boot:run
```

This command **was not run against shared configuration**. Use secure cookies with HTTPS for real accounts. For an explicitly isolated HTTP-only development database, additionally set `ADMIN_SECURE_COOKIE=false`; do not use that override for a deployed public origin. From `frontend/`, `bun run dev` serves the fixed same-origin development API proxy. The first application request can honestly show unavailable until the configured backend is running.

## Safe validation and evidence limits

Default `mvn test` runs offline tests, including [profile binding and metadata checks](../backend/src/test/java/com/shiori/admin/AdminConfigurationTest.java), and skips PostgreSQL tests unless `admin.test.jdbc` is explicitly supplied. Persistence tests reject everything except `jdbc:postgresql://127.0.0.1:<port>/admin_test` plus `-Dadmin.test.disposable=true`; there is no private environment fallback. They truncate only the acknowledged disposable test database. Do not point them at shared data.

```bash
# Start a new throwaway local instance; no volumes/shared database:
docker run --rm --name shiori-admin security-test -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=admin_test -p 127.0.0.1::5432 postgres:18-alpine
# In another terminal, inspect its allocated loopback port:
docker port shiori-admin security-test 5432/tcp
# Replace PORT with that disposable port, never a shared database endpoint:
mvn -f backend/pom.xml test -Dadmin.test.disposable=true -Dadmin.test.jdbc=jdbc:postgresql://127.0.0.1:PORT/admin_test
# After reviewing results, stop only this throwaway container:
docker stop shiori-admin security-test
```

The trust setting is solely for ephemeral generated local test data, not an application or production authentication policy. Compile with `mvn -f backend/pom.xml clean compile`; frontend uses `bun run typecheck`, `bun run test`, `bun run build`; root uses `bun run docs:check`, `bun run docs:test`, `git diff --check`.

Tests cover RFC vectors/AEAD/IDs, SQL uniqueness/case/collisions, bootstrap, real enrollment, expiry/attempts/replay, concurrent challenge/invitation/recovery/final-admin operations, role/CSRF/session isolation, cookie rotation/security, idle/absolute/revocation/password changes and bounded rate limits. Positive MockMvc HTTP/XOR-CSRF and a real TypeScript adapter → running Spring HTTP → PostgreSQL probe cover successful authentication/logout, not merely a service mock. Frontend actual-handler fixtures cover stage/cancellation/stale-session/identity replacement/reduced-motion behavior. Final counts and command evidence are in Acceptance; no test pass is substituted for browser rendering.

Browser preflight reports Interceptor not found on PATH. No rendered six-viewport screenshots, password-manager/autofill/mobile-keyboard, real authenticator-app scan or cross-browser acceptance was captured. Final visual acceptance is pending. The two independent-review lifecycle findings (passive idle refresh and cross-identity secret retention) were corrected with regressions and re-reviewed. No shared account was provisioned; generated identities existed only in disposable tests.

The console classpath-generation command was executed successfully, and disabled/noninteractive console safety plus transactional bootstrap were tested. A complete operator-driven interactive console delivery session was not exercised. A formatter-output incident temporarily blanked six new TypeScript files; immediate typecheck caught it, project-only source was restored, and the complete frontend and real HTTP suites were rerun after recovery. No existing source was lost and no test/validator was weakened.

Browser acceptance protocol, when an authorized browser is available: inspect1920×1080,1440×900,1280×720,768×1024,390×844 and320×568; check exact-case/symbol ID paste, category accent, generic bad credentials, password-only denial, invalid/expired OTP, explicit cancellation, fresh server session on direct/refresh/history entry, logout, Super Admin/Moderator capability differences, enrollment QR/manual seed/recovery and final-active denial. Check keyboard focus/close, zoom, virtual keyboard, reduced-motion changes and dialog/document scroll dimensions. Capture actual pixels and reject unnecessary overflow; source tests are not that acceptance.

Measured production JavaScript totals741.09kB raw /226.74gzip versus R03's721.05/219.97 (+20.04raw/+6.77gzip, about2.8%). The public-shell chunk grows275.69→284.06raw and79.22→81.56gzip; Admin dashboard remains lazy. Production assets exclude development previews, HTTP fixture probes/passwords and the TMDB credential-variable name. No frontend dependency or graphics runtime was added. Browser/compositor performance remains unmeasured.

## Threat analysis and remaining deployment gates

| Threat | Implemented control / remaining boundary |
|---|---|
| Client role/prefix tampering, legacy ADMIN | Dedicated realm, stored enum role, null member context, method/service checks, default deny |
| Password stuffing/enumeration | Same-cost BCrypt dummy, generic failures, account/source limits; edge/network protection still operational |
| OTP guessing/replay/races | Short challenge, narrow skew, attempt/account limits, atomic step/challenge consumption |
| Invitation/recovery theft |256-bit tokens, hash-only storage, one use/expiry, password plus code for recovery; secure delivery is operator-owned |
| Seed/database-read compromise | AES-GCM and external versioned key; database-write compromise and infrastructure operator compromise exceed this application boundary |
| Session theft/fixation/CSRF | Opaque hash-backed HttpOnly cookie, rotation, Spring synchronizer token, status/version/expiry checks; TLS, XSS prevention, trusted origin/subdomain/proxy security still require deployment review |
| Stale async/cancel/account switch | Abort/stale checks, bound server cancellation, fresh session confirmation, Admin dashboard secret clearing; network-unknown outcomes are not reported as successful cancellation |
| Insider/final-admin loss | Role separation, recent MFA, final-active guard, audited explicit offline recovery; key custody, staff review, backups and audit retention remain owner/team procedures |

Dependency decision: one small maintained local QR encoder, no frontend/animation/service ecosystem. [Backend notices](../backend/THIRD_PARTY_NOTICES.md) identify Apache-2.0 and source; no unrelated upgrade or project-licence selection. Broader existing authentication/artwork/member app licensing remains independent.

Authoritative references: [RFC6238](https://datatracker.ietf.org/doc/html/rfc6238), [OWASP MFA](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html), [Spring Security CSRF](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html).

Changed/new files are grouped and linked in the [repository map](REPOSITORY-MAP.md#administrator-authentication). Backend migrations/accounts, browser acceptance and production readiness are deliberately separate claims. No deployment, Git mutation, Neon resource/configuration change or unrelated product implementation occurred.
