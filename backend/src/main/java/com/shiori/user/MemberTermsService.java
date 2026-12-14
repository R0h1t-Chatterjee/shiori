
package com.shiori.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MemberTermsService {

    private final JdbcTemplate jdbcTemplate;
    private final String currentVersion;

    public MemberTermsService(
            JdbcTemplate jdbcTemplate,
            @Value("${shiori.member.terms-version:}")
            String currentVersion
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.currentVersion = currentVersion;
    }

    public void requireCurrentVersion(String acceptedVersion) {

        if (currentVersion == null
                || currentVersion.isBlank()
                || currentVersion.length() > 64) {
            throw new IllegalStateException(
                    "Member terms are not configured"
            );
        }

        if (!currentVersion.equals(acceptedVersion)) {
            throw new IllegalArgumentException(
                    "Current terms must be accepted"
            );
        }
    }

    public String currentVersion() {
        if (currentVersion == null || currentVersion.isBlank() || currentVersion.length() > 64) {
            throw new IllegalStateException("Member terms are not configured");
        }
        return currentVersion;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordAcceptance(
            Long userId,
            String acceptedVersion
    ) {
        requireCurrentVersion(acceptedVersion);

        if (userId == null || userId <= 0) {
            throw new IllegalArgumentException(
                    "A valid member identity is required"
            );
        }

        jdbcTemplate.update("""
                INSERT INTO member_terms_acceptance (
                    user_id,
                    terms_version
                )
                VALUES (?, ?)
                ON CONFLICT (user_id, terms_version)
                DO NOTHING
                """,
                userId,
                acceptedVersion
        );
    }
}
