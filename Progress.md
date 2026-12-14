# SHIORI progress report

Snapshot: 11 December 2026, India Standard Time.
Code reference: `60cfb30` — `fix duplicate Flyway migration version`.

This is a local handover of our work so far, including team changes integrated
into the repository. It distinguishes earlier reported production results,
current source, local test results and unfinished work. It contains no credentials.

## 1. Current position

The Java/Spring Boot backend foundation has been rebuilt around PostgreSQL on
Neon. Member registration and password/session authentication were previously
tested through the deployed Render API. The team subsequently added admin security,
a separate administrator authentication system with mandatory authenticator MFA.

The latest Render startup failure was caused by two Flyway migrations sharing
version 2. We renamed admin security's migration to V3, verified it locally, and pushed
the repair to the Render-connected fork. Successful production redeployment of
that repair has not yet been confirmed.

The ordinary member login page still needs its frontend adapter and full account
contract integrated. A successful curl login does not prove browser login works.

## 2. Stack and hosting

| Area | Current choice | Position |
|---|---|---|
| Backend language | Java 25 | Present in the project; Java remains mandatory |
| Backend framework | Spring Boot 4.2.0 | Implemented |
| Build management | Maven | Used for backend checks and packaging |
| Database | PostgreSQL on Neon | Replaces the earlier MySQL direction |
| Local database hosting | No Podman requirement for the shared app database | Neon provides the shared database; temporary containers can still support tests |
| Persistence | JPA/Hibernate for members; JDBC for admin security | Implemented source |
| Schema versioning | Flyway | V1, V2 and V3 now have unique versions |
| Security | Spring Security, password hashing, CSRF and sessions | Member foundation plus separate admin security realm |
| Frontend | React, TypeScript, Vite, Bun | Existing team implementation |
| Frontend hosting | Vercel | Previously deployed |
| Backend hosting | Render, built with Docker | Previously deployed; latest repair awaits production confirmation |
| Version control | Git and GitHub | Fork and original team repository |
| API testing | curl used for recorded backend checks | Bruno was chosen as the intended Postman replacement; setup completion is unverified |

Public environments used during our work:

- Frontend: <https://shiori-gamma.vercel.app/>
- Backend: <https://shiori-8qw7.onrender.com/>
- Original team repository: <https://github.com/ZenX-Soumyadeep/shiori>
- Fork used by Render: <https://github.com/ronartz/shiori>

These addresses are references, not fresh uptime checks.

## 3. Backend foundation completed

| Work | What it provides | Evidence |
|---|---|---|
| Application bootstrap and Maven configuration | Compilable Spring Boot application | Clean build verified locally |
| User model and repository | Persisted usernames, emails, password hashes, roles and status | Current source and earlier registration result |
| Registration service | Normalizes input, checks duplicates, hashes passwords and saves users | Current source |
| Request validation and error handling | Validation and application exceptions have a defined backend boundary | Current source; not a claim of exhaustive error coverage |
| Password byte-length check | Rejects passwords exceeding BCrypt's 72 UTF-8 byte limit | Current `UserService` source |
| Member password authentication | Username or email plus password | Earlier public API login returned HTTP 200 |
| Session persistence | Subsequent requests can identify the signed-in user | Earlier authenticated `/me` request returned HTTP 200 |
| CSRF handling | Protects cookie-authenticated mutations | Earlier public CSRF and login checks |
| Logout | Invalidates the member session/cookies | Earlier public logout returned HTTP 302 with cookie clearing |
| CORS configuration | Allows the configured Vercel origin to make credentialed member requests | Earlier OPTIONS response included the expected allow-origin/credentials headers |
| Actuator health | Reports application and database health | Earlier public response returned HTTP 200 with database UP |
| Container packaging | Builds the backend JAR into a Java runtime image | Render build logs and local JAR verification |

The earlier test account was `demo_user_01`. It is an ordinary USER, not proof
that a Super Admin has been provisioned. Passwords are deliberately omitted.

## 4. Important backend files

