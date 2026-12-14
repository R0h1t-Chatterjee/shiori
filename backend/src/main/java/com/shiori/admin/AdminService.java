package com.shiori.admin;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.qrcode.QRCodeWriter;
import com.shiori.admin.AdminIdentity.Category;
import com.shiori.admin.AdminIdentity.Status;
import com.shiori.admin.AdminStore.Account;

public final class AdminService {
    public record Challenge(String status, String challengeId, Instant expiresAt) {}
    public record Invitation(UUID accountId, String administratorId, String invitationToken, Instant expiresAt) {
        @Override public String toString() { return "Invitation[" + accountId + "]"; }
    }
    public record Enrollment(String status, String challengeId, Instant expiresAt, String manualSecret, boolean[][] modules) {
        @Override public String toString() { return "Enrollment[REDACTED]"; }
    }
    public record Enrolled(String status, List<String> recoveryCodes) { @Override public String toString() { return "Enrolled[REDACTED]"; } }
    public record Established(String token, AdminSession session) { @Override public String toString() { return "Established[REDACTED]"; } }
    private final AdminStore store;
    private final AdminCrypto crypto;
    private final AdminIdentity identity;
    private final PasswordEncoder encoder;
    private final Clock clock;
    private final boolean enabled;
    private final long idleSeconds, absoluteSeconds;
    private final String dummyHash;
    public AdminService(AdminStore store, AdminCrypto crypto, AdminIdentity identity, PasswordEncoder encoder,
            Clock clock, boolean enabled, long idleSeconds, long absoluteSeconds) {
        this.store = store; this.crypto = crypto; this.identity = identity; this.encoder = encoder; this.clock = clock; this.enabled = enabled;
        if (idleSeconds < 60 || idleSeconds > 1800 || absoluteSeconds < idleSeconds || absoluteSeconds > 28800) throw new IllegalArgumentException("Invalid ADMIN session bounds");
        this.idleSeconds = idleSeconds; this.absoluteSeconds = absoluteSeconds; this.dummyHash = encoder.encode(identity.token());
    }
    private Instant now() { return clock.instant(); }
    private static Timestamp time(Instant value) { return Timestamp.from(value); }
    public void requireAvailable() { if (!enabled || !crypto.available()) throw new AdminProblem(503, "UNAVAILABLE"); }
    private static boolean active(Account a) { return a != null && a.status() == Status.ACTIVE && a.enrolled(); }
    private String hash(String token) { return AdminCrypto.digest(token == null ? "" : token); }
    public static void passwordPolicy(String password) {
        if (password == null || password.codePointCount(0, password.length()) < 15 || password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new AdminProblem(400, "PASSWORD_POLICY");
    }
    private void rates(String action, String source, String account, int limit) {
        store.rate(action + ":source:" + source, 120, now());
        store.rate(action + ":account:" + account, limit, now());
    }
    private Account current(Account expected) {
        if (expected == null) throw AdminProblem.credentials();
        Account a = store.byId(expected.id());
        if (a == null || !active(a) || a.version() != expected.version()) throw AdminProblem.credentials();
        return a;
    }
    public Challenge login(String id, String password, Category selected, String context, String source) {
        requireAvailable();
        store.mutate(() -> { rates("login", source, id == null ? "" : id, 10); return null; });
        Account snapshot = AdminIdentity.valid(id) ? store.byLogin(id) : null;
        boolean matches = encoder.matches(password == null || password.getBytes(StandardCharsets.UTF_8).length > 72 ? "" : password,
                snapshot != null && snapshot.hash() != null ? snapshot.hash() : dummyHash);
        Instant passwordVerifiedAt=now();
        return store.mutate(() -> {
            Account a = snapshot == null ? null : store.byId(snapshot.id());
            if (!matches || snapshot == null || a == null || !active(a) || a.version() != snapshot.version() || selected != a.category()) {
                store.audit(null, a == null ? null : a.id(), "LOGIN_FAILED"); throw AdminProblem.credentials();
            }
            store.audit(a.id(), a.id(), "PASSWORD_VERIFIED");
            return challenge(a, context, "LOGIN",passwordVerifiedAt);
        });
    }
    private Challenge challenge(Account account, String context, String kind,Instant issuedAt) {
        String token = identity.token(); Instant expires = issuedAt.plusSeconds(300);
        store.jdbc.update("DELETE FROM sentinel_sessions WHERE context_hash=?",hash(context));
        store.jdbc.update("DELETE FROM sentinel_challenges WHERE context_hash=? OR expires_at<? OR (account_id=? AND kind=?)", hash(context), time(now()), account.id(), kind);
        store.jdbc.update("INSERT INTO sentinel_challenges(token_hash,account_id,context_hash,kind,credential_version,expires_at) VALUES(?,?,?,?,?,?)", hash(token), account.id(), hash(context), kind, account.version(), time(expires));
        return new Challenge(kind.equals("LOGIN") ? "MFA_REQUIRED" : "ENROLLMENT_REQUIRED", token, expires);
    }
    private Account consume(String token, String context, String kind, String code, String source) {
        rates("mfa", source, context, 30);
        var rows = store.jdbc.queryForList("SELECT * FROM sentinel_challenges WHERE token_hash=? FOR UPDATE", hash(token));
        if (rows.isEmpty()) throw AdminProblem.challenge();
        var c = rows.getFirst(); Account account = store.byId((UUID)c.get("account_id"));
        if (!hash(context).equals(c.get("context_hash")) || !kind.equals(c.get("kind")) || c.get("consumed_at") != null
                || !((Timestamp)c.get("expires_at")).toInstant().isAfter(now()) || ((Number)c.get("attempts")).intValue() >= 5
                || account == null || account.version() != ((Number)c.get("credential_version")).longValue()
                || (kind.equals("LOGIN") ? !active(account) : account.status() != Status.PENDING_ENROLLMENT)) throw AdminProblem.challenge();
        store.rate("mfa-account:"+account.id(),20,now());
        store.jdbc.update("UPDATE sentinel_challenges SET attempts=attempts+1 WHERE token_hash=?", hash(token));
        byte[] seed = crypto.decrypt(account.cipher(), account.keyVersion(), account.id().toString());
        long accepted;
        try { accepted = AdminCrypto.verify(seed, code, now().getEpochSecond(), account.lastStep()); }
        finally { Arrays.fill(seed, (byte)0); }
        if (accepted < 0) { store.audit(null, account.id(), "MFA_FAILED"); throw new AdminProblem(401, "INVALID_CODE"); }
        store.jdbc.update("UPDATE sentinel_accounts SET last_totp_step=?,updated_at=? WHERE id=?", accepted, time(now()), account.id());
        store.jdbc.update("UPDATE sentinel_challenges SET consumed_at=? WHERE token_hash=?", time(now()), hash(token));
        store.audit(account.id(), account.id(), "MFA_VERIFIED"); return account;
    }
    public Established verify(String token, String context, String code, String source) {
        requireAvailable();
        return store.mutate(() -> {
            Account a = consume(token, context, "LOGIN", code, source);
            Instant passwordVerifiedAt=store.jdbc.queryForObject("SELECT expires_at FROM sentinel_challenges WHERE token_hash=?",Timestamp.class,hash(token)).toInstant().minusSeconds(300);
            String sessionToken = identity.token(); Instant expires = now().plusSeconds(absoluteSeconds);
            store.jdbc.update("DELETE FROM sentinel_sessions WHERE account_id=?", a.id()); // One live administrative session per identity.
            store.jdbc.update("INSERT INTO sentinel_sessions(token_hash,account_id,challenge_hash,context_hash,credential_version,authenticated_at,mfa_at,last_seen_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)", hash(sessionToken), a.id(), hash(token), hash(context), a.version(), time(passwordVerifiedAt), time(now()), time(now()), time(expires));
            store.jdbc.update("UPDATE sentinel_accounts SET last_login_at=? WHERE id=?", time(now()), a.id());
            store.audit(a.id(), a.id(), "LOGIN_SUCCEEDED");
            return new Established(sessionToken, new AdminSession(a.id(), a.administratorId(), a.displayName(), a.category(), a.version(), passwordVerifiedAt, now(), expires, hash(sessionToken)));
        });
    }
    public AdminSession session(String token) {
        requireAvailable();
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) return null;
        var rows = store.jdbc.queryForList("SELECT s.*,a.administrator_id,a.display_name,a.category FROM sentinel_sessions s JOIN sentinel_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.credential_version=a.credential_version AND a.status='ACTIVE' AND a.mfa_enrolled=TRUE AND s.expires_at>? AND s.last_seen_at>?", hash(token), time(now()), time(now().minusSeconds(idleSeconds)));
        if (rows.isEmpty()) return null;
        var row = rows.getFirst();
        return new AdminSession((UUID)row.get("account_id"), (String)row.get("administrator_id"), (String)row.get("display_name"), Category.valueOf((String)row.get("category")), ((Number)row.get("credential_version")).longValue(), ((Timestamp)row.get("authenticated_at")).toInstant(), ((Timestamp)row.get("mfa_at")).toInstant(), ((Timestamp)row.get("expires_at")).toInstant(), hash(token));
    }
    public void cancel(String challengeId, String context) {
        requireAvailable(); store.mutate(() -> {
            store.jdbc.update("UPDATE sentinel_challenges SET consumed_at=? WHERE token_hash=? AND context_hash=?", time(now()), hash(challengeId), hash(context));
            store.jdbc.update("DELETE FROM sentinel_sessions WHERE challenge_hash=? AND context_hash=?",hash(challengeId),hash(context));
            return null;
        });
    }
    public void logout(String token, String context) {
        requireAvailable(); store.mutate(() -> {
            store.jdbc.update("DELETE FROM sentinel_sessions WHERE token_hash=? OR context_hash=?", hash(token), hash(context));
            store.jdbc.update("UPDATE sentinel_challenges SET consumed_at=? WHERE context_hash=? AND consumed_at IS NULL", time(now()), hash(context));
            store.audit(null,null,"LOGOUT"); return null;
        });
    }
    private Account authorized(AdminSession session, boolean superOnly, boolean recent) {
        if (session == null) throw AdminProblem.denied();
        Account account = store.byId(session.accountId());
        var rows = store.jdbc.queryForList("SELECT * FROM sentinel_sessions WHERE token_hash=? AND account_id=? AND credential_version=? AND expires_at>? AND last_seen_at>?", session.sessionHash(), session.accountId(), session.version(), time(now()), time(now().minusSeconds(idleSeconds)));
        if (!active(account) || account.version() != session.version() || rows.isEmpty() || (superOnly && account.category() != Category.SUPER_ADMIN)) throw AdminProblem.denied();
        if (recent && (!((Timestamp)rows.getFirst().get("mfa_at")).toInstant().isAfter(now().minusSeconds(300))
                || !((Timestamp)rows.getFirst().get("authenticated_at")).toInstant().isAfter(now().minusSeconds(300)))) throw new AdminProblem(403, "REAUTH_REQUIRED");
        return account;
    }
    private void touch(AdminSession session) { store.jdbc.update("UPDATE sentinel_sessions SET last_seen_at=? WHERE token_hash=?",time(now()),session.sessionHash()); }
    public Invitation provision(AdminSession actor, Category category, String displayName) {
        requireAvailable(); return store.mutate(() -> { Account a = authorized(actor, true, true); Invitation result=createAccount(category, displayName, a.id());touch(actor);return result; });
    }
    private Invitation createAccount(Category category, String displayName, UUID actor) {
        if (category == null || displayName == null || displayName.isBlank() || displayName.length() > 100) throw new AdminProblem(400, "INVALID_REQUEST");
        for (int retry = 0; retry < 8; retry++) {
            UUID id = UUID.randomUUID(); String login = identity.generate(category);
            int inserted = store.jdbc.update("INSERT INTO sentinel_accounts(id,administrator_id,display_name,category,created_by) VALUES(?,?,?,?,?) ON CONFLICT(administrator_id) DO NOTHING", id, login, displayName.strip(), category.name(), actor);
            if (inserted == 1) { store.audit(actor, id, "ACCOUNT_PROVISIONED"); return invite(store.byId(id), actor); }
        }
        throw new AdminProblem(503, "UNAVAILABLE");
    }
    private Invitation invite(Account account, UUID actor) {
        String token = identity.token(); Instant expires = now().plusSeconds(86400);
        store.jdbc.update("DELETE FROM sentinel_invitations WHERE account_id=?", account.id());
        store.jdbc.update("INSERT INTO sentinel_invitations(token_hash,account_id,expires_at) VALUES(?,?,?)", hash(token), account.id(), time(expires));
        store.audit(actor, account.id(), "INVITATION_CREATED");
        return new Invitation(account.id(), account.administratorId(), token, expires);
    }
    /** Only the explicitly invoked console program calls this; no HTTP bootstrap mapping. */
    public Invitation bootstrap(String displayName) {
        requireAvailable(); return store.mutate(() -> {
            if (store.jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts WHERE category='SUPER_ADMIN' AND status IN ('ACTIVE','PENDING_ENROLLMENT')", Integer.class) > 0
                    || store.jdbc.queryForObject("SELECT count(*) FROM sentinel_guard WHERE bootstrap_account IS NOT NULL", Integer.class) > 0) throw AdminProblem.denied();
            Invitation invitation = createAccount(Category.SUPER_ADMIN, displayName, null);
            store.jdbc.update("UPDATE sentinel_guard SET bootstrap_account=? WHERE id=1", invitation.accountId());
            store.audit(null, invitation.accountId(), "INITIAL_BOOTSTRAP"); return invitation;
        });
    }
    public Enrollment startEnrollment(String invitationToken, String password, String context, String source) {
        requireAvailable(); passwordPolicy(password);
        store.mutate(() -> {
            rates("enrollment", source, context, 10);
            // A random invalid invitation must not force an expensive public BCrypt operation.
            var pending=store.jdbc.queryForList("SELECT account_id FROM sentinel_invitations WHERE token_hash=? AND consumed_at IS NULL AND expires_at>?",hash(invitationToken),time(now()));
            if(pending.isEmpty())throw AdminProblem.challenge();
            Account account=store.byId((UUID)pending.getFirst().get("account_id"));
            if(account==null || account.status()!=Status.PENDING_ENROLLMENT)throw AdminProblem.challenge();
            return null;
        });
        String passwordHash = encoder.encode(password);
        return store.mutate(() -> {
            var rows = store.jdbc.queryForList("SELECT * FROM sentinel_invitations WHERE token_hash=? FOR UPDATE", hash(invitationToken));
            if (rows.isEmpty() || rows.getFirst().get("consumed_at") != null || !((Timestamp)rows.getFirst().get("expires_at")).toInstant().isAfter(now())) throw AdminProblem.challenge();
            Account account = store.byId((UUID)rows.getFirst().get("account_id"));
            if (account.status() != Status.PENDING_ENROLLMENT) throw AdminProblem.challenge();
            store.rate("enrollment-account:"+account.id(),10,now());
            byte[] seed = crypto.seed();
            try {
                String manual = AdminCrypto.base32(seed), cipher = crypto.encrypt(seed, account.id().toString());
                boolean[][] qr = qr(account.administratorId(), manual);
                store.jdbc.update("UPDATE sentinel_invitations SET consumed_at=? WHERE token_hash=?", time(now()), hash(invitationToken));
                store.jdbc.update("UPDATE sentinel_accounts SET password_hash=?,totp_ciphertext=?,totp_key_version=?,mfa_enrolled=FALSE,last_totp_step=-1,updated_at=? WHERE id=?", passwordHash, cipher, crypto.version(), time(now()), account.id());
                Challenge challenge = challenge(account, context, "ENROLL",now());
                store.audit(account.id(), account.id(), "ENROLLMENT_STARTED");
                return new Enrollment("ENROLLMENT_REQUIRED", challenge.challengeId(), challenge.expiresAt(), manual, qr);
            } finally { Arrays.fill(seed, (byte)0); }
        });
    }
    private boolean[][] qr(String id, String seed) {
        String label = URLEncoder.encode("SHIORI:" + id, StandardCharsets.UTF_8).replace("+", "%20");
        String uri = "otpauth://totp/" + label + "?secret=" + seed + "&issuer=SHIORI&algorithm=SHA1&digits=6&period=30";
        try {
            var matrix = new QRCodeWriter().encode(uri, BarcodeFormat.QR_CODE, 1, 1, Map.of(EncodeHintType.MARGIN, 4));
            boolean[][] result = new boolean[matrix.getHeight()][matrix.getWidth()];
            for (int y=0;y<result.length;y++) for(int x=0;x<result[y].length;x++) result[y][x]=matrix.get(x,y);
            return result;
        } catch (WriterException | RuntimeException e) {
            // Keep QR failures generic: encoder exceptions may contain authenticator data.
            throw new IllegalStateException("Enrollment QR unavailable");
        }
    }
    public Enrolled finishEnrollment(String challengeId, String context, String code, String source) {
        requireAvailable(); return store.mutate(() -> {
            Account account = consume(challengeId, context, "ENROLL", code, source);
            store.jdbc.update("UPDATE sentinel_accounts SET status='ACTIVE',mfa_enrolled=TRUE,updated_at=? WHERE id=?", time(now()), account.id());
            store.audit(account.id(), account.id(), "ENROLLMENT_COMPLETED");
            return new Enrolled("ENROLLED", recoveryCodes(account));
        });
    }
    private List<String> recoveryCodes(Account account) {
        store.jdbc.update("DELETE FROM sentinel_recovery_codes WHERE account_id=?", account.id());
        List<String> result = new ArrayList<>();
        for (int i=0;i<10;i++) { String code = identity.token(); result.add(code); store.jdbc.update("INSERT INTO sentinel_recovery_codes(code_hash,account_id) VALUES(?,?)", hash(code), account.id()); }
        store.audit(account.id(), account.id(), "RECOVERY_CODES_GENERATED"); return result;
    }
    public Invitation recover(String id, String password, String code, String context, String source) {
        requireAvailable(); store.mutate(() -> { rates("recovery", source, id, 5); return null; });
        Account account = AdminIdentity.valid(id) ? store.byLogin(id) : null;
        boolean correct = encoder.matches(password == null || password.getBytes(StandardCharsets.UTF_8).length > 72 ? "" : password, account != null && account.hash()!=null ? account.hash() : dummyHash);
        return store.mutate(() -> {
            if (!correct || !active(account)) { store.audit(null,null,"RECOVERY_FAILED"); throw AdminProblem.credentials(); }
            Account a = current(account);
            int consumed = store.jdbc.update("UPDATE sentinel_recovery_codes SET consumed_at=? WHERE code_hash=? AND account_id=? AND consumed_at IS NULL", time(now()), hash(code), a.id());
            if(consumed != 1) { store.audit(null,null,"RECOVERY_FAILED"); throw AdminProblem.credentials(); }
            return resetForEnrollment(a, a.id(), "RECOVERY_USED");
        });
    }
    private Invitation resetForEnrollment(Account account, UUID actor, String event) {
        store.invalidate(account.id());
        store.jdbc.update("DELETE FROM sentinel_recovery_codes WHERE account_id=?", account.id());
        store.jdbc.update("UPDATE sentinel_accounts SET status='PENDING_ENROLLMENT',mfa_enrolled=FALSE,totp_ciphertext=NULL,totp_key_version=NULL,last_totp_step=-1,credential_version=credential_version+1,updated_at=? WHERE id=?", time(now()), account.id());
        store.audit(actor, account.id(), event); return invite(account, actor);
    }
    public Invitation reinvite(AdminSession session, UUID target) {
        requireAvailable(); return store.mutate(() -> {
            Account actor = authorized(session,true,true), account = store.byId(target);
            if(account == null || account.status()!=Status.PENDING_ENROLLMENT) throw AdminProblem.denied();
            Invitation result=resetForEnrollment(account,actor.id(),"ENROLLMENT_REISSUED");touch(session);return result;
        });
    }
    public void status(AdminSession session, UUID target, Status status) {
        requireAvailable(); store.mutate(() -> {
            Account actor = authorized(session,true,true), account = store.byId(target);
            if(account == null || (status != Status.SUSPENDED && status != Status.REVOKED)) throw AdminProblem.denied();
            if(account.category()==Category.SUPER_ADMIN && account.status()==Status.ACTIVE
                    && store.jdbc.queryForObject("SELECT count(*) FROM sentinel_accounts WHERE category='SUPER_ADMIN' AND status='ACTIVE'", Integer.class)<=1) throw new AdminProblem(409,"FINAL_SUPER_ADMIN");
            store.jdbc.update("UPDATE sentinel_accounts SET status=?,credential_version=credential_version+1,updated_at=? WHERE id=?",status.name(),time(now()),target);
            store.invalidate(target); store.audit(actor.id(),target,"ACCOUNT_"+status.name());touch(session); return null;
        });
    }
    public void reauthenticate(AdminSession session, String password, String code) {
        requireAvailable();
        store.mutate(() -> { store.rate("reauth:"+session.accountId(),5,now()); return null; });
        Account snapshot = store.byId(session.accountId());
        boolean correct = encoder.matches(password == null || password.getBytes(StandardCharsets.UTF_8).length>72 ? "" : password, snapshot == null ? dummyHash : snapshot.hash());
        store.mutate(() -> {
            Account a = authorized(session,false,false);
            if(!correct || snapshot==null || a.version()!=snapshot.version()) throw AdminProblem.credentials();
            byte[] seed=crypto.decrypt(a.cipher(),a.keyVersion(),a.id().toString()); long step;
            try { step=AdminCrypto.verify(seed,code,now().getEpochSecond(),a.lastStep()); } finally { Arrays.fill(seed,(byte)0); }
            if(step<0) { store.audit(a.id(),a.id(),"REAUTH_FAILED"); throw new AdminProblem(401,"INVALID_CODE"); }
            store.jdbc.update("UPDATE sentinel_accounts SET last_totp_step=? WHERE id=?",step,a.id());
            store.jdbc.update("UPDATE sentinel_sessions SET authenticated_at=?,mfa_at=?,last_seen_at=? WHERE token_hash=?",time(now()),time(now()),time(now()),session.sessionHash());
            store.audit(a.id(),a.id(),"REAUTHENTICATED"); return null;
        });
    }
    public List<String> regenerateRecovery(AdminSession session) {
        requireAvailable(); return store.mutate(() -> {var codes=recoveryCodes(authorized(session,false,true));touch(session);return codes;});
    }
    public void changePassword(AdminSession session,String password) {
        requireAvailable(); passwordPolicy(password); String encoded=encoder.encode(password);
        store.mutate(() -> {
            Account a=authorized(session,false,true);
            store.jdbc.update("UPDATE sentinel_accounts SET password_hash=?,credential_version=credential_version+1,updated_at=? WHERE id=?",encoded,time(now()),a.id());
            store.invalidate(a.id()); store.audit(a.id(),a.id(),"PASSWORD_CHANGED"); return null;
        });
    }
    /** Explicit console-only break-glass recovery. Database operator authority is required. */
    public Invitation offlineRecover(String id) {
        requireAvailable(); return store.mutate(() -> {
            Account account = store.byLogin(id);
            if(account==null || account.category()!=Category.SUPER_ADMIN || account.status()==Status.REVOKED) throw AdminProblem.denied();
            return resetForEnrollment(account,null,"OFFLINE_RECOVERY");
        });
    }
    public List<Map<String,Object>> audit(AdminSession session) {
        return store.mutate(() -> { authorized(session,true,false);var records=store.jdbc.queryForList("SELECT id,actor_id,target_id,event,occurred_at FROM sentinel_audit ORDER BY occurred_at DESC LIMIT 100");touch(session);return records; });
    }
    public void denied(UUID actor,String source) { store.mutate(() -> { store.rate("audit-denied:"+source,30,now());store.audit(actor,null,"ACCESS_DENIED"); return null; }); }
}
