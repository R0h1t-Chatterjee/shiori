package com.shiori.admin;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import com.shiori.admin.AdminIdentity.Category;
import com.shiori.admin.AdminIdentity.Status;

/** Explicit SQL keeps single-use mutations/row locks visible; member JPA is untouched. */
public final class AdminStore {
    public record Account(UUID id, String administratorId, String displayName, String hash,
            Category category, Status status, boolean enrolled, String cipher, String keyVersion,
            long lastStep, long version) {
        @Override public String toString() { return "AdminAccount[" + id + "]"; }
    }
    public final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    public AdminStore(JdbcTemplate jdbc, TransactionTemplate transactions) { this.jdbc = jdbc; this.transactions = transactions; }
    private record Outcome<T>(T value, AdminProblem problem) {}
    /** Domain denials commit attempt/audit/consumption changes; unexpected failures roll back. */
    public <T> T mutate(Supplier<T> work) {
        Outcome<T> outcome = transactions.execute(status -> {
            jdbc.queryForObject("SELECT id FROM sentinel_guard WHERE id=1 FOR UPDATE", Integer.class);
            try { return new Outcome<>(work.get(), null); }
            catch (AdminProblem problem) {
                if(problem.status==403 || problem.status==409) audit(null,null,"OPERATION_DENIED");
                return new Outcome<T>(null, problem);
            }
        });
        if (outcome == null) throw new IllegalStateException("Administrative transaction unavailable");
        if (outcome.problem != null) throw outcome.problem;
        return outcome.value;
    }
    private Account map(ResultSet r) throws SQLException {
        return new Account(r.getObject("id", UUID.class), r.getString("administrator_id"), r.getString("display_name"), r.getString("password_hash"),
                Category.valueOf(r.getString("category")), Status.valueOf(r.getString("status")), r.getBoolean("mfa_enrolled"),
                r.getString("totp_ciphertext"), r.getString("totp_key_version"), r.getLong("last_totp_step"), r.getLong("credential_version"));
    }
    public Account byId(UUID id) { return first(jdbc.query("SELECT * FROM sentinel_accounts WHERE id=?", (r, _) -> map(r), id)); }
    public Account byLogin(String id) { return first(jdbc.query("SELECT * FROM sentinel_accounts WHERE administrator_id=? COLLATE \"C\"", (r, _) -> map(r), id)); }
    private static <T> T first(List<T> list) { return list.isEmpty() ? null : list.getFirst(); }
    public void audit(UUID actor, UUID target, String event) {
        jdbc.update("INSERT INTO sentinel_audit(id,actor_id,target_id,event) VALUES (?,?,?,?)", UUID.randomUUID(), actor, target, event);
    }
    public void rate(String label, int limit, Instant now) {
        jdbc.update("DELETE FROM sentinel_rate_limits WHERE window_start < ?", java.sql.Timestamp.from(now.minusSeconds(300)));
        String hash = AdminCrypto.digest(label);
        Integer size = jdbc.queryForObject("SELECT count(*) FROM sentinel_rate_limits", Integer.class);
        if (size != null && size >= 10_000 && jdbc.queryForObject("SELECT count(*) FROM sentinel_rate_limits WHERE bucket_hash=?", Integer.class, hash) == 0)
            throw new AdminProblem(429, "RATE_LIMITED");
        int n = jdbc.queryForObject("INSERT INTO sentinel_rate_limits(bucket_hash,window_start,attempts) VALUES(?,?,1) ON CONFLICT(bucket_hash) DO UPDATE SET attempts=sentinel_rate_limits.attempts+1 RETURNING attempts", Integer.class, hash, java.sql.Timestamp.from(now));
        if (n > limit) throw new AdminProblem(429, "RATE_LIMITED");
    }
    public void invalidate(UUID account) {
        jdbc.update("DELETE FROM sentinel_sessions WHERE account_id=?", account);
        jdbc.update("UPDATE sentinel_challenges SET consumed_at=CURRENT_TIMESTAMP WHERE account_id=? AND consumed_at IS NULL", account);
    }
}
