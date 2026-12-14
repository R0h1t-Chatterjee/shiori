
package com.shiori.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MemberTermsService {

    private final JdbcTemplate jdbcTemplate;
    private final String currentVersion;
    private final boolean enabled;
    private final boolean developmentFixture;

    @Autowired
    public MemberTermsService(
            JdbcTemplate jdbcTemplate,
            @Value("${shiori.member.terms.version:}") String currentVersion,
            @Value("${shiori.member.terms.enabled:false}") boolean enabled,
            @Value("${shiori.member.terms.development-fixture:false}") boolean developmentFixture
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.currentVersion = currentVersion;
        this.enabled = enabled;
        this.developmentFixture = developmentFixture;
    }

    /** Test constructor; production configuration must opt in explicitly. */
    public MemberTermsService(JdbcTemplate jdbcTemplate, String currentVersion) {
        this(jdbcTemplate, currentVersion, true, true);
    }

    public void requireCurrentVersion(String acceptedVersion) {

        requireAvailable();

        if (!currentVersion.equals(acceptedVersion)) {
            throw new InvalidMemberTermsVersionException();
        }
    }

    public String currentVersion() {
        requireAvailable();
        return currentVersion;
    }

    public TermsDisclosure currentTerms() {
        requireAvailable();
        return new TermsDisclosure(
                currentVersion,
                true,
                "Development-only terms fixture. This is not legal terms and must not be used for production accounts.");
    }

    private void requireAvailable() {
        if (!enabled || !developmentFixture || currentVersion == null
                || currentVersion.isBlank() || currentVersion.length() > 64) {
            throw new MemberTermsUnavailableException();
        }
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

    public record TermsDisclosure(
            String version,
            boolean developmentOnly,
            String notice
    ) {
    }
}
