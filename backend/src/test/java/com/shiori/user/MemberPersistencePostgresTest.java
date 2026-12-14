package com.shiori.user;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.shiori.ShioriApplication;

/** PostgreSQL mapping and transaction checks; enabled only for a named disposable loopback database. */
@EnabledIfSystemProperty(named = "member.test.jdbc", matches = ".+")
class MemberPersistencePostgresTest {

    private static ConfigurableApplicationContext context;
    private static UserService userService;
    private static UserRepository users;
    private static JdbcTemplate jdbc;
    private static PasswordEncoder passwordEncoder;
    private static URI baseUri;

    @BeforeAll
    static void startIsolatedApplication() {
        String url = System.getProperty("member.test.jdbc");
        assertTrue(Boolean.getBoolean("member.test.disposable"),
                "Explicit disposable-database acknowledgement required");
        assertTrue(url.matches("jdbc:postgresql://127\\.0\\.0\\.1:[0-9]+/member_test"),
                "Only the named loopback member_test database is allowed");

        context = new SpringApplicationBuilder(ShioriApplication.class)
                .web(WebApplicationType.SERVLET)
                .run(
                        "--server.address=127.0.0.1",
                        "--server.port=0",
                        "--spring.datasource.url=" + url,
                        "--spring.datasource.username=postgres",
                        "--spring.datasource.password=",
                        "--spring.flyway.enabled=true",
                        "--spring.flyway.url=" + url,
                        "--spring.flyway.user=postgres",
                        "--spring.flyway.password=",
                        "--spring.jpa.hibernate.ddl-auto=none",
                        "--spring.jpa.show-sql=false",
                        "--spring.jpa.open-in-view=false",
                        "--server.servlet.session.cookie.secure=false",
                        "--server.servlet.session.cookie.same-site=lax",
                        "--shiori.security.cookies.secure=false",
                        "--shiori.security.cors.allowed-origins=http://127.0.0.1:5173",
                        "--shiori.member.terms.enabled=true",
                        "--shiori.member.terms.version=member-test-terms-v1",
                        "--shiori.member.terms.development-fixture=true",
                        "--shiori.sentinel.enabled=true",
                        "--shiori.sentinel.totp-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");

        userService = context.getBean(UserService.class);
        users = context.getBean(UserRepository.class);
        jdbc = context.getBean(JdbcTemplate.class);
        passwordEncoder = context.getBean(PasswordEncoder.class);
        int port = Integer.parseInt(context.getEnvironment().getRequiredProperty("local.server.port"));
        baseUri = URI.create("http://127.0.0.1:" + port);
        assertEquals("member_test",
                jdbc.queryForObject("SELECT current_database()", String.class));
        assertEquals(List.of(1, 2, 3, 4, 5), jdbc.queryForList(
                "SELECT version::integer FROM flyway_schema_history WHERE success ORDER BY installed_rank",
                Integer.class));
    }

    @BeforeEach
    void clearOnlyTheNamedDisposableDatabase() {
        assertEquals("member_test",
                jdbc.queryForObject("SELECT current_database()", String.class));
        jdbc.execute("TRUNCATE member_terms_acceptance, users RESTART IDENTITY CASCADE");
    }

    @AfterAll
    static void closeApplication() {
        if (context != null) {
            context.close();
        }
    }

