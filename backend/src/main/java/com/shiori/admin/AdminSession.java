package com.shiori.admin;

import java.time.Instant;
import java.util.UUID;
import com.shiori.admin.AdminIdentity.Category;

/** Request-only principal. No credential/session digest is serialized in API responses. */
public record AdminSession(UUID accountId, String administratorId, String displayName, Category category,
        long version, Instant authenticatedAt, Instant mfaAt, Instant expiresAt, String sessionHash) {
    @Override public String toString() { return "AdminSession[" + accountId + "]"; }
    public View view() { return new View("AUTHENTICATED", accountId, administratorId, displayName, category, authenticatedAt, mfaAt, expiresAt); }
    public record View(String status, UUID accountId, String administratorId, String displayName, Category category,
            Instant authenticatedAt, Instant mfaAt, Instant expiresAt) {}
}
