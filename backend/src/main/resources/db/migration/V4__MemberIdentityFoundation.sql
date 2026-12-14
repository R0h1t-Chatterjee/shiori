
-- SHIORI V4: Member identity foundation
-- Preserve existing identities, credentials and onboarding state.

ALTER TABLE users
    ADD COLUMN full_name VARCHAR(100),
    ADD COLUMN email_verified_at TIMESTAMP WITH TIME ZONE;

-- Legacy members may not have a full name yet.
-- When supplied, a name must not be blank.
ALTER TABLE users
    ADD CONSTRAINT users_full_name_nonblank
    CHECK (
        full_name IS NULL
        OR char_length(btrim(full_name)) > 0
    );

-- Prevent duplicate normalized email identities.
-- Existing email values are not rewritten.
CREATE UNIQUE INDEX users_normalized_email_uidx
    ON users (lower(btrim(email)));

-- Preserve historical, versioned terms acceptance.
CREATE TABLE member_terms_acceptance (
    user_id BIGINT NOT NULL,
    terms_version VARCHAR(64) NOT NULL,
    accepted_at TIMESTAMP WITH TIME ZONE
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT member_terms_acceptance_pkey
        PRIMARY KEY (user_id, terms_version),

    CONSTRAINT member_terms_acceptance_user_fk
        FOREIGN KEY (user_id)
        REFERENCES users(id),

    CONSTRAINT member_terms_version_nonblank
        CHECK (char_length(btrim(terms_version)) > 0)
);
