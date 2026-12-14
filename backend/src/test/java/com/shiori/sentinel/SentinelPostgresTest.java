package com.shiori.sentinel;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import com.shiori.ShioriApplication;
import com.shiori.sentinel.SentinelIdentity.Category;
import com.shiori.sentinel.SentinelIdentity.Status;
import jakarta.servlet.http.Cookie;

/** No environment fallback. Only explicitly acknowledged, loopback disposable PostgreSQL is allowed. */
@EnabledIfSystemProperty(named="sentinel.test.jdbc",matches=".+")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SentinelPostgresTest {
    static final String PASSWORD="A strong individual passphrase";
    static final class TestClock extends Clock {
        Instant time=Instant.parse("2026-12-11T04:00:00Z");
        public ZoneId getZone(){return ZoneOffset.UTC;}
        public Clock withZone(ZoneId zone){return this;}
        public Instant instant(){return time;}
        void advance(long seconds){time=time.plusSeconds(seconds);}
    }
    ConfigurableApplicationContext context;
    TestClock clock=new TestClock(); SentinelService service; SentinelStore store; SentinelCrypto crypto; JdbcTemplate jdbc; MockMvc mvc;
    @BeforeAll void startIsolatedApplication() {
        String url=System.getProperty("sentinel.test.jdbc");
        assertTrue(Boolean.getBoolean("sentinel.test.disposable"),"Explicit disposable-database acknowledgement required");
        assertTrue(url.matches("jdbc:postgresql://127\\.0\\.0\\.1:[0-9]+/sentinel_test"),"Only the named loopback disposable database is allowed");
        byte[] key=new byte[32];new java.security.SecureRandom().nextBytes(key);
        context=new SpringApplicationBuilder(ShioriApplication.class).web(WebApplicationType.SERVLET)
            .initializers(c -> c.getBeanFactory().registerSingleton("sentinelTestClock",clock))
            .run("--server.port=0","--server.address=127.0.0.1","--spring.profiles.active=sentinel",
                "--spring.datasource.url="+url,"--spring.datasource.username=postgres","--spring.datasource.password=",
                "--spring.flyway.url="+url,"--spring.flyway.user=postgres","--spring.flyway.password=",
                "--spring.jpa.show-sql=false","--shiori.member.terms.enabled=true",
                "--shiori.member.terms.version=sentinel-test-terms-v1",
                "--shiori.member.terms.development-fixture=true",
                "--shiori.sentinel.enabled=true","--shiori.sentinel.secure-cookie=false",
                "--shiori.sentinel.totp-key="+Base64.getEncoder().encodeToString(key),"--logging.level.root=WARN");
        service=context.getBean(SentinelService.class); store=context.getBean(SentinelStore.class);crypto=context.getBean(SentinelCrypto.class);jdbc=context.getBean(JdbcTemplate.class);
        assertEquals("sentinel_test",jdbc.queryForObject("select current_database()",String.class));
        mvc=MockMvcBuilders.webAppContextSetup((WebApplicationContext)context).apply(springSecurity()).build();
    }
    @BeforeEach void resetOnlyDisposableTables() {
        assertEquals("sentinel_test",jdbc.queryForObject("select current_database()",String.class));
        jdbc.execute("TRUNCATE sentinel_accounts,sentinel_guard,sentinel_invitations,sentinel_challenges,sentinel_sessions,sentinel_recovery_codes,sentinel_rate_limits,sentinel_audit,users CASCADE");
        jdbc.update("INSERT INTO sentinel_guard(id) VALUES(1)"); clock.time=Instant.parse("2026-12-11T04:00:00Z");
    }
    @AfterAll void close(){if(context!=null)context.close();}
    record Actor(SentinelService.Invitation invitation,SentinelSession session,List<String> codes,String token) {}
    byte[] seed(UUID id) {var a=store.byId(id);return crypto.decrypt(a.cipher(),a.keyVersion(),id.toString());}
    String code(UUID id){return SentinelCrypto.otp(seed(id),clock.instant().getEpochSecond()/30,6,"HmacSHA1");}
    Actor enroll(SentinelService.Invitation invitation,String browser) {
        var start=service.startEnrollment(invitation.invitationToken(),PASSWORD,browser,"local");
        assertTrue(start.modules().length>=21);assertTrue(start.manualSecret().matches("[A-Z2-7]{32}"));
        var enrolled=service.finishEnrollment(start.challengeId(),browser,code(invitation.accountId()),"local");
        clock.advance(30);
        var challenge=service.login(invitation.administratorId(),PASSWORD,store.byId(invitation.accountId()).category(),browser,"local");
        var established=service.verify(challenge.challengeId(),browser,code(invitation.accountId()),"local");
        return new Actor(invitation,established.session(),enrolled.recoveryCodes(),established.token());
    }
    Actor initial(){return enroll(service.bootstrap("Initial Super Admin"),"browser-super");}
    SentinelProblem problem(org.junit.jupiter.api.function.Executable action,String code){var p=assertThrows(SentinelProblem.class,action);assertEquals(code,p.code);return p;}
    @Test void migrationIsPostgresAdditiveCaseSensitiveAndLegacyAdminStaysSeparate() {
        assertEquals(5,jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE success AND type='SQL'",Integer.class));
        jdbc.update("INSERT INTO users(username,email,password_hash,role) VALUES('legacy','legacy@example.invalid','hash','ADMIN')");
        var invitation=service.bootstrap("Initial");
        assertNotNull(store.byLogin(invitation.administratorId()));
        assertNull(store.byLogin(invitation.administratorId().toLowerCase(Locale.ROOT)));
        assertEquals("ADMIN",jdbc.queryForObject("SELECT role FROM users WHERE username='legacy'",String.class));
        assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts",Integer.class));
    }
    @Test void bootstrapIsTransactionalSingletonEvenDuringConcurrency() throws Exception {
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()) {
            var results=executor.invokeAll(List.of(()->{try{return service.bootstrap("One");}catch(SentinelProblem e){return null;}},()->{try{return service.bootstrap("Two");}catch(SentinelProblem e){return null;}}));
            int successes=0;for(var r:results)if(r.get()!=null)successes++;
            assertEquals(1,successes);
        }
        assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts",Integer.class));
    }
    @Test void credentialsCategoryAndMfaAreAuthoritativeWithGenericFailures() {
        Actor a=initial();
        problem(()->service.login(a.invitation.administratorId(),"wrong",Category.SUPER_ADMIN,"b","src"),"INVALID_CREDENTIALS");
        problem(()->service.login("SA@Unknown123!abc",PASSWORD,Category.SUPER_ADMIN,"b","src"),"INVALID_CREDENTIALS");
        problem(()->service.login(a.invitation.administratorId(),PASSWORD,Category.MODERATOR,"b","src"),"INVALID_CREDENTIALS");
        var challenge=service.login(a.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src");
        assertEquals("MFA_REQUIRED",challenge.status());
        problem(()->service.verify(challenge.challengeId(),"different-browser","123456","src"),"INVALID_CHALLENGE");
        problem(()->service.verify(challenge.challengeId(),"b","not-code","src"),"INVALID_CODE");
        assertEquals(1,jdbc.queryForObject("SELECT attempts FROM sentinel_challenges WHERE token_hash=?",Integer.class,SentinelCrypto.digest(challenge.challengeId())));
    }
    @Test void totpReplayChallengeExpiryAttemptsAndCancelAreEnforced() {
        Actor a=initial();
        var challenge=service.login(a.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src");
        problem(()->service.verify(challenge.challengeId(),"b",code(a.invitation.accountId()),"src"),"INVALID_CODE");
        clock.advance(30);
        var authenticated=service.verify(challenge.challengeId(),"b",code(a.invitation.accountId()),"src");
        problem(()->service.verify(challenge.challengeId(),"b",code(a.invitation.accountId()),"src"),"INVALID_CHALLENGE");
        service.cancel(challenge.challengeId(),"different-browser"); assertNotNull(service.session(authenticated.token()));
        service.cancel(challenge.challengeId(),"b"); assertNull(service.session(authenticated.token()));
        var expired=service.login(a.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src");
        clock.advance(301); problem(()->service.verify(expired.challengeId(),"b",code(a.invitation.accountId()),"src"),"INVALID_CHALLENGE");
        var attempts=service.login(a.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src");
        for(int i=0;i<5;i++) problem(()->service.verify(attempts.challengeId(),"b","bad","src"),"INVALID_CODE");
        problem(()->service.verify(attempts.challengeId(),"b",code(a.invitation.accountId()),"src"),"INVALID_CHALLENGE");
    }
    @Test void parallelMfaConsumptionHasExactlyOneWinner() throws Exception {
        Actor a=initial(); clock.advance(30);
        var challenge=service.login(a.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src"); String otp=code(a.invitation.accountId());
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()) {
            var work=(Callable<Boolean>)()->{try{service.verify(challenge.challengeId(),"b",otp,"src");return true;}catch(SentinelProblem p){return false;}};
            var results=executor.invokeAll(List.of(work,work)); assertNotEquals(results.get(0).get(),results.get(1).get());
        }
    }
    @Test void invitationRedemptionExpiryAndSingleUseAreEnforced() throws Exception {
        Actor a=initial(); var invitation=service.provision(a.session,Category.MODERATOR,"Moderator");
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()) {
            var work=(Callable<Boolean>)()->{try{service.startEnrollment(invitation.invitationToken(),PASSWORD,"b","src");return true;}catch(SentinelProblem p){return false;}};
            var results=executor.invokeAll(List.of(work,work));assertNotEquals(results.get(0).get(),results.get(1).get());
        }
        var another=service.provision(a.session,Category.MODERATOR,"Another"); clock.advance(86401);
        problem(()->service.startEnrollment(another.invitationToken(),PASSWORD,"b","src"),"INVALID_CHALLENGE");
    }
    @Test void recoveryForcesReenrollmentConsumesCodesAndRevokesSessions() {
        Actor a=initial();
        var recovered=service.recover(a.invitation.administratorId(),PASSWORD,a.codes.getFirst(),"b","src");
        assertEquals(Status.PENDING_ENROLLMENT,store.byId(a.invitation.accountId()).status());
        assertNull(service.session(a.token));
        problem(()->service.recover(a.invitation.administratorId(),PASSWORD,a.codes.getFirst(),"b","src"),"INVALID_CREDENTIALS");
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM sentinel_recovery_codes",Integer.class));
        assertNotNull(recovered.invitationToken());
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM sentinel_audit WHERE event LIKE '%"+a.codes.getFirst()+"%'",Integer.class));
    }
    @Test void rolesFinalSuperAdminRevocationAndCredentialVersionRemainEnforced() {
        Actor a=initial(); Actor moderator=enroll(service.provision(a.session,Category.MODERATOR,"Moderator"),"browser-mod");
        problem(()->service.provision(moderator.session,Category.SUPER_ADMIN,"Escalation"),"ACCESS_DENIED");
        problem(()->service.status(a.session,a.invitation.accountId(),Status.REVOKED),"FINAL_SUPER_ADMIN");
        service.status(a.session,moderator.invitation.accountId(),Status.SUSPENDED);
        assertNull(service.session(moderator.token));
        problem(()->service.login(moderator.invitation.administratorId(),PASSWORD,Category.MODERATOR,"b","src"),"INVALID_CREDENTIALS");
        service.changePassword(a.session,"A newly chosen safe passphrase"); assertNull(service.session(a.token));
    }
    @Test void idleAbsoluteExpiryAndRecentMfaLimitsApply() {
        Actor a=initial(); clock.advance(301);
        problem(()->service.provision(a.session,Category.MODERATOR,"Too late"),"REAUTH_REQUIRED");
        service.reauthenticate(a.session,PASSWORD,code(a.invitation.accountId()));
        assertNotNull(service.provision(a.session,Category.MODERATOR,"Fresh"));
        clock.advance(901); assertNull(service.session(a.token));
        clock.advance(28800); assertNull(service.session(a.token));
    }
    @Test void passivePollingCannotExtendAnUnattendedSession() {
        Actor a=initial();
        for(int i=0;i<3;i++){clock.advance(240);assertNotNull(service.session(a.token));}
        clock.advance(240);assertNull(service.session(a.token));
    }
    @Test void recentSensitiveOperationsRequireBothPasswordAndMfaToBeRecent() {
        Actor actor=initial();
        var challenge=service.login(actor.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"delayed-mfa","local");
        clock.advance(290);
        var verified=service.verify(challenge.challengeId(),"delayed-mfa",code(actor.invitation.accountId()),"local");
        clock.advance(11);
        problem(()->service.provision(verified.session(),Category.MODERATOR,"Must reauthenticate"),"REAUTH_REQUIRED");
    }
    @Test void failedReauthenticationCannotExtendIdleTime() {
        Actor a=initial();
        for(int i=0;i<3;i++){clock.advance(240);problem(()->service.reauthenticate(a.session,"wrong","bad"),"INVALID_CREDENTIALS");}
        clock.advance(240);assertNull(service.session(a.token));
    }
    @Test void identifierCollisionsHaveBoundedRetriesAndDoNotLeaveOrphanAccounts() {
        Actor a=initial();
        String alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%&*!_-",suffix="Abcdef012!xyzQ";
        var random=new java.security.SecureRandom(){int index;@Override public int nextInt(int bound){return alphabet.indexOf(suffix.charAt(index++%13));}};
        var fixed=new SentinelIdentity(random);String existing=fixed.generate(Category.MODERATOR);
        jdbc.update("INSERT INTO sentinel_accounts(id,administrator_id,display_name,category) VALUES(?,?,?,?)",UUID.randomUUID(),existing,"Collision fixture","MODERATOR");
        var collisionService=new SentinelService(store,crypto,fixed,new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(12),clock,true,900,28800);
        problem(()->collisionService.provision(a.session,Category.MODERATOR,"No available id"),"UNAVAILABLE");
        assertEquals(2,jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts",Integer.class));
    }
    @Test void recoveryCodeConcurrencyHasOneWinnerAndRevokedAccountsStayDenied() throws Exception {
        Actor a=initial();
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()) {
            var work=(Callable<Boolean>)()->{try{service.recover(a.invitation.administratorId(),PASSWORD,a.codes.getFirst(),"b","src");return true;}catch(SentinelProblem p){return false;}};
            var results=executor.invokeAll(List.of(work,work));assertNotEquals(results.get(0).get(),results.get(1).get());
        }
        assertEquals(Status.PENDING_ENROLLMENT,store.byId(a.invitation.accountId()).status());
        assertNull(service.session(a.token));
    }
    @Test void concurrentRevocationCannotRemoveBothFinalSuperAdmins() throws Exception {
        Actor a=initial(),b=enroll(service.provision(a.session,Category.SUPER_ADMIN,"Second Super Admin"),"second-super");
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()) {
            Callable<Boolean> one=()->{try{service.status(a.session,b.invitation.accountId(),Status.REVOKED);return true;}catch(SentinelProblem p){return false;}};
            Callable<Boolean> two=()->{try{service.status(b.session,a.invitation.accountId(),Status.REVOKED);return true;}catch(SentinelProblem p){return false;}};
            var result=executor.invokeAll(List.of(one,two));assertNotEquals(result.get(0).get(),result.get(1).get());
        }
        assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts WHERE category='SUPER_ADMIN' AND status='ACTIVE'",Integer.class));
    }
    @Test void secureCookieDefaultsAndNonLoopbackInsecureConfigurationAreEnforced() throws Exception {
        Actor a=initial();clock.advance(30);String binding="secure-cookie-context";
        var challenge=service.login(a.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,binding,"source");
        var controller=new SentinelController(service,true,new org.springframework.mock.env.MockEnvironment());
        var request=new org.springframework.mock.web.MockHttpServletRequest();request.getSession().setAttribute("SENTINEL_BROWSER_BINDING",binding);
        var response=new org.springframework.mock.web.MockHttpServletResponse();
        controller.verify(new SentinelController.Verification(challenge.challengeId(),code(a.invitation.accountId())),request,response);
        assertTrue(response.getHeader("Set-Cookie").contains("Secure"));
        assertThrows(IllegalStateException.class,()->new SentinelController(service,false,new org.springframework.mock.env.MockEnvironment().withProperty("server.address","0.0.0.0")));
    }
    @Test void bootstrapExistingPendingAndOfflineRecoveryRemainNonPrivileged() {
        var first=service.bootstrap("First");problem(()->service.bootstrap("Duplicate"),"ACCESS_DENIED");
        problem(()->service.login(first.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src"),"INVALID_CREDENTIALS");
        var replacement=service.offlineRecover(first.administratorId());
        problem(()->service.startEnrollment(first.invitationToken(),PASSWORD,"b","src"),"INVALID_CHALLENGE");
        assertNotNull(replacement.invitationToken());assertEquals(Status.PENDING_ENROLLMENT,store.byId(first.accountId()).status());
        var disabled=new SentinelService(store,new SentinelCrypto(Map.of(),"v1"),new SentinelIdentity(),new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(12),clock,true,900,28800);
        problem(()->disabled.login(first.administratorId(),PASSWORD,Category.SUPER_ADMIN,"b","src"),"UNAVAILABLE");
    }
    String field(String json,String key) {
        var matcher=java.util.regex.Pattern.compile("\""+key+"\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        assertTrue(matcher.find(),"Expected response field "+key);return matcher.group(1);
    }
    @Test void positiveHttpCsrfEnrollmentPasswordMfaCookieRotationAndLogoutFlow() throws Exception {
        var invitation=service.bootstrap("HTTP Super Admin");
        var csrf=mvc.perform(get("/api/admin/auth/csrf")).andExpect(status().isOk()).andReturn();
        var session=(MockHttpSession)csrf.getRequest().getSession(false);
        String token=field(csrf.getResponse().getContentAsString(),"token");assertNotNull(session);
        String enrollBody="{\"invitationToken\":\""+invitation.invitationToken()+"\",\"password\":\""+PASSWORD+"\"}";
        var enrollment=mvc.perform(post("/api/admin/auth/enrollment/start").session(session).header("X-SENTINEL-CSRF",token).contentType("application/json").content(enrollBody)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ENROLLMENT_REQUIRED")).andReturn();
        String enrollmentId=field(enrollment.getResponse().getContentAsString(),"challengeId");
        mvc.perform(post("/api/admin/auth/enrollment/verify").session(session).header("X-SENTINEL-CSRF",token).contentType("application/json").content("{\"challengeId\":\""+enrollmentId+"\",\"code\":\""+code(invitation.accountId())+"\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.recoveryCodes.length()").value(10));
        clock.advance(30);
        String credentials="{\"administratorId\":\""+invitation.administratorId()+"\",\"password\":\""+PASSWORD+"\",\"category\":\"SUPER_ADMIN\"}";
        var login=mvc.perform(post("/api/admin/auth/login").session(session).header("X-SENTINEL-CSRF",token).contentType("application/json").content(credentials)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("MFA_REQUIRED")).andReturn();
        assertNull(login.getResponse().getHeader("Set-Cookie"));
        mvc.perform(get("/api/admin/control-room").session(session)).andExpect(status().isUnauthorized());
        String before=session.getId(),challengeId=field(login.getResponse().getContentAsString(),"challengeId");
        var verified=mvc.perform(post("/api/admin/auth/mfa/verify").session(session).header("X-SENTINEL-CSRF",token).contentType("application/json").content("{\"challengeId\":\""+challengeId+"\",\"code\":\""+code(invitation.accountId())+"\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("AUTHENTICATED")).andReturn();
        assertNotEquals(before,session.getId());
        String cookie=verified.getResponse().getHeader("Set-Cookie");assertNotNull(cookie);assertTrue(cookie.contains("HttpOnly"));assertTrue(cookie.contains("SameSite=Strict"));assertTrue(cookie.contains("Path=/api/admin"));
        Cookie adminCookie=new Cookie(SentinelSessionFilter.COOKIE,cookie.substring(cookie.indexOf('=')+1,cookie.indexOf(';')));
        mvc.perform(get("/api/admin/auth/session").cookie(adminCookie)).andExpect(status().isOk()).andExpect(jsonPath("$.category").value("SUPER_ADMIN"));
        String rotated=field(mvc.perform(get("/api/admin/auth/csrf").session(session).cookie(adminCookie)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(),"token");
        mvc.perform(post("/api/admin/auth/logout").session(session).cookie(adminCookie).header("X-SENTINEL-CSRF",rotated).contentType("application/json").content("{}")).andExpect(status().isNoContent());
        mvc.perform(get("/api/admin/auth/session").cookie(adminCookie)).andExpect(status().isUnauthorized());
    }
    @Test void realMemberRegistrationNeverGrantsAdminAndMemberContextCannotEnterRealm() throws Exception {
        mvc.perform(post("/api/auth/register").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf())
            .contentType("application/json").content("{\"fullName\":\"Example Member\",\"email\":\"member@example.invalid\",\"password\":\"A long member passphrase\",\"acceptedTerms\":true,\"termsVersion\":\"sentinel-test-terms-v1\",\"role\":\"SUPER_ADMIN\"}"))
            .andExpect(status().isCreated()).andExpect(content().string(""));
        assertEquals("Example Member",jdbc.queryForObject("SELECT full_name FROM users WHERE email='member@example.invalid'",String.class));
        assertEquals("USER",jdbc.queryForObject("SELECT role FROM users WHERE email='member@example.invalid'",String.class));
        assertNull(jdbc.queryForObject("SELECT username FROM users WHERE email='member@example.invalid'",String.class));
        assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM member_terms_acceptance WHERE user_id=(SELECT id FROM users WHERE email='member@example.invalid') AND terms_version='sentinel-test-terms-v1'",Integer.class));
        var login=mvc.perform(post("/api/auth/login").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf())
            .contentType("application/json").content("{\"email\":\"member@example.invalid\",\"password\":\"A long member passphrase\"}"))
            .andExpect(status().isNoContent()).andReturn();
        mvc.perform(get("/api/admin/control-room").session((MockHttpSession)login.getRequest().getSession(false))).andExpect(status().isUnauthorized());
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts",Integer.class));
    }
    @Test void actualTypeScriptAdapterCompletesRealHttpAuthenticationAgainstIsolatedPostgres() throws Exception {
        var invitation=service.bootstrap("TypeScript HTTP fixture");
        int port=Integer.parseInt(context.getEnvironment().getRequiredProperty("local.server.port"));
        var builder=new ProcessBuilder("bun","../frontend/tests/sentinel.http-probe.ts").redirectErrorStream(true);
        var env=builder.environment();env.put("SENTINEL_TEST_DISPOSABLE","true");env.put("SENTINEL_TEST_BASE_URL","http://127.0.0.1:"+port);
        env.put("SENTINEL_TEST_INVITATION",invitation.invitationToken());env.put("SENTINEL_TEST_ID",invitation.administratorId());env.put("SENTINEL_TEST_PASSWORD",PASSWORD);env.put("SENTINEL_TEST_EPOCH",Long.toString(clock.instant().getEpochSecond()));
        var process=builder.start();assertTrue(process.waitFor(40,TimeUnit.SECONDS),"TypeScript integration probe timed out");
        String output=new String(process.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
        assertEquals(0,process.exitValue(),"TypeScript HTTP probe failed (secret-bearing output withheld)");
        assertTrue(output.contains("\"result\":\"PASS\""));
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM sentinel_sessions",Integer.class));
    }
    @Test void actualEnrollmentQrDecodesToTheStandardLocalAuthenticatorUri() throws Exception {
        var invitation=service.bootstrap("QR fixture");var setup=service.startEnrollment(invitation.invitationToken(),PASSWORD,"qr-browser","local");
        int scale=8,n=setup.modules().length,width=n*scale;int[] pixels=new int[width*width];
        for(int y=0;y<width;y++)for(int x=0;x<width;x++)pixels[y*width+x]=setup.modules()[y/scale][x/scale]?0xff000000:0xffffffff;
        var image=new com.google.zxing.BinaryBitmap(new com.google.zxing.common.HybridBinarizer(new com.google.zxing.RGBLuminanceSource(width,width,pixels)));
        String uri=new com.google.zxing.qrcode.QRCodeReader().decode(image).getText();
        assertTrue(uri.startsWith("otpauth://totp/"));assertTrue(uri.contains("secret="+setup.manualSecret()));
        assertTrue(uri.contains("issuer=SHIORI")&&uri.contains("algorithm=SHA1")&&uri.contains("digits=6")&&uri.contains("period=30"));
    }
    @Test void configuredBcryptCostIsMeasuredWithoutLoggingCredentials() {
        Actor actor=initial();long encode=0,verify=0;
        for(int i=0;i<3;i++) {
            var invitation=service.provision(actor.session,Category.MODERATOR,"Cost probe "+i);
            long start=System.nanoTime();service.startEnrollment(invitation.invitationToken(),PASSWORD,"cost-"+i,"local");encode+=System.nanoTime()-start;
            assertTrue(store.byId(invitation.accountId()).hash().startsWith("$2a$12$"));
            start=System.nanoTime();service.login(actor.invitation.administratorId(),PASSWORD,Category.SUPER_ADMIN,"login-cost-"+i,"local");verify+=System.nanoTime()-start;
        }
        System.out.printf(java.util.Locale.ROOT,"SENTINEL BCrypt12 probe: enrollment mean=%.1fms, login mean=%.1fms (3 samples, includes local DB/QR)%n",encode/3_000_000.0,verify/3_000_000.0);
    }
    @Test void rateLimitsExpireWithoutPermanentAccountLockout() {
        for(int i=0;i<10;i++) problem(()->service.login("SA@Unknown123!abc",PASSWORD,Category.SUPER_ADMIN,"b","src"),"INVALID_CREDENTIALS");
        problem(()->service.login("SA@Unknown123!abc",PASSWORD,Category.SUPER_ADMIN,"b","src"),"RATE_LIMITED");
        clock.advance(301); problem(()->service.login("SA@Unknown123!abc",PASSWORD,Category.SUPER_ADMIN,"b","src"),"INVALID_CREDENTIALS");
    }
    @Test void actualSecurityChainRejectsMembersIncompleteMfaCsrfAndUnclassifiedAdminOperations() throws Exception {
        Actor a=initial();
        mvc.perform(get("/api/admin/control-room")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/control-room").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("member").roles("ADMIN"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/auth/login").contentType("application/json").content("{\"administratorId\":\""+a.invitation.administratorId()+"\",\"password\":\""+PASSWORD+"\",\"category\":\"SUPER_ADMIN\"}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/control-room").cookie(new Cookie(SentinelSessionFilter.COOKIE,a.token))).andExpect(status().isOk()).andExpect(jsonPath("$.session.category").value("SUPER_ADMIN"));
        mvc.perform(get("/api/admin/unclassified").cookie(new Cookie(SentinelSessionFilter.COOKIE,a.token))).andExpect(status().isForbidden());
        Actor mod=enroll(service.provision(a.session,Category.MODERATOR,"Mod"),"mod");
        mvc.perform(get("/api/admin/security/audit").cookie(new Cookie(SentinelSessionFilter.COOKIE,mod.token))).andExpect(status().isForbidden());
    }
}