| Path | Responsibility |
|---|---|
| [backend/pom.xml](backend/pom.xml) | Dependencies, Java version and build plugins |
| [AuthController.java](backend/src/main/java/com/shiori/auth/AuthController.java) | Member CSRF, registration, login and session lookup |
| [UserService.java](backend/src/main/java/com/shiori/user/UserService.java) | Registration rules, duplicate checks and password hashing |
| [User.java](backend/src/main/java/com/shiori/user/User.java) | Member account entity |
| [UserRepository.java](backend/src/main/java/com/shiori/user/UserRepository.java) | Member persistence queries |
| [SecurityConfig.java](backend/src/main/java/com/shiori/security/SecurityConfig.java) | Member security, CORS and session/CSRF configuration |
| [GlobalExceptionHandler.java](backend/src/main/java/com/shiori/error/GlobalExceptionHandler.java) | Central application error handling |
| [application.properties](backend/src/main/resources/application.properties) | Application, database, Flyway and health configuration |
| [Dockerfile](backend/Dockerfile) | Render container build |
| [MigrationTest.java](backend/src/test/java/com/shiori/MigrationTest.java) | Offline check for duplicate migration versions |

## 5. Database schema history

| Version | Script | Purpose |
|---|---|---|
| V1 | [V1__CreateUsers.sql](backend/src/main/resources/db/migration/V1__CreateUsers.sql) | Creates member users |
| V2 | [V2__AddOnboardingStatus.sql](backend/src/main/resources/db/migration/V2__AddOnboardingStatus.sql) | Adds `onboarding_complete`, default false |
| V3 | [V3__SentinelRealm.sql](backend/src/main/resources/db/migration/V3__SentinelRealm.sql) | Adds administrator tables; the migration filename is retained for compatibility |

Earlier Neon screenshots showed V1 and onboarding V2 successfully recorded.
The latest disposable local PostgreSQL check recorded V1, V2 and V3 successfully.
That local check does not establish that V3 has run on Neon.

The V3 migration filename includes its original description, retained because migration identity must remain stable.

## 6. Administrator access integrated by the team

Administrator access now has frontend and backend source plus earlier isolated integration
evidence. Earlier statements that it was only planned describe the older checkout.

- Separate SUPER_ADMIN and MODERATOR categories.
- Server-generated, case-sensitive administrator IDs, 12–16 characters.
- `SA@` and `MD@` identity prefixes; the server enforces authority independently.
- Administrator ID plus password, followed by a six-digit authenticator TOTP.
- Local enrollment QR generation and manual authenticator-secret entry.
- Encrypted TOTP secrets, replay protection and bounded challenge attempts.
- Private invitations, controlled enrollment and single-use recovery codes.
- Separate administrator sessions, expiry, CSRF and role checks.
- An Admin dashboard with overview, invitations, security and audit pages; the API does not yet list existing administrator accounts.
- Administrator provisioning/status operations and audit access.
- Explicit console bootstrap; no public admin registration or default admin account.

The eight dedicated tables retain their existing names: `sentinel_accounts`, `sentinel_guard`,
`sentinel_invitations`, `sentinel_challenges`, `sentinel_sessions`,
`sentinel_recovery_codes`, `sentinel_rate_limits` and `sentinel_audit`.

Full member management, content moderation, Cinema Arena administration, business analytics
and system-settings modules are not completed merely because the role model exists.
Production account provisioning, durable encryption-key configuration and browser
verification remain separate work. See [Admin security](docs/ADMIN-SECURITY.md) for the actual contracts.

## 7. Frontend work present in the integrated project

| Area | Position |
|---|---|
| Public landing | Implemented team source; cinematic gallery/navigation work retained |
| Authentication | Current forms use dark matte surfaces; existing fields, validation and session boundaries remain |
| User Preferences | Interactive onboarding frontend; member persistence integration remains pending |
| Member app | Application shell, Home, search and movie-detail foundations |
| Cinema Arena | Demonstration/product boundaries; production voting rules and full rooms remain pending |
| Member authentication adapter | Still unconfigured in current inspected source |
| Admin security adapter | Separate administrator HTTP adapter exists |

The Admin security adapter uses same-origin administrative requests. Vercel-to-Render
administrative routing/cookies must therefore be verified explicitly; the member
CORS check does not prove administrator browser integration.

## 8. Deployment problems resolved or diagnosed

1. Render could not find Dockerfile: the backend Dockerfile was committed and
   Render's root/path configuration was addressed.
2. Push rejected because the remote was ahead: remote changes were integrated
   before pushing the deployment commit.
3. Browser-origin member API requests lacked CORS headers: security configuration
   was updated, pushed, and the public preflight response was checked.
4. Applied onboarding V2 did not match repository SQL: the recorded SQL formatting
   was restored, resolving the earlier checksum issue.
5. admin security and onboarding both used V2: admin security was renamed to V3 without changing
   its SQL. The correction is pushed as `60cfb30`; production recovery is pending.

