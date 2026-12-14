# SHIORI backend handover

Prepared locally on **11 December 2026 (Asia/Kolkata)** for the teammate taking over backend ownership.

Snapshot: **`60cfb30` — `fix duplicate Flyway migration version`**, on `main`.

This is a detailed transfer of the recorded work, current implementation and outstanding responsibilities. It combines the conversation's terminal/deployment evidence, inspected repository history, current source and existing milestone evidence. It is not a claim that every past command was recorded or that the current production deployment has been revalidated. Where a manual step, credential change or deployment result was never confirmed, that limitation is stated.

**No passwords, database credentials, access keys, live session cookies, invitations, recovery codes or TOTP seeds are included.** Obtain access through the project owner's private handover. The file itself was requested for local use; creating it does not authorize committing or publishing it.

## Contents

1. [Read this first](#1-read-this-first)
2. [People, repositories and environments](#2-people-repositories-and-environments)
3. [History of the work](#3-history-of-the-work)
4. [Technology decisions](#4-technology-decisions)
5. [Architecture and directory map](#5-architecture-and-directory-map)
6. [Every backend Java file](#6-every-backend-java-file)
7. [Build and dependency configuration](#7-build-and-dependency-configuration)
8. [Environment configuration](#8-environment-configuration)
9. [Database schema and Flyway](#9-database-schema-and-flyway)
10. [Member registration](#10-member-registration)
11. [Member login and sessions](#11-member-login-and-sessions)
12. [Member CSRF and CORS](#12-member-csrf-and-cors)
13. [Member API and error reference](#13-member-api-and-error-reference)
14. [Frontend contract gaps](#14-frontend-contract-gaps)
15. [admin security purpose and permissions](#15-admin-security-purpose-and-permissions)
16. [admin security identity and lifecycle](#16-admin-security-identity-and-lifecycle)
17. [admin security passwords, TOTP and encryption](#17-admin-security-passwords-totp-and-encryption)
18. [admin security sessions, CSRF and browser deployment](#18-admin-security-sessions-csrf-and-browser-deployment)
19. [admin security endpoint reference](#19-admin-security-endpoint-reference)
20. [Provisioning and recovery](#20-provisioning-and-recovery)
21. [Concurrency, rate limits and audit](#21-concurrency-rate-limits-and-audit)
22. [Local build and startup](#22-local-build-and-startup)
23. [Manual member smoke test](#23-manual-member-smoke-test)
24. [Tests and exact evidence](#24-tests-and-exact-evidence)
25. [Render deployment](#25-render-deployment)
26. [Incidents and what they taught us](#26-incidents-and-what-they-taught-us)
27. [Git and team synchronization](#27-git-and-team-synchronization)
28. [Outstanding work](#28-outstanding-work)
29. [First-day takeover checklist](#29-first-day-takeover-checklist)
30. [Knowledge sources and stale documentation](#30-knowledge-sources-and-stale-documentation)
31. [Work deliberately excluded from this handover operation](#31-work-deliberately-excluded-from-this-handover-operation)

## 1. Read this first

There are now **two separate authentication systems**:

| System | Members | Administrators |
|---|---|---|
| API prefix | `/api/auth` | `/api/admin` |
| Identity store | `users` | `sentinel_accounts` and associated tables |
| Login identifier | Username or email | Exact, case-sensitive generated administrator ID |
| Roles | `USER`, legacy `ADMIN` | `SUPER_ADMIN`, `MODERATOR` |
| Password encoder | BCrypt, default cost 10 | BCrypt cost 12 |
| MFA | Not implemented | Mandatory authenticator TOTP |
| Authentication state | Spring Security context in HTTP session | Opaque cookie, hashed token in PostgreSQL |
| CSRF | `XSRF-TOKEN` cookie and `X-XSRF-TOKEN` header | Session-backed XOR token and `X-ADMIN-CSRF` header |
| Frontend connection | Member adapter still unconfigured | Real dedicated adapter exists; same-origin deployment needed |

The early curl tests proved member registration/login/session/logout against the deployed backend. They did **not** prove the Vercel member login page was connected. Later admin security integration introduced a real administrator adapter without completing member integration.

The latest repair renamed the admin security migration from V2 to V3. It was committed and pushed to the owner's fork. All three scripts applied in disposable local PostgreSQL. **A successful Render deployment after that push has not yet been supplied or independently confirmed.**

No shared production administrator has been confirmed provisioned in this conversation. The earlier observed member `demo_user_01` is a normal `USER`, not an administrator account.

## 2. People, repositories and environments

The project is a Java web-application bootcamp/group project. Java and Spring Boot were mandatory. The owner wanted simple, memorable filenames and an explained workflow. Early implementation was manual under guidance; later specific edits, commits and pushes were explicitly authorized.

Recorded team: Shreejit Mondal, Rohit Chatterjee, Soumyadeep Santra and Samriddha Dey. This document does not infer personal account ownership or grant team permissions.

| Resource | Recorded location / meaning |
|---|---|
| Team/original repository | <https://github.com/ZenX-Soumyadeep/shiori> |
| Owner's fork | <https://github.com/ronartz/shiori> |
| `origin` | `git@github.com:ronartz/shiori.git` |
| `upstream` | `git@github.com:ZenX-Soumyadeep/shiori.git` |
| Main working branch | `main` |
| Frontend deployment | <https://shiori-gamma.vercel.app/> |
| Backend deployment | <https://shiori-8qw7.onrender.com> |
| Database service | Neon, PostgreSQL; console screenshots showed database `shioridb`, branch `production`, Singapore region |
| Database version in supplied logs | PostgreSQL 18.7 |

Neon's branch named `production` is a database branch. It is separate from the Git branch named `main` and Render's environment labels.

The local checkout was compared against the team's live main ref at `f929a27`; it matched with no tracked edits or non-ignored untracked files at that time. The later fix `60cfb30` adds one repair commit on top and was pushed to **the owner's fork**, not directly to the team repository. Recheck both remote refs before assuming they now match.

## 3. History of the work

### 3.1 Initial foundation and first registration

- Initial backend foundation appears in history as `237052b`, dated 2026-12-04.
- The initial secure-registration foundation appears as `7ce37d3`, dated 2026-12-05.
- The early stack used MySQL with a Podman-hosted database. Spring Boot, Maven, JPA/Hibernate, Spring Security and Flyway formed the backend direction.
- Registration was tested using Postman inside VS Code. The first visible problem was a pre-request-script exception saying the XSRF cookie/token was missing.
- A later script read `csrfToken` from the Postman environment and upserted `X-XSRF-TOKEN`.
- Subsequent requests reached the backend but returned 403. Screenshots showed cookie settings, host-specific cookies and a disabled-cookie-jar setting. The conversation eventually recorded registration HTTP 201 after cookie troubleshooting/clearing. The screenshots do not establish one universal root cause for every earlier 403.
- Cookie domain consistency mattered: `localhost` and `127.0.0.1` must not be treated as the same cookie host.
- The registration scripts, request-body parsing examples and instruction files received review comments. Those were review findings, not themselves a Maven build failure.

### 3.2 PostgreSQL and cloud-service decisions

- The owner chose PostgreSQL instead of MySQL.
- Native PostgreSQL was discussed, then Neon was selected so the team did not need a permanently running local database container for normal development.
- The owner explicitly chose Bruno over Postman; Bruno is a tooling preference, not a prerequisite for the Java service. The successful documented API tests ultimately used curl.
- DBeaver Community was proposed for database inspection; Neon Console/VS Code were also used. No completed DBeaver setup is proven.
- The Neon project was created with PostgreSQL and object storage. A storage bucket named `uploads` was configured in the shared setup details.
- Other Neon services such as Better Auth, Functions, Realtime and AI Gateway appeared in the console. Their presence in the UI did not mean the Spring backend used them.
- Neon CLI/root files such as `neon.ts`, `package.json` and `package-lock.json` appeared during setup. They are not proof of an operational Java storage or serverless integration.
- Database and object-storage secrets were pasted into chat/screenshots. The owner declined rotation at that time. Rotation has not been verified completed; treat the historical exposure as unresolved and transfer replacements privately.
- The VS Code Neon extension could inspect/query the database but did not automatically inject credentials into a Spring process. An extension connection and an application connection are separate.

### 3.3 Rebuilding from scratch

- The owner explicitly decided to remove the previous backend implementation and rebuild, rather than retain the old MySQL implementation.
- Old `pom.xml`, application classes, identity/security code, properties and migration files were deleted during the reset. `backend/target` was repeatedly removed; tooling appeared to recreate it until the background activity stopped.
- At one point only the directory skeleton remained under `backend/src/main`. A successful `mvn -DskipTests compile` then said there was nothing to compile. That meant Maven ran successfully; it was not evidence of a runnable API.
- The reconstructed PostgreSQL foundation was committed as `4e05155` on 2026-12-07.
- The earlier `com.shiori.identity` package was replaced by the current separation into `auth`, `user`, `security` and `error`.
- Maven resources, a runnable Spring entry point, database settings, account schema and security were rebuilt incrementally.
- A health request first failed to connect because no process was listening. After startup, `/actuator/health` returned 200 and `db: UP`.
- Local register testing then used a cookie jar, a CSRF GET, the raw XSRF cookie token, JSON registration and the same hostname throughout. A test member was created with id 1, username `demo_user_01`, email `demo.user.01@example.com`, role `USER` and status `ACTIVE`.
- That identity is historical test data observed by the owner. Do not assume its password, current state or continued existence, and do not promote it to admin automatically.

### 3.4 Password validation, exceptions and tests

- Review identified BCrypt's 72-UTF-8-byte limit. A character limit alone accepts some passwords that are too large after UTF-8 encoding.
- `UserService` gained an explicit byte check and `InvalidPasswordException`; the advice returns a client validation error.
- The regression uses 37 copies of `é`: 37 characters but 74 UTF-8 bytes. It asserts rejection before database or hashing interactions.
- Password-hardening history includes `406bf62` dated 2026-12-09.
- `GlobalExceptionHandler` consolidated duplicate-user, validation, invalid-password and authentication responses.
- The editor reported many unresolved Java types while test/package files were being changed. Build/test results and refreshed Java indexing were used to distinguish compiler errors from stale editor hints.
- The hint “Field role can be final” was an editor suggestion, not evidence of a failed build. The JPA entity's lifecycle and persistence requirements matter more than blindly applying such hints.
- Mockito/ByteBuddy warnings appeared during passing tests; they did not invalidate the recorded `BUILD SUCCESS`.

### 3.5 Team merges and repository cleanup

- Backend source was absent in historical commit `08a9949` dated 2026-12-08. The reason for that removal was not confirmed; do not invent one.
- `14435fd` records integrating the PostgreSQL backend with the team's frontend on 2026-12-09.
- `4de0501` records syncing main with the team repository on 2026-12-10.
- The owner wanted one main branch and removed obsolete documentation, including `docs/PROJECT_SCOPE.md`; commit `9bbcc2d` recorded that deletion in the conversation.
- A branch deletion command including `test2` failed because that remote branch did not exist. That message did not prove all other requested branch deletions succeeded.
- A team pull request showed README/project-scope conflicts. Those were Git conflicts between different edits/deletions, not application runtime failures.
- Empty Qodo directories were removed at the owner's request; a subsequent `find` produced no matching paths. No Qodo runtime dependency was established.
- Root files and leftover cookies were repeatedly shown as untracked. Cookie jars and secret files must not be staged wholesale.

### 3.6 Render deployment and public member tests

- Vercel hosted the frontend, Neon hosted PostgreSQL, and Render was chosen to run the Java backend.
- Render initially presented Node settings; the Spring service instead needed a Docker build.
- The Dockerfile was added, rebased onto remote main after a rejected push, and pushed in the resulting commit `143f7a6`.
- An early Render build failed with `open Dockerfile: no such file or directory`. Root Directory was corrected to `backend`, with Dockerfile Path `./Dockerfile` and build context `.` relative to it.
- A later app started but Render could not find the externally bound port. Source still defaults to loopback/8080; deployment environment overrides are necessary unless code is deliberately updated later.
- Public health subsequently returned HTTP 200 with Neon `db: UP`.
- Initial browser preflight responses lacked `Access-Control-Allow-Origin`. Commit `060971c` added the explicit Vercel origin, allowed methods/headers and credentialed CORS settings for member authentication.
- A later preflight returned `Access-Control-Allow-Origin: https://shiori-gamma.vercel.app` and `Access-Control-Allow-Credentials: true`.
- Public CSRF GET returned HTTP 200 and an XSRF cookie with `Secure; SameSite=None`.
- Public login returned HTTP 200, `Login successful`, `demo_user_01`, `USER`, and a secure HttpOnly session cookie. A subsequent `/api/auth/me` request with the cookie jar returned HTTP 200.
- Public logout returned HTTP 302 to `/login?logout`, cleared the recorded session/XSRF cookies and did not itself indicate a failed logout. The current security configuration only explicitly names JSESSIONID for deletion; do not generalize one captured response into an untested guarantee for every cookie.
- Some shell errors came from pasting response text, prompts or terminal bracketed-paste markers as commands. Later clean curl commands worked; curl was not universally missing from the machine.

### 3.7 Onboarding V2 and checksum repair

- Neon screenshots showed V1 `CreateUsers` and V2 `AddOnboardingStatus` successfully recorded in Flyway history.
- The users table had the `onboarding_complete` boolean column, NOT NULL, default false.
- The local repository lacked the corresponding V2 at one stage. It was restored in `6f8f396`.
- The first restored formatting did not match the applied checksum. Commit `2083dce` restored the applied content/indentation.
- The recorded applied V2 checksum was **`-682413077`**. A differing local form had checksum **`1886819575`**. These are migration checksums, not secrets.
- After correction, supplied Render logs reported successful validation of two migrations and a live service. No database reset or Flyway-history deletion was needed.
- During failures, one health response returned 503 with `db: UP`, `livenessState: DOWN` and `readinessState: OUT_OF_SERVICE`. Reachable PostgreSQL alone did not mean Spring startup was healthy.

### 3.8 admin security integration and latest repair

- The owner specified two administrative categories, Super Admin and Moderator, no public admin registration, a separate `/admin/login`, and eventually Admin ID + password + TOTP rather than email-only admin login.
- Earlier discussion of restricting access to four email addresses was a proposed access model. The current implementation instead provisions dedicated administrator identities; no hardcoded four-email allowlist is present.
- Team milestone `eb31a55` implemented frontend updates/admin security source, including a real admin HTTP adapter and separate backend realm. Merge commits include `ed1a005`, `2e66f30` and `f929a27`.
- That integration brought `V2__SentinelRealm.sql` into a repository which already had onboarding V2. Both were packaged, so Flyway threw `Found more than one migration with version 2`.
- Docker packaging succeeded and Neon was reachable. Failure occurred during Flyway resolution before successful application startup. The later port-scan warnings were not the primary cause of this log.
- On 2026-12-11, a new offline `MigrationTest` first reproduced the exact duplicate-version failure.
- admin security's file was renamed to **`V3__SentinelRealm.sql`** with **100% unchanged SQL contents**. V1/onboarding V2 were also confirmed unchanged.
- The isolated PostgreSQL test's expected applied-migration count changed from two to three. Related documentation links and evidence were updated.
- `mvn clean verify` succeeded. The packaged JAR contained only V1/CreateUsers, V2/AddOnboardingStatus and V3/SentinelRealm.
- A temporary PostgreSQL 17 container bound only to loopback applied all three scripts successfully. The extended run had 30 passing tests and one environment error because its TypeScript probe requires Bun, which was missing. A focused migration integration rerun passed.
- The temporary container and its ephemeral data were removed. No shared Neon data was read, modified or deleted during this repair.
- Repair commit **`60cfb30`** was pushed to `ronartz/shiori/main`. The next Render deployment result remains to be checked.

## 4. Technology decisions

| Component | Current fact | Historical decision / limit |
|---|---|---|
| Language | Java 25 target | Java mandatory; selecting Java 21 will not satisfy this target |
| Framework | Spring Boot parent 4.2.0 | Spring Boot mandatory |
| Build | Maven | Docker build image uses Maven 3.9; no Maven wrapper in the inspected backend inventory |
| Web | Spring MVC via `spring-boot-starter-webmvc` | REST JSON controllers |
| Member persistence | JPA/Hibernate | Member entities/repository use JPA |
| Admin persistence | Spring JDBC / `JdbcTemplate` | Explicit SQL, transactions and locks for security operations |
| Database | PostgreSQL JDBC, Neon hosted DB | Replaced MySQL; normal app development no longer depends on MySQL/Podman |
| Schema | Flyway | Hibernate `ddl-auto=none`; Flyway owns schema evolution |
| Security | Spring Security | Distinct member/admin filter chains |
| Health | Actuator | Health exposed; detailed components currently visible |
| QR encoding | ZXing Core 3.5.4 | Added for local authenticator enrollment only |
| Tests | JUnit + Mockito + Spring testing | Integration class also needs disposable PostgreSQL and one Bun subprocess |
| Backend host | Render Docker web service | Free instance shown in setup; supplied UI warned of sleep/cold-start delays |
| Frontend | React/TypeScript/Vite/Bun on Vercel | Bun lockfile is authoritative; member integration remains incomplete |
| API client | curl verified; Bruno chosen by owner | No completed Bruno collection/setup is proven here |
| Database GUI | Neon Console/VS Code used | DBeaver Community discussed, installation unverified |

PostgreSQL pgvector, Caffeine caching, Spring AI, hosted AI APIs such as Groq, OpenAPI/Swagger UI, persistent job infrastructure, REST Assured and GitHub Actions were discussed as improvements. **They are not established as installed/working backend features by the current POM/source inspection.** Ollama/local AI, voice/WebRTC and real-time chat were product directions, not completed modules in this backend.

Neon object storage is separate from PostgreSQL. Current Java dependencies contain no S3 client and inspected source contains no upload service/controller. Provisioned storage credentials do not establish a working upload API.

## 5. Architecture and directory map

```text
Browser / curl
  ├─ /api/auth/* → member security chain → AuthController
  │                  → UserService / ShioriUserDetailsService
  │                  → UserRepository → users in PostgreSQL
  │                  → HTTP-session security context (JSESSIONID)
  └─ /api/admin/* → ordered administrator security chain/filter
                     → AdminController → AdminService
                     → AdminStore / explicit JDBC transactions
                     → sentinel_* tables in PostgreSQL
                     → hashed opaque session token + TOTP

Startup → Flyway V1 → V2 → V3 → application persistence/web startup
```

```text
backend/
  pom.xml
  Dockerfile
  README.md
  THIRD_PARTY_NOTICES.md
  src/main/java/com/shiori/
    ShioriApplication.java
    auth/AuthController.java
    error/{ErrorResponse,GlobalExceptionHandler}.java
    security/{SecurityConfig,ShioriUserDetailsService}.java
    user/                     member entity/DTOs/repository/service/exceptions
    admin/                    separate administrative security package
  src/main/resources/
    application.properties
    application-admin.properties
    db/migration/{V1__CreateUsers,V2__AddOnboardingStatus,V3__SentinelRealm}.sql
    META-INF/licenses/zxing-core-LICENSE.txt
  src/test/java/com/shiori/
    MigrationTest.java
    user/UserServiceTest.java
    admin/{AdminPrimitivesTest,AdminPostgresTest}.java
  target/                     generated classes, reports and packaged JAR
```

`target/` is reproducible build output. `mvn clean` removes/regenerates it. It is not source or the Neon database.

## 6. Every backend Java file

Paths in the tables are relative to `backend/src/main/java/com/shiori/`.

| File | Responsibility and important details |
|---|---|
| `ShioriApplication.java` | `@SpringBootApplication` entry point; scans the application package and starts Spring. |
| `auth/AuthController.java` | `/api/auth` registration, CSRF, login and current-user methods; explicitly saves authenticated SecurityContext through the HTTP-session repository. |
| `user/User.java` | JPA `users` entity. Default USER/ACTIVE, generated Long identity, timestamps, protected no-arg constructor, persistence-time creation timestamp. Has `suspend`, `restore`, `recordSuccessfulLogin`; existence of those methods does not mean every flow invokes them. |
| `user/Role.java` | Member enums USER and legacy ADMIN. These are not admin security categories. |
| `user/AccountStatus.java` | Member ACTIVE/SUSPENDED enum. |
| `user/UserRepository.java` | `JpaRepository<User,Long>` with find/existence operations for username/email. |
| `user/UserService.java` | Transactional registration: trim username, normalize email with Locale.ROOT, enforce password byte limit, check duplicates, hash password, save USER. |
| `user/RegistrationRequest.java` | Mutable JSON DTO; username/email/password constraints and getters/setters. |
| `user/LoginRequest.java` | Nonblank `usernameOrEmail` and `password` JSON DTO. |
| `user/UserResponse.java` | Safe registration response record: id, username, email, role, status, createdAt; excludes password hash. |
| `user/LoginResponse.java` | Record: message, username, role. Used for login and `/me`; no member id or onboarding field. |
| `user/UserAlreadyExistsException.java` | Expected registration conflict. |
| `user/InvalidPasswordException.java` | Expected password byte-limit validation failure. |
| `security/ShioriUserDetailsService.java` | Trims login identifier, searches username then lowercased email, maps stored BCrypt/role and disables non-ACTIVE accounts when loading credentials. |
| `security/SecurityConfig.java` | Member BCrypt bean, DAO authentication provider/manager, session context repository, CORS, cookie-based CSRF, session policy, access rules and logout filter. |
| `error/ErrorResponse.java` | Member error record: code, message, timestamp. |
| `error/GlobalExceptionHandler.java` | Controller advice for duplicate users, invalid password, Bean Validation and authentication exceptions. Does not automatically standardize all security-filter failures or database exceptions. |
| `admin/AdminIdentity.java` | Secure random IDs/tokens; category/status enums; exact ID format/composition; 32-byte opaque tokens. |
| `admin/AdminCrypto.java` | TOTP, replay-aware verification, Base32 encoding, SHA-256 digests, AES-GCM seed encryption and versioned keys. |
| `admin/AdminStore.java` | JDBC account lookup, rate buckets, audit insertion, invalidation and guard-row-serialized transactions. |
| `admin/AdminService.java` | Admin passwords/login/MFA, enrollment, bootstrap, provisioning, sessions, recovery, reauthentication, status changes, audit and bounded security rules. |
| `admin/AdminSession.java` | Request-only authenticated admin principal and public View; serialized view excludes session digest/credentials. |
| `admin/AdminSessionFilter.java` | Reads admin cookie, resolves current database session, creates admin security authority; sets no-store/no-referrer; controlled JSON failures. |
| `admin/AdminConfiguration.java` | Admin beans, external key configuration, UTC clock and first-priority `/api/admin/**` security chain with method security. |
| `admin/AdminController.java` | HTTP request validation, browser binding, admin cookies, CSRF/session rotation, API methods and generic admin error handling. |
| `admin/AdminProvisioning.java` | Explicit interactive operator console for first Super Admin and offline recovery. Not a web endpoint, startup bean or migration runner. |
| `admin/AdminProblem.java` | Administrative status/code exception with a generic public message. |

There are 27 application Java source files in this snapshot. Do not resurrect the old `identity` package alongside these classes without a deliberate refactor.

## 7. Build and dependency configuration

The Maven coordinates are `com.shiori:backend:0.0.1-SNAPSHOT`, display name SHIORI Backend. The Java release target is 25. The Boot Maven plugin packages an executable archive named `backend-0.0.1-SNAPSHOT.jar`.

Declared dependencies in [the POM](backend/pom.xml):

1. `com.google.zxing:core:3.5.4` — local enrollment QR encoder.
2. `spring-boot-starter-webmvc` — REST/MVC and embedded servlet container.
3. `org.postgresql:postgresql`, runtime — PostgreSQL JDBC driver.
4. `spring-boot-starter-data-jpa` — member ORM, repository and JDBC infrastructure.
5. `spring-boot-starter-flyway` — startup migration integration.
6. `flyway-database-postgresql` — Flyway's PostgreSQL database support.
7. `spring-boot-starter-security` — authentication/security filter chains.
8. `spring-boot-starter-validation` — request validation.
9. `spring-boot-starter-actuator` — health endpoints.
10. `spring-boot-starter-test`, test scope — JUnit/Mockito/Spring test infrastructure.
11. `spring-security-test`, test scope — security HTTP test helpers.

Most versions are managed by the Boot parent. Supplied deployment logs showed Spring beans 7.1.0 and Flyway 12.11.0. Some older admin security documentation labels Security 7.2; this handover does not silently declare that text to be the resolved dependency version. Use `mvn dependency:tree` on the actual release checkout to establish resolved dependencies.

ZXing's upstream Apache-2.0 license is deliberately shipped in backend resources; retain [backend notices](backend/THIRD_PARTY_NOTICES.md) and the license when distributing. No SHIORI-wide project license was selected by this work.

## 8. Environment configuration

### 8.1 Member application/database variables

| Variable | Consumer / meaning |
|---|---|
| `DB_HOST` | JDBC application host; the Neon pooler host was used for normal application traffic. Host only, no URI scheme or password. |
| `DB_DIRECT_HOST` | JDBC Flyway host; the direct/non-pooler Neon endpoint was used for migration connections. |
| `DB_NAME` | Database name, historically `shioridb`. |
| `DB_USERNAME` | PostgreSQL role name. Transfer privately even though the username alone is not the password. |
| `DB_PASSWORD` | PostgreSQL password; never commit or paste into documentation. |

Current URL templates:

```properties
spring.datasource.url=jdbc:postgresql://${DB_HOST}/${DB_NAME}?sslmode=require
spring.flyway.url=jdbc:postgresql://${DB_DIRECT_HOST}/${DB_NAME}?sslmode=require
```

Neon's copied `postgresql://user:password@host/database` connection string is not interchangeable with these split settings. Java uses a `jdbc:postgresql://...` URL. `DATABASE_URL`, `DATABASE_URL_POOLED` and `DATABASE_URL_UNPOOLED` were present in setup examples, but the current Spring properties do not read them automatically.

### 8.2 HTTP and cookie configuration

Current checked-in defaults are **`server.port=8080`** and **`server.address=127.0.0.1`**. The prior conversation proposed `${PORT:8080}`/`0.0.0.0`, but the latest duplicate-migration repair did **not** apply that unrelated properties change.

For Render, verify privately that its service environment supplies `SERVER_PORT=10000` (or the actual assigned PORT) and `SERVER_ADDRESS=0.0.0.0`, or make an approved code change to read PORT. `EXPOSE 10000` in a Dockerfile does not change Spring's listening address or port. The supplied Render log did initialize port 10000, so a deployment override existed then; its exact present dashboard values were not read.

Earlier public member responses showed `JSESSIONID` with Secure, HttpOnly and SameSite=None. The base properties inspected now do not set those session-cookie values. Verify the deployed environment (for example `SERVER_SERVLET_SESSION_COOKIE_SECURE` and `SERVER_SERVLET_SESSION_COOKIE_SAME_SITE`) rather than assuming the base source reproduces the historical response. The admin security profile deliberately specifies Strict semantics for its context cookies.

### 8.3 admin security variables

Activate `SPRING_PROFILES_ACTIVE=admin` to load [application-admin.properties](backend/src/main/resources/application-admin.properties).

| Variable | Default / purpose |
|---|---|
| `ADMIN_ENABLED` | false; operations fail closed while disabled. |
| `ADMIN_TOTP_KEY` | Empty by default; required durable Base64-encoded 32-byte AES key. |
| `ADMIN_TOTP_KEY_VERSION` | `v1`; labels active encryption key. |
| `ADMIN_PREVIOUS_TOTP_KEY` | Empty; optional previous key for decrypting old ciphertext. |
| `ADMIN_PREVIOUS_TOTP_KEY_VERSION` | Empty; must differ from active version if a previous key is supplied. |
| `ADMIN_SECURE_COOKIE` | true; false is accepted only with explicit `server.address=127.0.0.1`. |
| `ADMIN_IDLE_SECONDS` | 900; accepted range 60–1800. |
| `ADMIN_ABSOLUTE_SECONDS` | 28800; must be at least idle timeout and at most eight hours. |
| `ADMIN_PROVISIONING_ENABLED` | Console must receive exact `true` before bootstrap/recovery can run. |
| `ADMIN_OFFLINE_RECOVERY_ENABLED` | Additional console-only exact `true` flag for offline recovery. |
| `DB_URL` | Console provisioning JDBC URL without embedded user/password. Web startup instead uses DB_HOST/DB_DIRECT_HOST/DB_NAME. |

The profile additionally disables SQL logging, uses HttpOnly/secure/Strict HTTP-session cookies, disables forwarded-header processing and suppresses server error messages, binding errors and stack traces.

The admin classes/chain are source-defined even without the profile; the profile loads the environment mappings. A disabled admin service does not disable Flyway or stop the V3 schema from being considered at startup. A missing usable key results in `UNAVAILABLE`; malformed key configuration can fail bean creation.

Do not generate a new encryption key on every deployment. Without the key/version corresponding to stored ciphertext, enrolled administrators cannot decrypt their TOTP seed. Database restore and encryption-key backup must be planned together.

### 8.4 Storage variables discussed earlier

`AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` and `S3_BUCKET` belonged to the Neon S3-compatible storage setup. The historical bucket was `uploads` and region Singapore. They are not required by the inspected authentication implementation and should not be added to frontend environment variables.

### 8.5 Environment-file mechanics

`.env.local` is a **file**, not a folder. Shell `source` plus `set -a` exported the owner's backend variables locally. Spring Boot does not automatically load arbitrary `.env.local` files. The Neon VS Code extension also does not export them for Maven.

Render's Environment Variables are independent of local files. For the current backend, enter values privately in Render's environment settings. A secret-file upload is not additionally required just because local development used an env file. Never put backend credentials in `VITE_` variables or public frontend bundles.

## 9. Database schema and Flyway

### 9.1 V1: users

[V1__CreateUsers.sql](backend/src/main/resources/db/migration/V1__CreateUsers.sql) creates:

| Column | Type / rule |
|---|---|
| id | BIGINT, generated by default as identity, primary key |
| username | VARCHAR(50), NOT NULL, UNIQUE |
| email | VARCHAR(254), NOT NULL, UNIQUE |
| password_hash | VARCHAR(255), NOT NULL |
| role | VARCHAR(10), NOT NULL, default USER; CHECK permits USER/ADMIN |
| status | VARCHAR(10), NOT NULL, default ACTIVE; CHECK permits ACTIVE/SUSPENDED |
| created_at | TIMESTAMPTZ, NOT NULL, default CURRENT_TIMESTAMP |
| last_login_at | Nullable TIMESTAMPTZ |

Uniqueness is stored on the actual column values. Email lowercasing is performed in application registration; no case-insensitive email index is declared by V1. Username case folding is not implemented.

### 9.2 V2: onboarding flag

[V2__AddOnboardingStatus.sql](backend/src/main/resources/db/migration/V2__AddOnboardingStatus.sql):

```sql
ALTER TABLE users
    ADD COLUMN onboarding_complete BOOLEAN NOT NULL DEFAULT FALSE;
```

This adds a schema flag; the inspected member entity/response does not yet map/expose it. There is no completed preference API or onboarding-completion write flow merely because this column exists.

### 9.3 V3: dedicated administration schema

[V3__SentinelRealm.sql](backend/src/main/resources/db/migration/V3__SentinelRealm.sql) creates eight tables, not eight new production-ready business modules.

| Table | Fields and important constraints |
|---|---|
| `sentinel_accounts` | UUID id; unique case-sensitive administrator_id VARCHAR(16) COLLATE C; display_name VARCHAR(100); nullable password_hash; category SUPER_ADMIN/MODERATOR; status PENDING_ENROLLMENT/ACTIVE/SUSPENDED/REVOKED; mfa_enrolled false; encrypted TOTP text and key version; last_totp_step default -1; credential_version default 1; created_by self-FK; created_at/updated_at/last_login_at. ID length/composition CHECKs; enrolled requires hash/cipher/key; ACTIVE requires enrollment. Category/status index. |
| `sentinel_guard` | Singleton integer primary key constrained to 1; nullable bootstrap_account FK. Seed row inserted by migration. Durable transaction serialization point and bootstrap marker. |
| `sentinel_invitations` | token_hash CHAR(64) primary key, account FK, expiry, consumed timestamp; account index. |
| `sentinel_challenges` | token_hash PK, account FK, browser context hash, LOGIN/ENROLL kind, credential version, expiry, attempts constrained 0–5, consumed timestamp; context and expiry indexes. |
| `sentinel_sessions` | token_hash PK, account FK, originating challenge/context hashes, credential version, password-authenticated/MFA/last-activity/expiry timestamps; account index. |
| `sentinel_recovery_codes` | code_hash PK, account FK, consumed timestamp; account index. |
| `sentinel_rate_limits` | bucket_hash PK, window_start timestamp, attempts count. |
| `sentinel_audit` | UUID id, actor and target account FKs, event label VARCHAR(60), occurred_at timestamp; descending time index. |

The script preserves existing users and legacy ADMIN rows. It does not promote anyone or populate a default admin/password. A fresh database with all migrations has users + eight admin security tables + `flyway_schema_history`. The production schema after the latest push is unverified.

### 9.4 Naming and change rules

Flyway versioned filenames are `V<number>__<description>.sql`: **two underscores** deliberately separate version from description. Each version must be unique in the configured locations.

- V1 and V2 were already applied in the historical Neon evidence. Preserve their contents and names.
- V3 is the pending/additive admin security migration in the repaired code.
- Allocate the next unused version for future changes; coordinate numbers with teammates before merging.
- Do not edit Flyway's recorded checksum/history to conceal a content mismatch.
- Do not reset production data or run Flyway clean as a routine fix.
- A filename rename of an already-applied migration elsewhere requires checking that environment's history first. The observed failing Render database recorded onboarding as V2; the isolated team admin security test had used its own unrelated V2 numbering.
- `spring.jpa.hibernate.ddl-auto=none` means JPA is not being asked to create/update the schema.
- `mvn test` normally does not start the shared application. `mvn spring-boot:run` and the actual deployed JAR do run Flyway against their configured DB.

Read-only SQL used to inspect schema/history:

```sql
SELECT installed_rank, version, description, script, checksum, success
FROM public.flyway_schema_history
ORDER BY installed_rank;

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'users'
ORDER BY ordinal_position;
```

These are queries to run only with appropriate database access; they were not executed against Neon while preparing this handover.

## 10. Member registration

`POST /api/auth/register` accepts:

```json
{"username":"example_member","email":"member@example.invalid","password":"<individual password>"}
```

The angle-bracket password is a documentation placeholder, not a shared credential.

Request validation: username nonblank, max 50 characters; email nonblank, valid email format, max 254; password nonblank, 8–72 Java characters by `@Size`. UserService separately rejects passwords above 72 UTF-8 bytes.

Execution:

1. Bean Validation rejects invalid DTO fields.
2. Username is trimmed; email is trimmed and lowercased with Locale.ROOT.
3. Password bytes are counted without trimming or changing the password.
4. Existing username/email checks return a friendly conflict.
5. BCrypt hashes the password; only the hash is stored.
6. The User constructor/defaults assign USER and ACTIVE.
7. Repository saves inside a transaction.
8. Safe UserResponse returns HTTP 201.

The registration body cannot request a privileged role. Registration does not log in the member, create an administrator account, verify mailbox ownership or send an OTP.

Database UNIQUE constraints still matter: two concurrent requests can pass prechecks. The current advice does not explicitly translate `DataIntegrityViolationException`; the next maintainer should test and agree the resulting race/error behavior rather than assume every race becomes the same friendly 409.

## 11. Member login and sessions

`POST /api/auth/login` accepts `usernameOrEmail` and `password`, both nonblank. Identifier lookup tries trimmed username first, then normalized email. An inactive/suspended account is mapped as disabled during credential loading.

AuthenticationManager uses DaoAuthenticationProvider and BCrypt. On success, AuthController creates a SecurityContext, sets the Authentication, places it in SecurityContextHolder, and explicitly saves it through HttpSessionSecurityContextRepository.

This explicit save is why a later request carrying the JSESSIONID can remain logged in. The successful JSON message alone is not the session. This implementation uses cookie sessions, not a newly invented JWT access/refresh pair.

Successful login response:

```json
{"message":"Login successful","username":"example_member","role":"USER"}
```

Authenticated `GET /api/auth/me` returns the same basic shape with message `Authenticated`. It does not return immutable userId, email, onboardingComplete, verifiedPhone or emailVerified.

`POST /api/auth/logout` is handled by Spring's logout filter, not a method in AuthController. Configured behavior clears authentication, invalidates the HTTP session and deletes JSESSIONID. Historical curl output showed a 302 redirect to `/login?logout`; a JSON-friendly success contract has not been added in the inspected source.

`recordSuccessfulLogin` exists in User, but the inspected member AuthController/UserDetailsService do not call it. Do not report last_login_at as maintained by this login path without adding/verifying that behavior.

The custom member login method does not visibly invoke a SessionAuthenticationStrategy/session-id rotation in its own source. This should be reviewed/tested before making a session-fixation-protection claim. Member session revocation after an already-authenticated account is suspended is also not explicitly implemented as a per-request database recheck here. admin security has stronger version/status checks; do not assume those apply to member sessions.

## 12. Member CSRF and CORS

### 12.1 CSRF flow

1. GET `/api/auth/csrf` to obtain a token/cookie.
2. Retain cookies for that backend host.
3. With the current cookie repository + `.spa()` configuration, use the raw `XSRF-TOKEN` cookie value in `X-XSRF-TOKEN` for mutations.
4. Send the cookie and header together, plus JSON Content-Type for JSON bodies.
5. Refresh token/cookie state when authentication/logout changes it; do not hardcode captured token values.

The JSON CsrfToken can be an XOR-masked token different from the plain cookie. The earlier output visibly showed different JSON and cookie tokens. The successful recorded member curl flow used the **raw cookie token**. Do not copy that rule onto the admin security API, whose header uses its returned session-backed XOR token instead.

The member XSRF cookie is configured HttpOnly=false so a same-site JavaScript client can read it, Secure=true, SameSite=None, Path=/. This does not let Vercel JavaScript read a different origin's Render cookie. A production cross-origin token strategy still needs to be agreed/implemented; cookie-only curl success does not solve it automatically.

Do not disable CSRF or mark all registration/admin mutations ignored to bypass a 403. Public `permitAll` controls authentication requirements; it does not exempt a POST from CSRF checks.

### 12.2 Configured member CORS

- Only `https://shiori-gamma.vercel.app` is listed as allowed origin.
- Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS.
- Request headers: Content-Type, Accept, X-XSRF-TOKEN.
- Credentials allowed: true.
- Form login and HTTP Basic are disabled.
- Health, CSRF, registration and login are permitted; other member-chain requests require authentication.

A localhost frontend origin is not currently on that allowlist. Adding another origin is a deliberate environment/configuration change. With credentials, do not replace the explicit origin with a wildcard.

CORS is browser enforcement. curl does not enforce it. A 200 OPTIONS response is insufficient unless the expected allow-origin/allow-credentials/method/header values are present.

Cross-site cookies can still be blocked by browser privacy settings despite correct CORS and SameSite=None. Resolve production browser architecture and test the real Vercel/Render path before declaring browser login complete.

## 13. Member API and error reference

| Method | Path | Authentication / CSRF | Result |
|---|---|---|---|
| GET | `/actuator/health` | Public | 200 when healthy; can be 503 if aggregate health is DOWN |
| GET | `/api/auth/csrf` | Public | Spring CsrfToken fields `headerName`, `parameterName`, `token`; may set cookie |
| POST | `/api/auth/register` | Public authentication rule; CSRF required | 201 UserResponse; 400 validation; 409 known duplicates |
| POST | `/api/auth/login` | Public authentication rule; CSRF required | 200 LoginResponse + session; controller authentication failure mapped to 401 |
| GET | `/api/auth/me` | Authenticated | 200 LoginResponse; historical anonymous request returned empty 403 |
| POST | `/api/auth/logout` | Spring logout/CSRF behavior | Historical 302 redirect; clears session |

Member advice responses use `{code,message,timestamp}`:

| Trigger | HTTP | code / message behavior |
|---|---|---|
| UserAlreadyExistsException | 409 | USER_ALREADY_EXISTS; known username/email conflict message |
| InvalidPasswordException | 400 | VALIDATION_ERROR; password must fit 72 UTF-8 bytes |
| MethodArgumentNotValidException | 400 | VALIDATION_ERROR; first field error, or generic request-validation fallback |
| AuthenticationException in controller handling | 401 | AUTHENTICATION_FAILED; generic invalid username/password |

Filter-level CSRF/access denial can happen before controller advice and may have an empty body. Malformed JSON and database failures do not have dedicated custom branches here. Client code must check response status/content type before assuming every error has the above schema.

## 14. Frontend contract gaps

Current [member service](frontend/src/features/auth/auth.service.ts) starts with `configuredAdapter = null`. A declared `configureAuthAdapter` function does not prove somebody invoked it. The inspected entry point does not configure it. Missing integration deliberately reports “Authentication is temporarily unavailable. Please try again later.”

| Frontend expectation | Current member backend | Required agreement |
|---|---|---|
| Email or phone identifier | Username or email | Verified phone storage/normalization/provider flow, or a clearly agreed reduced scope |
| Full name, email, phoneE164, password, acceptedTerms registration | Username/email/password only | DTO/entity/schema design, validation, consent retention and API fields |
| Session `{kind:'member',userId,onboardingComplete}` | `/me` returns message/username/role | Stable member ID and server-backed completion state; never fabricate a session from submitted input |
| Frontend default password 15–128 codepoints | Member 8–72 characters + <=72 UTF-8 bytes | Align policy on server and adapter; do not silently weaken either |
| Password reset request/context/new-password operations | No reset endpoint/service | Token expiry/single-use/delivery/revocation contract |
| Google login | No OAuth dependency/controller/provider configuration established | Approved provider registration, callback flow, identity linking and session behavior |
| Phone-assisted QR login | No member QR challenge/approval API | Expiring server challenge, authenticated phone approval, browser binding and final session confirmation |
| Email OTP login/verification | Not implemented | Mail provider, code hashing, expiry, limits, attempts, verified-email state |
| Phone OTP | Not implemented | SMS/provider policy, verified phone state and abuse controls |
| Onboarding load/save/complete | No preference persistence API; V2 flag only | Ownership, durable acknowledgments, revisions/idempotency and session refresh |
| Member personal actions/library | No completed API | Identity-scoped persistence/order/conflict agreement |

The old `AuthAdapter.adminSignIn({email,password})` declaration remains compatibility source. Active administrator routes use the **dedicated admin security adapter**, so it should not be mistaken for the current admin protocol.

admin security frontend files worth reading are [admin.service.ts](frontend/src/features/admin/admin.service.ts), [AdminAuth.tsx](frontend/src/features/admin/AdminAuth.tsx) and [AdminRoute.tsx](frontend/src/features/admin/AdminRoute.tsx). They were inspected, not changed during this handover.

## 15. admin security purpose and permissions

The final requested admin model was: server-generated Admin ID, password and mandatory TOTP; Super Admin and Moderator; no public admin registration. `/admin/login` is a frontend page, not the backend authentication endpoint.

The owner requested these product permissions:

| Requested permission | Intended Super Admin | Intended Moderator | Current implementation boundary |
|---|---|---|---|
| View dashboard | Yes | Restricted/selected | Minimal authenticated Admin dashboard exists, not a full business dashboard |
| Manage members | Yes | Selected only | Future boundary; no completed member-admin module |
| Moderate content | Yes | Selected only | Future boundary |
| Manage Cinema Arena | Yes | Selected only | Future business/API module |
| Optional analytics | Yes | Selected only | Not implemented as complete analytics module |
| Security audit | Yes | No by default | Protected recent audit list implemented |
| Create admin accounts | Yes | No | Protected provisioning implemented |
| Revoke admin access | Yes | No | Protected suspend/revoke with final-admin guard implemented |
| Change system settings | Yes | No | Platform configuration remains a boundary |

There is no generic database-backed per-permission assignment engine in V3. The implementation enforces role/category checks and returns capability labels. “Selected permissions” is still product work for modules that do not exist. Capability names ending `_BOUNDARY` explicitly mark future scope.

Super Admin Admin dashboard labels: ADMINISTRATOR_PROVISIONING, SECURITY_AUDIT, MEMBER_MANAGEMENT_BOUNDARY, MODERATION_BOUNDARY, PLATFORM_CONFIGURATION_BOUNDARY. Moderator labels: MODERATION_BOUNDARY and REPORT_HANDLING_BOUNDARY.

No four team emails, default Super Admin password or automatic `users.ADMIN` elevation exists. Provisioning staff access is an operator action, and each administrator should have their own identity/password/authenticator.

## 16. admin security identity and lifecycle

IDs are case-sensitive and 12–16 characters; generation uses 16 characters: `SA@` or `MD@` plus 13 random characters. The suffix must independently include uppercase, lowercase, digits and a symbol from `@#$%&*!_-`. Prefix text is not an authorization grant.

SecureRandom generates candidates; rejection sampling is bounded to 128 attempts. Account creation retries a conflicting generated ID up to eight times using `ON CONFLICT DO NOTHING`, without leaving an orphan account or aborting the whole transaction.

Login does not trim/lowercase the ID. The selected category must match the stored one. Wrong password, wrong category, unknown ID and inactive identity return generic credentials failures rather than revealing existence.

Lifecycle:

```text
Explicit provisioning → PENDING_ENROLLMENT → invitation/password/QR/TOTP verification → ACTIVE
ACTIVE → SUSPENDED or REVOKED by authorized Super Admin
Controlled recovery → PENDING_ENROLLMENT → new authenticator enrollment
```

Enrollment success does not automatically log in. Recovery does not bypass MFA. Category is not mutable through an exposed role-change endpoint. The final active Super Admin cannot be suspended/revoked; authorized recovery can temporarily return that identity to pending enrollment.

## 17. admin security passwords, TOTP and encryption

Admin passwords require at least 15 Unicode codepoints and at most 72 UTF-8 bytes. No forced symbol/uppercase composition rule is applied to passwords. This is separate from generated ID composition. BCrypt cost is 12, and nonexistent accounts use a same-cost dummy hash check.

TOTP uses a 20-byte random seed, HMAC-SHA1, six digits and 30-second steps with ±1-step tolerance. Successful consumption advances `last_totp_step`; an already-consumed or older step cannot be replayed through another challenge.

Challenges are 32 random bytes encoded URL-safe without padding, stored as SHA-256 hashes. Login/enrollment challenge lifetime is five minutes, with at most five code attempts and current credential-version/browser-context checks.

AES-256-GCM protects stored seeds with a fresh 12-byte nonce and a 128-bit tag. Account UUID plus key version is authenticated additional data, so ciphertext is bound to that account/version. The database stores ciphertext and version, not the raw key. Seeds are cleared from transient byte arrays where the service handles them.

QR encoding is performed locally by ZXing. The QR contains a standard otpauth URI with SHIORI/account label, issuer, SHA1, six digits and 30-second period. The returned `boolean[][] modules` includes quiet-zone encoding; the frontend renders it locally and supports manual Base32 entry. Enrollment seed/QR is returned only for a live enrollment attempt.

This QR enrolls an authenticator. It is **not** the proposed member “scan on phone, approve browser login” feature.

## 18. admin security sessions, CSRF and browser deployment

The administrator security chain has `@Order(1)` and matches `/api/admin/**`. It uses NullSecurityContextRepository and request-only principals. A member HTTP session or legacy ROLE_ADMIN cannot supply administrator authority.

After password verification the response is MFA_REQUIRED, not an authenticated admin session. Valid MFA creates a new opaque cookie token; only its digest is persisted. The controller rotates the existing HTTP session ID and drops the old admin CSRF token.

`SHIORI_ADMIN_SESSION` is HttpOnly, Secure by default, SameSite=Strict, host-scoped, Path=/api/admin and nonpersistent. One live administrative session per identity is retained on successful login. Each request resolves current status, enrollment, credential version, idle timeout and absolute expiry from PostgreSQL.

Default idle expiry is 15 minutes and absolute expiry is eight hours. Passive session polling does not refresh idle time. Successful authenticated security operations do; failed reauthentication does not. Sensitive operations require **both password and MFA checks younger than five minutes**; delayed MFA must not make an old password check look fresh.

Admin CSRF GET returns `{headerName:'X-ADMIN-CSRF',token}` and establishes HTTP-session context. The HTTP session stores a browser binding and independent CSRF token; it is not itself admin authority. Mutations use that returned XOR token, not the member raw-cookie rule. The adapter fetches current CSRF before every mutation. Logout/MFA rotate CSRF state; logout clears the binding and admin cookie.

The dedicated adapter calls **relative** `/api/admin/...` with `credentials:'same-origin'`, no-store and a 15-second abort timeout. The development Vite proxy forwards `/api/admin` to `http://127.0.0.1:8080` only. That proxy is development configuration, not a production Vercel route.

For production, an approved same-origin proxy/deployment topology is required. Pointing a relative Vercel request at nothing, or merely setting a generic backend URL elsewhere, does not wire this adapter. Cross-site Vercel→Render requests will not automatically work with SameSite=Strict admin cookies. The admin chain does not explicitly enable the member chain's credentialed CORS configuration. Do not weaken cookies/CSRF as an unreviewed workaround.

Cancellation is bound to the initiating browser. If verification already minted a session for that challenge, cancellation revokes it. Abort/network failure is an unknown outcome, not proof of server rollback. Re-entering protected pages must confirm current server state.

## 19. admin security endpoint reference

All paths below are prefixed with `/api/admin`. Mutations require JSON and the admin CSRF header/browser context, even when initial authentication is not yet required. Normal successful JSON responses default to 200 unless specified below.

| Method/path | Body | Result / authority |
|---|---|---|
| GET `/auth/csrf` | None | headerName/token; service must be available |
| POST `/auth/login` | administratorId, password, category | MFA_REQUIRED, challengeId, expiresAt; password alone gives no admin session |
| POST `/auth/mfa/verify` | challengeId, code | Authenticated session view + admin cookie |
| POST `/auth/mfa/cancel` | challengeId | 204; browser-bound cancellation/revocation |
| GET `/auth/session` | None | Session view, or 401 without valid authority |
| POST `/auth/logout` | `{}` | 204; invalidates bound admin sessions/challenges, clears cookie |
| POST `/auth/enrollment/start` | invitationToken, password | ENROLLMENT_REQUIRED, challengeId, expiresAt, manualSecret, modules |
| POST `/auth/enrollment/verify` | challengeId, code | ENROLLED, ten recoveryCodes; does not mint session |
| POST `/auth/recovery` | administratorId, password, recoveryCode | New invitation; revokes old sessions, requires reenrollment |
| POST `/auth/reauthenticate` | password, code | VERIFIED; valid admin session required |
| POST `/auth/recovery-codes` | `{}` | Ten replacement codes; recent authentication required |
| POST `/auth/password` | password | SIGNED_OUT; changes password/revokes sessions, recent authentication required |
| GET `/dashboard` | None | session + capabilities; Super Admin or Moderator |
| POST `/identities` | category, displayName | Invitation object; Super Admin and recent password/MFA |
| POST `/identities/invitation` | accountId UUID | Replacement invitation for pending identity; Super Admin/recent auth |
| POST `/identities/status` | accountId, status SUSPENDED or REVOKED | UPDATED; Super Admin/recent auth/final-active guard |
| GET `/security/audit` | None | Latest up to 100 audit rows; Super Admin |

Session view fields: status AUTHENTICATED, accountId UUID, administratorId, displayName, category, authenticatedAt, mfaAt and expiresAt. It never includes sessionHash or a password hash.

Invitation fields: accountId, administratorId, invitationToken, expiresAt. Deliver tokens privately, never in URLs or ordinary logs.

Admin failures use `{status:<code>,message:'Administrative request could not be completed.'}`. Codes include UNAVAILABLE/503, UNAUTHENTICATED/401, INVALID_CREDENTIALS/401, INVALID_CHALLENGE/401, INVALID_CODE/401, ACCESS_DENIED/403, REAUTH_REQUIRED/403, FINAL_SUPER_ADMIN/409, RATE_LIMITED/429 and PASSWORD_POLICY/400. RATE_LIMITED sets Retry-After: 300 in the controller handler. DTO validation can be processed through global member-style advice; clients should not assume every possible failure has identical fields.

The adapter exposes login, verify, cancel, session, controlRoom, logout, enrollment, recovery, reauthentication, provisioning and recovery-code methods. Backend reinvitation, status, password-change and audit endpoints exist even where the current adapter does not expose an equivalent method. Do not invent UI completeness from endpoint presence.

## 20. Provisioning and recovery

There is no public registration, default admin, startup bootstrap or HTTP bootstrap endpoint. Source presence does not mean the four team members already have access.

Operator sequence, only after agreeing the target database and applying migrations:

1. Configure Java 25 and obtain authorized DB and durable encryption-key access privately.
2. Compile and build the runtime classpath from `backend/`:

   ```bash
   mvn compile dependency:build-classpath -Dmdep.outputFile=target/admin-classpath.txt
   ```

3. Inject DB_URL (JDBC without credentials inside URL), DB_USERNAME, DB_PASSWORD, ADMIN_TOTP_KEY and optional version privately.
4. In an interactive terminal, explicitly enable provisioning and invoke:

   ```bash
   ADMIN_PROVISIONING_ENABLED=true java -cp "target/classes:$(cat target/admin-classpath.txt)" com.shiori.admin.AdminProvisioning bootstrap
   ```

5. Enter initial Super Admin display name. The console returns ID and a one-time 24-hour invitation token. No email is sent.
6. Deliver the invitation through an approved private channel. On `/admin/enroll`, enter it, choose an individual password and configure/verify the authenticator.
7. Save ten recovery codes privately. Enrollment completion is followed by a separate fresh-code login at `/admin/login`.
8. Later administrators are provisioned by an authenticated Super Admin with recent password and MFA, through the protected API/Admin dashboard.

The console refuses noninteractive invocation, missing flags/configuration, embedded user/password in DB_URL and unsupported actions. It does not run Flyway; schema creation must already be complete. The runtime Docker image contains only app.jar and a JRE, so the `target/classes` console command is a local/operator-checkout procedure, not a command guaranteed available in Render's container/shell/free plan.

Canceling enrollment may leave the invitation already consumed. Obtain an authorized reinvitation rather than reusing the old token or bypassing enrollment.

Normal recovery needs exact ID, password and one valid unused recovery code. It consumes the code atomically, invalidates old codes/sessions/challenges, increments credential version, clears old TOTP data and returns a fresh enrollment invitation.

If the final Super Admin loses both authenticator and recovery codes, a separately authorized database operator can use:

```bash
ADMIN_PROVISIONING_ENABLED=true ADMIN_OFFLINE_RECOVERY_ENABLED=true java -cp "target/classes:$(cat target/admin-classpath.txt)" com.shiori.admin.AdminProvisioning offline-recover
```

It asks for exact ID and a typed confirmation, audits OFFLINE_RECOVERY and returns to pending enrollment. Revoked identities cannot be resurrected through this route. This is a powerful database-operator procedure, not a normal frontend operation.

## 21. Concurrency, rate limits and audit

`AdminStore.mutate` locks the singleton guard row with `SELECT ... FOR UPDATE`. It deliberately serializes the small administrative security workload across app instances. BCrypt work is kept outside that lock where implemented. Expected domain denials commit attempt/consumption/audit changes; unexpected exceptions roll back.

Atomic operations protect single-use challenge consumption, invitations, recovery codes, ID collisions and final-Super-Admin revocation races. Credential-version increments invalidate previously authenticated sessions after revocation/recovery/password changes.

Rate windows are five minutes. Old buckets are cleaned when rate checks run; at most 10,000 active buckets are accepted. Source buckets allow 120 for the action; account/context limits vary: login 10, enrollment context/account 10, MFA context 30 and account 20, recovery 5, reauthentication 5, denied-audit sampling 30. There is no claim of distributed edge/DDoS protection beyond these database-backed application controls.

Audit records use internal actor/target UUIDs, fixed labels and timestamps. They deliberately omit passwords, seeds, codes, token plaintext and hashes of passwords. Events include provisioning, invitations, bootstrap, login/MFA outcomes, enrollment, recovery, password changes, reauthentication, account status changes, logout and access denial. Retention/archival, operational log redaction and edge observability still need team policy.

## 22. Local build and startup

From the repository root:

```bash
java -version
mvn -version
mvn -f backend/pom.xml test
mvn -f backend/pom.xml clean verify
```

Compile-only success is weaker than a test/build, and packaging without tests is weaker than a tested build. No member production DB connection is required for the default unit test run.

To start, first set authorized database variables in your own shell. If the owner already has a trusted private `backend/.env.local` containing shell-compatible assignments, their recorded approach was:

```bash
cd backend
set -a
source .env.local
set +a
mvn spring-boot:run
```

This executes a shell file; use only a trusted private file, never a downloaded arbitrary env script. It is not necessary to copy old exposed values into this handover. Keep the server terminal running; use another terminal for curl.

For isolated admin HTTP development, use approved disposable DB settings, activate the admin security profile, inject a private durable test key, keep server.address=127.0.0.1 and explicitly allow non-Secure admin security cookies only on that loopback server. Do not use the production database as a UI preview backend.

Starting a Spring process against a DB can run every pending Flyway migration. Decide the target before startup. Build success alone does not start the server or listen on port 8080.

## 23. Manual member smoke test

These are instructions for the incoming maintainer, not tests executed while writing this file. Use an authorized account/database. Registration creates real data if pointed at production. Commands require curl, awk and jq; run from Bash and paste only command blocks, not prior HTTP output or shell prompts.

### 23.1 Health and CORS

```bash
SHIORI_BASE=https://shiori-8qw7.onrender.com
curl -i "$SHIORI_BASE/actuator/health"

curl -i -X OPTIONS "$SHIORI_BASE/api/auth/login" \
  -H 'Origin: https://shiori-gamma.vercel.app' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type,x-xsrf-token'
```

For local checks replace SHIORI_BASE with the actual local address; current Secure member-cookie behavior must be considered for HTTP. Public HTTPS was the successful cookie-session test path. Expect allowed-origin/credentials headers for the exact Vercel origin. Cold starts may delay the first response; determine health from response/log evidence, not delay alone.

### 23.2 Fetch CSRF and retain cookies

```bash
SHIORI_COOKIE_JAR=$(mktemp /tmp/shiori-member-cookies.XXXXXX)
curl -fsS -c "$SHIORI_COOKIE_JAR" \
  "$SHIORI_BASE/api/auth/csrf"
SHIORI_CSRF=$(awk '$6=="XSRF-TOKEN" {print $7}' "$SHIORI_COOKIE_JAR")
test -n "$SHIORI_CSRF" && echo 'CSRF token loaded'
```

If the token is empty, stop and diagnose cookies/status/host. Do not send an empty header and misdiagnose the resulting 403 as a bad password. Reuse this jar throughout the sequence. It contains authentication material: keep it local, do not commit it and remove the specific temporary file when finished.

### 23.3 Login safely with prompted credentials

```bash
read -r -p 'Username or email: ' SHIORI_LOGIN_ID
read -r -s -p 'Password: ' SHIORI_LOGIN_PASSWORD
printf '\n'
export SHIORI_LOGIN_ID SHIORI_LOGIN_PASSWORD

jq -n '{usernameOrEmail:env.SHIORI_LOGIN_ID,password:env.SHIORI_LOGIN_PASSWORD}' | \
  curl -i -b "$SHIORI_COOKIE_JAR" -c "$SHIORI_COOKIE_JAR" \
    -H "X-XSRF-TOKEN: $SHIORI_CSRF" \
    -H 'Content-Type: application/json' --data-binary @- \
    "$SHIORI_BASE/api/auth/login"

unset SHIORI_LOGIN_ID SHIORI_LOGIN_PASSWORD
curl -i -b "$SHIORI_COOKIE_JAR" "$SHIORI_BASE/api/auth/me"
```

jq constructs valid JSON even when a password contains quotes/backslashes; the earlier ad hoc shell interpolation was less robust. Do not share verbose curl output containing live Set-Cookie headers.

### 23.4 Logout and verify session loss

```bash
curl -fsS -b "$SHIORI_COOKIE_JAR" -c "$SHIORI_COOKIE_JAR" \
  "$SHIORI_BASE/api/auth/csrf" -o /dev/null
SHIORI_CSRF=$(awk '$6=="XSRF-TOKEN" {print $7}' "$SHIORI_COOKIE_JAR")
curl -i -X POST -b "$SHIORI_COOKIE_JAR" -c "$SHIORI_COOKIE_JAR" \
  -H "X-XSRF-TOKEN: $SHIORI_CSRF" "$SHIORI_BASE/api/auth/logout"
curl -i -b "$SHIORI_COOKIE_JAR" "$SHIORI_BASE/api/auth/me"
unset SHIORI_CSRF
```

A 302 logout is the recorded default. The final `/me` must no longer return an authenticated member response. Member anonymous denial may be 403 in this configuration; do not require the admin security-specific 401 behavior on this endpoint.

### 23.5 Registration, duplicate and validation checks

On an approved disposable database, POST valid username/email/password JSON with cookie/header to register. Expect 201 and safe fields. Repeat exactly the same identity with a valid fresh CSRF state to exercise the intended 409 branch. Sending the same request without valid CSRF only tests a security 403, not duplicate handling.

Also test missing fields, malformed email, over-limit username/email, short password, exactly 72 UTF-8 bytes and above 72 bytes. The existing unit test covers the 74-byte Unicode rejection, not every boundary or controller response. Do not use a real user's identity for these fixtures.

## 24. Tests and exact evidence

### 24.1 Test files

| File under `backend/src/test/java/com/shiori/` | What it establishes |
|---|---|
| `user/UserServiceTest.java` | 37 `é` characters exceed byte limit, rejection before hashing/repository use. One test. |
| `MigrationTest.java` | Classpath SQL V*__*.sql resources must have unique Flyway MigrationVersion values; requires no DB. One test; added by latest fix. |
| `admin/AdminPrimitivesTest.java` | Five tests: ID composition/case, RFC6238 vectors, replay/window behavior, AEAD account/version binding/randomization, password bytes/secret-safe string representations. |
| `admin/AdminPostgresTest.java` | 24 explicit disposable PostgreSQL/application/HTTP integration tests. Disabled by default without test JDBC property. |

The 24 PostgreSQL tests cover:

1. Additive migrations, case-sensitive SQL identity and member ADMIN separation.
2. Concurrent singleton bootstrap.
3. Generic credentials/category failures and MFA authority.
4. TOTP replay, challenge expiry, attempts and cancellation.
5. Parallel MFA consumption with one winner.
6. Invitation expiry/redemption/single-use races.
7. Recovery consuming codes, revoking sessions and forcing reenrollment.
8. Role limits, final Super Admin protection and credential versions.
9. Idle/absolute expiry and recent authentication.
10. Passive polling not extending unattended sessions.
11. Both password and MFA recency after delayed MFA.
12. Failed reauthentication not extending idle time.
13. Bounded ID collision retries without orphan rows.
14. Recovery-code concurrency and denied revoked accounts.
15. Concurrent final-admin cross-revocation protection.
16. Secure-cookie defaults and rejecting non-loopback insecure settings.
17. Existing-pending bootstrap denial and nonprivileged offline recovery.
18. Positive HTTP CSRF/enrollment/password/MFA/cookie-rotation/logout sequence.
19. Member registration never granting admin and member context denied admin realm.
20. Real TypeScript adapter to Spring HTTP to PostgreSQL authentication/logout.
21. Decoding the actual local enrollment QR to its standard otpauth URI.
22. Configured BCrypt timing probe with secrets excluded.
23. Rate buckets expiring without permanent lockout.
24. Actual security chain denying members/incomplete MFA/CSRF violations/unclassified operations.

### 24.2 Disposable PostgreSQL procedure

These tests are intentionally destructive **inside their named throwaway database**: before each test they truncate admin security tables and users. They reject URLs outside `jdbc:postgresql://127.0.0.1:<port>/admin_test` and require `-Dadmin.test.disposable=true`. Never point them at Neon/team data or weaken those guards.

Example procedure; no persistent volume:

```bash
podman run --detach --rm --name shiori-admin security-test \
  --publish 127.0.0.1::5432 \
  --env POSTGRES_HOST_AUTH_METHOD=trust \
  --env POSTGRES_DB=admin_test postgres:18-alpine
podman port shiori-admin security-test 5432
```

Use the printed random local port in this command, replacing `<port>` before execution:

```text
mvn -f backend/pom.xml test -Dadmin.test.disposable=true -Dadmin.test.jdbc=jdbc:postgresql://127.0.0.1:<port>/admin_test
```

Install the approved Bun toolchain on PATH first if running the actual TypeScript-adapter test. The Java test starts `bun ../frontend/tests/admin.http-probe.ts` from the backend working directory.

When the test run is finished, stop only its explicit temporary container:

```bash
podman stop shiori-admin security-test
```

The `--rm` container's disposable DB disappears when stopped. The trust setting is acceptable only for this ephemeral loopback fixture, not production policy. Podman here is a test utility, not a return to the old MySQL-hosting architecture.

### 24.3 Most recent observed results

| Check | Actual result / limit |
|---|---|
| Duplicate regression before rename | Failed with duplicate migration version 2 and the two exact offending filenames |
| `mvn -B clean verify` after rename | BUILD SUCCESS: 31 discovered, 0 failures/errors, 24 integration tests skipped; seven executed tests passed |
| Packaged archive inspection | Only V1 CreateUsers, V2 AddOnboardingStatus, V3 SentinelRealm in BOOT-INF/classes/db/migration |
| Byte preservation | Old admin security V2 content equals new V3; existing users/onboarding migration contents unchanged |
| Extended disposable PostgreSQL 17 run | 31 tests: 30 passed, zero assertion failures, one environment error because Bun subprocess executable missing; not a full suite pass |
| Focused additive migration rerun | One PostgreSQL integration test passed; Spring application started successfully against throwaway DB |
| Disposable Flyway history | Versions 1/2/3, correct script names, success true for each |
| Production after `60cfb30` | Pending; no new successful Render log/health was provided |
| Fresh frontend/browser checks for latest fix | Not run; frontend source unchanged |

The team's earlier admin security evidence in Acceptance reports 29 backend tests and successful PostgreSQL18/TypeScript probes in its own environment. Keep that historical result separate from the latest 31-test run with a missing Bun executable. Count/source/environment changes explain why numbers differ; do not present the earlier pass as a fresh local pass.

Warnings about Mockito self-attachment, ByteBuddy dynamic agents, class-data sharing, Hibernate open-in-view and unavailable JTA appeared. In recorded passing runs these were warnings, not the duplicate migration failure. Future JDK compatibility and production tuning are separate maintenance items.

## 25. Render deployment

### 25.1 Dockerfile behavior

1. Build stage: `maven:3.9-eclipse-temurin-25`.
2. Workdir `/app`; copy pom.xml and src.
3. Run `mvn -DskipTests package`.
4. Runtime stage: `eclipse-temurin:25-jre`.
5. Copy the executable backend JAR to `/app/app.jar`.
6. Declare `EXPOSE 10000`.
7. Run `java -jar app.jar`.

The Docker build skips tests. It can succeed even when startup migration validation later fails. CI/local verification must therefore happen separately.

### 25.2 Settings recorded during setup

| Render setting | Intended value |
|---|---|
| Source | `ronartz/shiori` |
| Branch | `main` |
| Runtime | Docker |
| Root Directory | `backend` |
| Dockerfile Path | `./Dockerfile`, relative to backend |
| Docker Build Context | `.`, relative to backend |
| Docker Command override | Leave blank to use image ENTRYPOINT |
| Region | Singapore shown in setup |
| Compute | Free instance selected in screenshot |
| Environment | Private database variables plus required server/cookie/admin settings |
| Health check | Use publicly permitted `/actuator/health`; verify actual dashboard configuration |

Changing root directory can open a “Verify Settings” dialog. Dockerfile/build-context paths are relative to the root directory: do not accidentally make `backend/backend/Dockerfile`. Registry credentials were unnecessary for the public base images used here.

No complete current dashboard export was read. Verify settings against the actual service before editing. A Render “service live” result from 10 December does not establish that the latest 11 December deployment succeeded.

### 25.3 Latest rollout acceptance

- Confirm the deployed source SHA is `60cfb30` or a later descendant that retains the repair.
- Look for V3 resolution/application, successful schema validation and completed Spring/Tomcat startup.
- If duplicate V2 persists, verify the deployed branch/SHA/JAR rather than repeatedly retrying identical source.
- If a *different* error appears after V3, diagnose that new first cause; the rename is not a promise that all later configuration/business issues are solved.
- Confirm binding to 0.0.0.0 and Render's actual port.
- Confirm health HTTP 200 with appropriate readiness, then test the relevant authentication flow.
- Test browser Vercel routes separately; backend health is not frontend integration evidence.

## 26. Incidents and what they taught us

| Symptom | Evidence-based explanation / response |
|---|---|
| Postman pre-request XSRF missing | Script/cookie/env state was missing before an HTTP request; get CSRF and retain cookies first. |
| Registration 403 | Could be absent/mismatched cookie/header/host; duplicate-user logic was not necessarily reached. |
| JSON token differs from cookie | Masked request token versus raw cookie under member SPA CSRF handling; successful manual member test used raw cookie. |
| Secure cookies absent on HTTP | Current production cookie configuration is HTTPS-oriented; use appropriate local policy/HTTPS rather than assume a production cookie transfers over HTTP. |
| `curl: (7) Failed to connect` | Nothing listening at the chosen address/port at that time; compilation does not start server. |
| `Nothing to compile`, BUILD SUCCESS | Possible empty source skeleton; does not prove endpoints exist. |
| Unicode BCrypt failure | Character count is not UTF-8 byte count; explicit byte validation added. |
| Java editor “cannot resolve type” | Check package/source/classpath and Maven result; editor indexing can lag. Do not delete valid code based solely on hints. |
| Mockito agent warnings | Nonfatal in recorded runs; upstream future JDK/agent configuration still worth maintaining. |
| Maven metadata HTTP 401 | Earlier runs contacted protected Flyway/Redgate metadata feeds yet completed build. Exact user Maven settings cause was not inspected; do not invent credentials or suppress actual failures. |
| Dockerfile not found | Wrong root/path/context; Dockerfile belongs under backend. |
| No open ports during startup | Can be slow initialization or loopback/wrong port; first inspect the root exception. In latest log, duplicate migration stopped startup. |
| Health 503 but db UP | Database reachable while application liveness/readiness down; investigate startup/migration exception. |
| Flyway checksum mismatch | Restored migration did not match applied V2 contents; exact content restored, no history edit needed. |
| More than one migration version 2 | Onboarding and admin security both named V2 after merge; admin security renumbered V3, regression added. |
| Login returns 200, page unavailable | Member adapter null/unagreed contract; backend success does not wire the page. |
| OPTIONS 200 without CORS headers | HTTP request answered, but browser permissions still absent; explicit origin/credentials/headers added. |
| Logout 302 | Default Spring redirect, not necessarily failed invalidation; verify session gone. |
| Shell `HTTP/2`, `date:`, `headerName` errors | Response text/prompts were pasted as commands; copy commands only. |
| `^[[200~curl` or trailing `~` | Bracketed-paste artifact; cancel/re-enter clean command before installing tools unnecessarily. |
| Git push “fetch first” | Remote branch has commits missing locally; inspect/synchronize, do not overwrite teammate work by default. |
| `test2` remote deletion failed | Branch absent; not a backend error. |
| GitHub README still old | Local commit not pushed; commit and remote branch are separate. |
| Neon extension “endpoint not found” | Extension/project/connection metadata could differ from application's actual settings; successful app health did not establish extension correctness. |
| Bun missing in integration test | Tooling error in a test subprocess; 30 passing tests do not turn the full 31-test invocation green. |

## 27. Git and team synchronization

The owner previously used `identity`, `backend` and temporary integration branches; current work is on main. Remote history/branch lists change independently, so do not infer current branches from an old screenshot.

`git pull --rebase origin main` was explained as getting remote changes and replaying local commits on top; it resolved one rejected Dockerfile push. The rewritten Dockerfile commit appeared as `143f7a6`. Rebase changes commit identity and requires conflict resolution if edits overlap.

Later the owner explicitly requested commands to overwrite the local tracked main checkout from upstream after backing up. That is a destructive synchronization choice, not a standing workflow. The current handover operation does not reset, pull, stage or push anything.

Useful read-only checks:

```bash
git status --short --branch
git remote -v
git log --oneline --decorate -12
git diff --check
git diff --stat
git ls-remote origin refs/heads/main
git ls-remote upstream refs/heads/main
```

The cached `origin/main` can be stale. An “ahead” message compares to that local cached ref, not automatically to the teammate's live repository.

Relevant recoverable milestones:

| Commit | Meaning |
|---|---|
| `237052b` | Initial backend foundation |
| `7ce37d3` | Secure user-registration foundation |
| `4e05155` | PostgreSQL backend rebuild |
| `08a9949` | Historical backend directory deletion; reason unconfirmed |
| `14435fd` | Team integration of PostgreSQL backend/frontend |
| `406bf62` | Password validation hardening |
| `4de0501` | Main synchronized with team repository |
| `143f7a6` | Docker deployment file after synchronization/rebase |
| `060971c` | Credentialed member CORS/security changes |
| `6f8f396` | Restored onboarding migration |
| `2083dce` | Onboarding checksum content correction |
| `852fe72` | Backend/project status documentation |
| `1b89e9f`, `1cda03e`, `dc88205` | README visual/documentation revisions, not backend feature releases |
| `eb31a55` | Team frontend updates/admin security source milestone |
| `f929a27` | Team merge containing both conflicting V2 scripts |
| `60cfb30` | admin security V3 rename, duplicate-version test, integration count/docs fix; pushed to owner fork |

The user also asked to increase contribution counts through small commits. README improvements were made as real documentation edits; commit count does not measure backend functionality or test coverage.

## 28. Outstanding work

### 28.1 Immediate operations

1. Confirm latest Render rollout of the migration fix, V3 history, startup and health.
2. Verify port/address overrides and current member session-cookie settings.
3. Privately transfer Neon project/database access, Render service access, Vercel access, Git permissions and key custody. A shared password in a chat does not grant appropriate account permissions.
4. Resolve previously exposed secrets through an agreed rotation procedure; no completed rotation is recorded.
5. Obtain/recover the actual durable admin security TOTP key and version before any production enrollment. Do not blindly replace a key that may already encrypt real account data.
6. Merge/synchronize the fix into the team repository through an approved workflow; only the owner fork push is confirmed.

### 28.2 Member authentication

- Agree stable member DTO/session contract and configure the real frontend adapter.
- Map/expose id and onboarding state truthfully; persist preferences with ownership/ordering/version semantics.
- Implement verified email/OTP, phone verification/OTP if retained, email delivery, retry/expiry/abuse controls and password recovery.
- Agree and implement Google OAuth and phone-approved QR login as separate features.
- Align password policy across UI/server without discarding the UTF-8 byte limit.
- Review JSON logout/anonymous-error contract, duplicate insert races, malformed request errors, session fixation and post-suspension member-session behavior.
- Add member endpoint/integration tests; the current single member unit test is narrow coverage.

### 28.3 Administration

- Confirm enabling/profile/durable key configuration and same-origin production routing before expecting `/admin/login` to work.
- Provision/review individual team administrators; do not create hardcoded four-email overrides.
- Complete actual member moderation, content, Arena, analytics/settings and selected-permission features. Current `_BOUNDARY` labels are not finished implementations.
- Define key backups/rotation, audit retention, recovery authority, staff offboarding, source-IP/proxy policy and production timeout/performance acceptance.
- Perform real authenticator-app, browser, mobile, autofill, keyboard, cancellation and recovery acceptance. Earlier isolated tests do not replace these.
- Measure BCrypt12 load on the actual Render resources; local timing is not capacity planning.

### 28.4 Infrastructure/product proposals

OpenAPI/Swagger UI, Caffeine, pgvector, Spring AI/hosted providers, persistent jobs, object uploads, real-time chat, voice, CI automation and other product modules remain separate approved milestones. Do not install the earlier comparison table wholesale or describe proposed components as active services.

## 29. First-day takeover checklist

- Read this handover, the actual source and the current deployment log in that order.
- Confirm checkout SHA, working-tree changes and both live remote refs; preserve user work such as existing untracked Progress.md.
- Establish authorized private access to infrastructure and keys; do not request secrets in a shared channel.
- Verify Java25/Maven; install approved Bun if running frontend-adapter integration tests.
- Run unit/build checks, then full disposable integration checks with all prerequisites.
- Confirm the exact Flyway sequence and leave already-applied migrations unchanged.
- Validate the latest Render deployment, health and cookies without assuming old success remains current.
- Distinguish member curl success, member browser integration, admin isolated integration and admin production acceptance.
- Agree the first concrete next milestone with the frontend owner: member contract/adapter and/or admin security same-origin deployment, rather than redesigning UI to hide backend errors.
- Record checks with date/environment/scope, keeping unverified claims explicit.

## 30. Knowledge sources and stale documentation

Primary current code: [AuthController](backend/src/main/java/com/shiori/auth/AuthController.java), [SecurityConfig](backend/src/main/java/com/shiori/security/SecurityConfig.java), [UserService](backend/src/main/java/com/shiori/user/UserService.java), [AdminController](backend/src/main/java/com/shiori/admin/AdminController.java), [AdminService](backend/src/main/java/com/shiori/admin/AdminService.java), [migration directory](backend/src/main/resources/db/migration), [POM](backend/pom.xml) and [Dockerfile](backend/Dockerfile).

Knowledge owners: [admin security guide](docs/ADMIN-SECURITY.md), [API contracts](docs/API-CONTRACTS.md), [Acceptance](docs/ACCEPTANCE.md), [Architecture](docs/ARCHITECTURE.md), [Decisions](docs/DECISIONS.md), [Roadmap](docs/ROADMAP.md), [Repository map](docs/REPOSITORY-MAP.md), [Setup](docs/SETUP.md), [Backend guide](backend/README.md), [Changelog](CHANGELOG.md) and [AGENTS](AGENTS.md).

Several files mix historical frontend-only/backend-absent snapshots with newer integration updates. In particular, backend README still says admin security is planned while admin security source is present. Older Architecture/Setup/API paragraphs refer to absent backend snapshots, and older admin security evidence says V1+V2 because its isolated schema preceded the merged duplicate fix. Treat dates/commits as part of the claim; do not overwrite historical evidence as if it never happened.

The latest Node-invoked documentation check recorded nine existing issues:

1. AGENTS links to removed `docs/PROJECT_SCOPE.md`.
2. CONTRIBUTING links to absent `backend/README.md#validation` heading.
3. Decisions links to removed PROJECT_SCOPE.
4. Product links to removed PROJECT_SCOPE.
5. Documentation hub links to removed PROJECT_SCOPE.
6. Repository map links to the absent backend validation heading.
7. Repository map links to removed PROJECT_SCOPE.
8. InvalidPasswordException source missing from important-source inventory.
9. UserServiceTest source missing from important-source inventory.

Those were documented, not repaired as side effects of the Flyway fix. The migration rename's own links were updated. Run the official `bun run docs:check` when Bun is available; the validator itself can also be invoked via Node's TypeScript support in the environment used during the repair. Do not report the full documentation check as passing until these issues are resolved.

This handover's facts come from the inspected checkout at the stated SHA, the preceding conversation's supplied terminal/log/screenshots and repository history. Remote deployment dashboards, current shared DB records, real browser rendering and actual secret values were not inspected during preparation.

## 31. Work deliberately excluded from this handover operation

Creating this file does not change the frontend/backend source, database, env files, accounts, deployment settings, Git index, commits or remotes. The existing untracked Progress.md is user work and is preserved.

The latest runtime evidence remains the tests recorded in section 24; no fresh application build or production smoke test is claimed merely because this documentation was created. The incoming maintainer should append a new dated verification record when taking ownership rather than treating this snapshot as a permanently current production status page.
