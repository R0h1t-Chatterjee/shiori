# Backend

This directory contains the current Java/Spring source in the owner-created integration checkout. Source presence does not establish a running service, connected database, production deployment or completed frontend integration.

## Current source

- Java 25, Spring Boot, Spring Security, PostgreSQL, JDBC/JPA and Flyway are declared in `pom.xml`.
- `com.shiori.auth`, `com.shiori.user` and `com.shiori.security` implement member email/password registration, login, server-side session lookup/logout, CSRF and account-status enforcement. `frontend/src/main.tsx` configures the same-origin Spring adapter before rendering.
- `com.shiori.admin` contains separate administrator authentication, MFA, sessions, provisioning, recovery and API authorization. The frontend uses its dedicated adapter under `frontend/src/features/admin/`.
- Admin HTTP requests use `/api/admin/**`; the dashboard overview endpoint is `/api/admin/dashboard`.
- `src/main/resources/application-admin.properties` contains the current opt-in admin configuration. `application-sentinel.properties` remains as a profile compatibility alias.

## Database migration history

- `V1__CreateUsers.sql` creates the member table.
- `V2__AddOnboardingStatus.sql` adds onboarding state.
- `V3__SentinelRealm.sql` adds the administrator tables. Its filename and `sentinel_*` table names are retained to preserve the existing Flyway identity and stored schema contract. The SQL contents were not renamed as part of the source naming cleanup.
- `V4__MemberIdentityFoundation.sql` adds full-name/email-verification/terms-acceptance member fields.
- `V5__AllowNullableUsername.sql` permits username-free registrations while retaining legacy usernames.

Do not edit an applied migration to rename its identifier or table names. Any future schema rename requires a new forward migration and coordinated database review.

## Configuration

Activate the `admin` profile with operator-managed configuration. New settings use the `ADMIN_*` environment names and `shiori.admin.*` properties. The previous `sentinel` profile and `SENTINEL_*` environment names remain compatibility aliases; new setup should use the plain names. Keep keys, database credentials and account details outside source control.

## Verification and limits

From the repository root, compile with `mvn -B -o -f backend/pom.xml -DskipTests compile`. The isolated PostgreSQL suite is opt-in and deliberately rejects databases outside its disposable loopback target. Follow [Admin security](../docs/ADMIN-SECURITY.md) before running it.

The member contract is documented in [API Contracts](../docs/API-CONTRACTS.md). Isolated PostgreSQL HTTP tests are not browser acceptance. No shared database, live account, production deployment or actual browser authentication is claimed here. See [Acceptance](../docs/ACCEPTANCE.md) for dated evidence and remaining checks.
