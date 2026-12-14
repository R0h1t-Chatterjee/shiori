# SHIORI backend

Java 25 / Spring Boot 4.2.0 backend source for the current integration checkout. Local member HTTP and persistence behavior was exercised against disposable loopback PostgreSQL only; neither Neon project nor production infrastructure was accessed.

## Stack

- Java 25
- Spring Boot 4.2.0
- Maven
- PostgreSQL on Neon
- Spring Data JPA and Hibernate
- Flyway PostgreSQL migrations
- Spring Security session authentication and CSRF protection
- Spring Boot Actuator health checks

## Current implementation

- `com.shiori.auth`: CSRF, current-terms, member registration, email/password login and current-session endpoints
- `com.shiori.user`: user entity, member request validation, normalized email lookup, transactional terms acceptance and repository/service
- `com.shiori.security`: email-only member authentication, immutable database-ID principal, per-request account-status recheck, password encoding, CSRF, server-side sessions, CORS and cookie settings
- `com.shiori.error`: JSON error responses and global exception handling
- `com.shiori.sentinel`: separate administrator identity and MFA realm; unchanged by member R03–R05
- `src/test`: unit tests and explicitly gated disposable-loopback PostgreSQL/HTTP tests

Member registration accepts full name, email, password, explicit terms acceptance and the server-presented `termsVersion`. The username stays null, role/status are server-controlled, email verification stays unset, and registration does not create a session. Duplicate normalized emails return a generic conflict; account and terms acceptance share a transaction.

Member login accepts email/password only. `/api/auth/me` returns database-backed `kind`, immutable `userId`, `role` and `onboardingComplete`. Session fixation protection rotates an existing anonymous session; session cookies are HttpOnly, SameSite=Lax and Secure outside explicit loopback development. Every member request rechecks current account status. The configured frontend adapter uses same-origin relative `/api` requests with credentials and CSRF.

This is not a claim of full browser acceptance. The historical browser registration 403 remains unresolved; tests cover the embedded Spring HTTP server with the exact development Origin, not a real browser through Vite. Onboarding persistence, email verification, Google OAuth, recovery and WebAuthn backend remain deferred.

## Database migrations

The repository contains the preserved V1–V5 migrations:

- `V1__CreateUsers.sql`
- `V2__AddOnboardingStatus.sql`
- `V3__SentinelRealm.sql` — additive Sentinel schema; renumbered from V2 after the merge introduced a duplicate migration version. SQL contents are unchanged.
- `V4__MemberIdentityFoundation.sql` — full name, normalized email uniqueness, email verification and terms-acceptance foundation.
- `V5__AllowNullableUsername.sql` — permits username-free members; existing usernames and accounts are retained.

R03–R05 added no migration. All five migrations were validated/applied only to disposable local PostgreSQL 18.7 during this task. Neon application and production schema state are unverified.

## Validation

Verification evidence collected on 2026-12-14:

- `mvn clean test` with explicit disposable loopback member and Sentinel databases: 59 tests, zero failures/errors/skips.
- The member PostgreSQL suite covered normalized registration, concurrent duplicate rejection, transaction rollback, email login, generic credential failures, role separation, CSRF rejection, terms handling, session rotation, `/me`, logout invalidation and suspended-session revocation.
- Flyway validated and applied exactly V1–V5 to the disposable test database.
- Frontend adapter tests, TypeScript check, test suite and production build passed; see root [Acceptance](../docs/ACCEPTANCE.md) for scoped evidence.
- No browser session, Neon operation, shared database migration or production deployment was tested.

## Deferred authentication work

Email verification, Google OAuth, password reset, passkey/WebAuthn backend and durable onboarding preference storage remain separate work. SENTINEL is implemented as its own server-enforced administrator realm; member registration cannot assign roles. See [SENTINEL](../docs/SENTINEL.md).

## Local commands

```bash
cd backend
mvn -f pom.xml clean test
```

The default test command skips the explicitly gated PostgreSQL suites. For full integration coverage, provide separate disposable loopback databases and the test acknowledgement properties required by `MemberPersistencePostgresTest` and `SentinelPostgresTest`; never point those tests at Neon. Local app startup requires the `dev` profile and an authorized local database configuration. Production defaults keep registration closed until published terms are configured, and cookies Secure. Never commit `.env` files, passwords, tokens or private connection strings.