The last repair preserved V1, onboarding V2 and all admin security SQL bytes. It did not
connect to Neon, delete production users, reset Flyway history or provision admins.
Generated Maven build output was rebuilt. Only the disposable local test database
container was removed after testing.

## 9. Latest checks and their limits

| Check | Actual result |
|---|---|
| Duplicate-version regression before fix | Failed with the same duplicate V2 pair reported by Render |
| `mvn clean verify` after fix | BUILD SUCCESS; 7 passed, 24 PostgreSQL tests skipped without explicit test configuration |
| Extended disposable PostgreSQL 17 run | 30 passed; 1 errored because its frontend subprocess requires unavailable Bun |
| Focused PostgreSQL migration test | BUILD SUCCESS, 1 passed |
| Disposable Flyway history | Versions 1, 2 and 3 all successful |
| Packaged JAR inspection | Contains V1 users, V2 onboarding and V3 admin security; no duplicate V2 admin security |
| Source preservation | Existing V1/V2 and renamed admin security SQL unchanged |
| `git diff --check` for the repair | Passed |
| Documentation validator via Node | Nine existing missing-link/anchor/source-map issues reported |
| New Render deployment | Not verified after the repair |
| New frontend build/browser check | Not run during the migration repair |

The larger suite must not be described as fully passing: the missing-Bun error
remains a test-environment limitation. See [Acceptance](docs/ACCEPTANCE.md).

## 10. Documentation and Git work

- Redesigned the root README using SHINPO's presentation as a reference.
- Added original local SVG branding and animated hero assets.
- Reworked the tools section into six visual groups.
- Kept deployment status, source implementation and planned work distinct.
- Integrated the team's current main branch before the migration repair.
- Pushed the repair to `ronartz/shiori/main`; the original team repository needs
  its own synchronization/merge to receive that later repair.

Relevant recorded commits:

| Commit | Change |
|---|---|
| `4e05155` | Rebuilt backend foundation with PostgreSQL |
| `143f7a6` | Added Docker deployment configuration |
| `060971c` | Allowed secure cross-origin member authentication |
| `6f8f396` | Restored onboarding migration |
| `2083dce` | Matched onboarding migration checksum |
| `1cda03e` | Redesigned documentation README |
| `dc88205` | Reformed README tools section |
| `eb31a55` | Team frontend updates/admin security implementation |
| `f929a27` | Original repository merge incorporated locally |
| `60cfb30` | Fixed duplicate Flyway migration version |

## 11. What remains

| Priority | Next work | Completion evidence needed |
|---|---|---|
| First | Confirm Render deploys `60cfb30` or a later commit containing the repair | Successful Flyway validation/migration, application startup and healthy public endpoint |
| First | Verify admin security production configuration and deployment routing | Correct profile/key configuration, same-origin API routing, cookie behavior and real browser session |
| First | Provision initial Super Admin through the documented controlled process | Private invitation, authenticator enrollment, successful MFA login and authorized Admin dashboard |
| Next | Wire normal member login/register pages to the backend | Real browser registration/login/session/logout with authoritative server state |
| Next | Implement verified member email/phone authentication requirements | Approved contract, delivery provider and verified OTP lifecycle |
| Next | Implement Google and phone-approved QR sign-in | Provider integration and secure browser/phone approval exchange |
| Next | Persist onboarding state and preferences | Backend/frontend agreement and persistence checks |
| Later | Implement full administrative business modules and permission scope | Backend enforcement and role-specific tests for each module |
| Later | Build production Discover/Arena/Social/Planner/Library | Approved product rules, contracts, implementation and acceptance |
| Maintenance | Resolve documentation drift and complete environment checks | Clean validator output and the Bun-dependent integration test |

Caffeine, pgvector, OpenAPI/Swagger, Spring AI, hosted AI providers and DBeaver were
discussed as possible upgrades. This report does not count them as installed or
completed. Production credential rotation was not performed during this work.

## 12. How to explain the work to the team

> We rebuilt the Java/Spring Boot backend on Neon PostgreSQL, added account
> registration and session authentication, and deployed the foundation to Render.
> We verified the member API with CSRF cookies and curl requests and fixed CORS
> and Flyway issues. The integrated team code now also contains admin security admin
> authentication with password and authenticator MFA. Our latest repair resolves
> a duplicate migration version and passes local database checks. Next we need
> to confirm the new deployment, configure and verify production admin access,
> and finish ordinary member login integration in the browser.

This file was created as a local progress snapshot. Its creation does not commit,
push, deploy, modify application code or change a shared database.