    @Test
    void persistsGeneratedIdentityNormalizedEmailNameHashTermsAndDefaultOnboarding() {
        String plainPassword = "member-local-test-passphrase";
        User created = userService.registerMember(new MemberRegistrationRequest(
                "  Example Member  ", "  Member@Example.Test  ", plainPassword, true,
                "member-test-terms-v1"));

        assertNotNull(created.getId());
        assertTrue(created.getId() > 0);
        assertNull(created.getUsername());

        User persisted = users.findById(created.getId()).orElseThrow();
        assertEquals("Example Member", persisted.getFullName());
        assertEquals("member@example.test", persisted.getEmail());
        assertTrue(persisted.getPasswordHash().startsWith("$2"));
        assertTrue(passwordEncoder.matches(plainPassword, persisted.getPasswordHash()));
        assertFalse(persisted.isEmailVerified());
        assertFalse(persisted.isOnboardingComplete());

        assertEquals("member-test-terms-v1", jdbc.queryForObject(
                "SELECT terms_version FROM member_terms_acceptance WHERE user_id = ?",
                String.class, persisted.getId()));
        assertNotNull(jdbc.queryForObject(
                "SELECT accepted_at FROM member_terms_acceptance WHERE user_id = ?",
                java.time.OffsetDateTime.class, persisted.getId()));
    }

    @Test
    void preservesLegacyUsernamePasswordHashAndOnboardingState() {
        String hash = passwordEncoder.encode("existing-account-hash-fixture");
        jdbc.update("""
                INSERT INTO users (username, full_name, email, password_hash, role,
                                   status, onboarding_complete)
                VALUES (?, ?, ?, ?, 'USER', 'ACTIVE', TRUE)
                """, "legacy-member", "Legacy Member", "legacy@example.test", hash);
        Long id = jdbc.queryForObject(
                "SELECT id FROM users WHERE username = ?", Long.class, "legacy-member");

        User loaded = users.findById(id).orElseThrow();
        assertEquals("legacy-member", loaded.getUsername());
        assertEquals(hash, loaded.getPasswordHash());
        assertTrue(passwordEncoder.matches("existing-account-hash-fixture", loaded.getPasswordHash()));
        assertTrue(loaded.isOnboardingComplete());
        assertEquals("Legacy Member", loaded.getFullName());
    }

    @Test
    void normalizedEmailIndexRejectsCaseAndWhitespaceVariants() {
        jdbc.update("""
                INSERT INTO users (username, email, password_hash, role, status)
                VALUES (?, ?, ?, 'USER', 'ACTIVE')
                """, "legacy-email", "Existing@Example.Test", "preserved-hash");

        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update("""
                INSERT INTO users (username, email, password_hash, role, status)
                VALUES (?, ?, ?, 'USER', 'ACTIVE')
                """, "another-user", " existing@example.test ", "another-hash"));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
    }

    @Test
    void termsInsertFailureRollsBackAccountCreation() {
        jdbc.execute("""
                CREATE FUNCTION fail_member_terms_acceptance_test() RETURNS trigger AS $$
                BEGIN RAISE EXCEPTION 'isolated terms rollback probe'; END;
                $$ LANGUAGE plpgsql
                """);
        jdbc.execute("""
                CREATE TRIGGER fail_member_terms_acceptance_test
                BEFORE INSERT ON member_terms_acceptance
                FOR EACH ROW EXECUTE FUNCTION fail_member_terms_acceptance_test()
                """);

        try {
            assertThrows(RuntimeException.class, () -> userService.registerMember(
                    new MemberRegistrationRequest(
                            "Rollback Member", "rollback@example.test",
                            "member-local-test-passphrase", true,
                            "member-test-terms-v1")));
            assertFalse(users.existsByEmail("rollback@example.test"));
            assertEquals(0, jdbc.queryForObject(
                    "SELECT count(*) FROM member_terms_acceptance", Integer.class));
        } finally {
            jdbc.execute("DROP TRIGGER IF EXISTS fail_member_terms_acceptance_test ON member_terms_acceptance");
            jdbc.execute("DROP FUNCTION IF EXISTS fail_member_terms_acceptance_test()");
        }
    }

    @Test
    void concurrentNormalizedDuplicateRegistrationsCreateOnlyOneAccount() throws Exception {
        var request = new MemberRegistrationRequest(
                "Concurrent Member", "race@example.test",
                "member-local-test-passphrase", true, "member-test-terms-v1");
        var ready = new java.util.concurrent.CountDownLatch(2);
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Callable<Boolean> registration = () -> {
                ready.countDown();
                start.await();
                try {
                    userService.registerMember(request);
                    return true;
                } catch (UserAlreadyExistsException expected) {
                    return false;
                }
            };
            var first = executor.submit(registration);
            var second = executor.submit(registration);
            ready.await();
            start.countDown();
            int created = 0;
            if (first.get()) created++;
            if (second.get()) created++;
            assertEquals(1, created);
        }
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM users WHERE lower(btrim(email))='race@example.test'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM member_terms_acceptance", Integer.class));
    }

    @Test
    void registrationLoginSessionAndLogoutWorkOverIndependentHttpRequests() throws Exception {
        Browser browser = browser();
        HttpResponse<String> terms = browser.get("/api/auth/terms");
        assertEquals(200, terms.statusCode());
        assertTrue(terms.body().contains("\"version\":\"member-test-terms-v1\""));
        assertTrue(terms.body().contains("\"developmentOnly\":true"));
        String termsVersion = "member-test-terms-v1";
        String csrf = browser.csrf();
        HttpResponse<String> registration = browser.post("/api/auth/register", csrf,
                Map.of("fullName", "HTTP Member", "email", " HTTP@Example.Test ",
                        "password", "member-local-test-passphrase", "acceptedTerms", true,
                        "termsVersion", termsVersion));
        assertEquals(201, registration.statusCode());
        assertEquals("", registration.body());
        assertTrue(browser.cookies().getCookieStore().get(baseUri).stream()
                .noneMatch(cookie -> cookie.getName().equals("JSESSIONID")),
                "Registration must not establish a session");
        assertEquals(401, browser.get("/api/auth/me").statusCode());

        assertEquals(409, browser.post("/api/auth/register", browser.csrf(),
                Map.of("fullName", "Duplicate Member", "email", "http@example.test",
                        "password", "member-local-test-passphrase", "acceptedTerms", true,
                        "termsVersion", termsVersion)).statusCode());

        assertEquals(200, browser.get("/api/admin/auth/csrf").statusCode());
        String anonymousSessionId = browser.cookies().getCookieStore().get(baseUri).stream()
                .filter(cookie -> cookie.getName().equals("JSESSIONID"))
                .map(java.net.HttpCookie::getValue).findFirst().orElseThrow();
        HttpResponse<String> login = browser.post("/api/auth/login", browser.csrf(),
                Map.of("email", "http@example.test", "password", "member-local-test-passphrase"));
        assertEquals(204, login.statusCode());
        String authenticatedSessionId = browser.cookies().getCookieStore().get(baseUri).stream()
                .filter(cookie -> cookie.getName().equals("JSESSIONID"))
                .map(java.net.HttpCookie::getValue).findFirst().orElseThrow();
        assertNotEquals(anonymousSessionId, authenticatedSessionId,
                "Login rotates the anonymous session identifier");
        String sessionCookieHeader = login.headers().allValues("set-cookie").stream()
                .filter(value -> value.startsWith("JSESSIONID="))
                .findFirst().orElseThrow();
        assertTrue(sessionCookieHeader.contains("HttpOnly"));
        assertTrue(sessionCookieHeader.contains("SameSite=Lax"));
        assertFalse(sessionCookieHeader.contains("Secure"), "Disposable loopback test uses HTTP cookies");

        for (int i = 0; i < 2; i++) {
            HttpResponse<String> session = browser.get("/api/auth/me");
            assertEquals(200, session.statusCode());
            assertTrue(session.body().contains("\"kind\":\"member\""));
            assertTrue(session.body().contains("\"userId\":\"1\""));
            assertTrue(session.body().contains("\"role\":\"USER\""));
            assertTrue(session.body().contains("\"onboardingComplete\":false"));
        }

        String oldSessionId = browser.cookies().getCookieStore().get(baseUri).stream()
                .filter(cookie -> cookie.getName().equals("JSESSIONID"))
                .map(java.net.HttpCookie::getValue).findFirst().orElseThrow();
        assertEquals(204, browser.post("/api/auth/logout", browser.csrf(), Map.of()).statusCode());
        assertEquals(401, browser.get("/api/auth/me").statusCode());
        HttpResponse<String> replay = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(baseUri.resolve("/api/auth/me"))
                        .header("Cookie", "JSESSIONID=" + oldSessionId).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(401, replay.statusCode());
    }

    @Test
    void invalidTermsAndInvalidRegistrationAreRejectedOverHttp() throws Exception {
        Browser browser = browser();
        String csrf = browser.csrf();
        assertEquals(400, browser.post("/api/auth/register", csrf,
                Map.of("fullName", "Invalid Terms", "email", "invalid-terms@example.test",
                        "password", "member-local-test-passphrase", "acceptedTerms", false,
                        "termsVersion", "member-test-terms-v1")).statusCode());
        assertEquals(400, browser.post("/api/auth/register", browser.csrf(),
                Map.of("fullName", "Stale Terms", "email", "stale-terms@example.test",
                        "password", "member-local-test-passphrase", "acceptedTerms", true,
                        "termsVersion", "stale-v0")).statusCode());
        assertEquals(400, browser.post("/api/auth/register", browser.csrf(),
                Map.of("fullName", " ", "email", "bad-email",
                        "password", "short", "acceptedTerms", true,
                        "termsVersion", "member-test-terms-v1")).statusCode());
        assertEquals(400, browser.post("/api/auth/register", browser.csrf(),
                Map.of("fullName", "Missing Acceptance", "email", "missing-terms@example.test",
                        "password", "member-local-test-passphrase",
                        "termsVersion", "member-test-terms-v1")).statusCode());
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
    }

    @Test
    void invalidCsrfIsRejectedWithSpecificSafeError() throws Exception {
        Browser browser = browser();
        browser.csrf();
        HttpResponse<String> response = browser.post("/api/auth/register", "not-the-cookie-token",
                Map.of("fullName", "CSRF Member", "email", "csrf@example.test",
                        "password", "member-local-test-passphrase", "acceptedTerms", true,
                        "termsVersion", "member-test-terms-v1"));
        assertEquals(403, response.statusCode());
        assertTrue(response.body().contains("CSRF_REJECTED"));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM users", Integer.class));
    }

    @Test
    void loginUsesEmailAndReturnsGenericFailuresForUnknownSuspendedAndAdminAccounts() throws Exception {
        String hash = passwordEncoder.encode("member-local-test-passphrase");
        jdbc.update("INSERT INTO users (full_name,email,password_hash,role,status) VALUES (?,?,?,'USER','ACTIVE')",
                "Suspended Member", "suspended@example.test", hash);
        jdbc.update("INSERT INTO users (username,email,password_hash,role,status) VALUES ('legacy-admin',?,?,'ADMIN','ACTIVE')",
                "admin@example.test", hash);
        jdbc.update("INSERT INTO users (full_name,email,password_hash,role,status) VALUES ('Active Member','active@example.test',?,'USER','ACTIVE')", hash);
        Long suspendedId = jdbc.queryForObject("SELECT id FROM users WHERE email='suspended@example.test'", Long.class);
        jdbc.update("UPDATE users SET status='SUSPENDED' WHERE id=?", suspendedId);

        for (String email : List.of("unknown@example.test", "suspended@example.test", "admin@example.test")) {
            Browser browser = browser();
            HttpResponse<String> failure = browser.post("/api/auth/login", browser.csrf(),
                    Map.of("email", email, "password", "member-local-test-passphrase"));
            assertEquals(401, failure.statusCode());
            assertTrue(failure.body().contains("Email or password was not accepted."));
            assertTrue(browser.cookies().getCookieStore().get(baseUri).stream()
                    .noneMatch(cookie -> cookie.getName().equals("JSESSIONID")));
        }
        Browser wrongPassword = browser();
        HttpResponse<String> rejected = wrongPassword.post("/api/auth/login", wrongPassword.csrf(),
                Map.of("email", "active@example.test", "password", "not-the-password"));
        assertEquals(401, rejected.statusCode());
        assertTrue(rejected.body().contains("Email or password was not accepted."));
    }

    @Test
    void currentAccountStatusInvalidatesAnExistingMemberSession() throws Exception {
        userService.registerMember(new MemberRegistrationRequest("Status Member", "status@example.test",
                "member-local-test-passphrase", true, "member-test-terms-v1"));
        Browser browser = browser();
        assertEquals(204, browser.post("/api/auth/login", browser.csrf(),
                Map.of("email", "status@example.test", "password", "member-local-test-passphrase")).statusCode());
        String sessionId = browser.cookies().getCookieStore().get(baseUri).stream()
                .filter(cookie -> cookie.getName().equals("JSESSIONID"))
                .map(java.net.HttpCookie::getValue).findFirst().orElseThrow();
        jdbc.update("UPDATE users SET status='SUSPENDED' WHERE email='status@example.test'");
        assertEquals(401, browser.get("/api/auth/me").statusCode());
        HttpResponse<String> replay = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(baseUri.resolve("/api/auth/me"))
                        .header("Cookie", "JSESSIONID=" + sessionId).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(401, replay.statusCode());
    }

    private static Browser browser() {
        var cookies = new java.net.CookieManager(null, java.net.CookiePolicy.ACCEPT_ALL);
        return new Browser(HttpClient.newBuilder().cookieHandler(cookies).build(), cookies);
    }

    private record Browser(HttpClient client, java.net.CookieManager cookies) {
        HttpResponse<String> get(String path) throws Exception {
            return client.send(HttpRequest.newBuilder(baseUri.resolve(path))
                    .header("Accept", "application/json")
                    .header("Origin", "http://127.0.0.1:5173").GET().build(),
                    HttpResponse.BodyHandlers.ofString());
        }

        String csrf() throws Exception {
            HttpResponse<String> response = get("/api/auth/csrf");
            assertEquals(200, response.statusCode());
            var cookie = cookies.getCookieStore().get(baseUri).stream()
                    .filter(value -> value.getName().equals("XSRF-TOKEN"))
                    .findFirst().orElse(null);
            if (cookie == null) {
                var names = response.headers().allValues("set-cookie").stream()
                        .map(value -> value.substring(0, value.indexOf('=')))
                        .toList();
                throw new AssertionError("CSRF response cookie names: " + names);
            }
            assertTrue(response.body().contains("\"headerName\":\"X-XSRF-TOKEN\""));
            return cookie.getValue();
        }

        HttpResponse<String> post(String path, String csrf, Map<String, ?> body) throws Exception {
            return client.send(HttpRequest.newBuilder(baseUri.resolve(path))
                    .header("Accept", "application/json")
                    .header("Origin", "http://127.0.0.1:5173")
                    .header("Content-Type", "application/json")
                    .header("X-XSRF-TOKEN", csrf)
                    .POST(HttpRequest.BodyPublishers.ofString(json(body), StandardCharsets.UTF_8))
                    .build(), HttpResponse.BodyHandlers.ofString());
        }
    }

    private static String json(Map<String, ?> values) {
        StringBuilder result = new StringBuilder("{");
        boolean first = true;
        for (var entry : values.entrySet()) {
            if (!first) result.append(',');
            first = false;
            result.append('"').append(escape(entry.getKey())).append("\":");
            Object value = entry.getValue();
            if (value instanceof Boolean || value instanceof Number) result.append(value);
            else result.append('"').append(escape(String.valueOf(value))).append('"');
        }
        return result.append('}').toString();
    }

    private static String escape(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
