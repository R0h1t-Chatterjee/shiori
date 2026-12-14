-- Dedicated realm: legacy users/ADMIN records are retained, never promoted.
CREATE TABLE sentinel_accounts (
 id UUID PRIMARY KEY,
 administrator_id VARCHAR(16) COLLATE "C" NOT NULL UNIQUE,
 display_name VARCHAR(100) NOT NULL,
 password_hash VARCHAR(255),
 category VARCHAR(16) NOT NULL CHECK (category IN ('SUPER_ADMIN','MODERATOR')),
 status VARCHAR(24) NOT NULL DEFAULT 'PENDING_ENROLLMENT'
   CHECK (status IN ('PENDING_ENROLLMENT','ACTIVE','SUSPENDED','REVOKED')),
 mfa_enrolled BOOLEAN NOT NULL DEFAULT FALSE,
 totp_ciphertext TEXT,
 totp_key_version VARCHAR(40),
 last_totp_step BIGINT NOT NULL DEFAULT -1,
 credential_version BIGINT NOT NULL DEFAULT 1,
 created_by UUID REFERENCES sentinel_accounts(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 last_login_at TIMESTAMPTZ,
 CHECK (administrator_id ~ '^(SA@|MD@)[A-Za-z0-9@#$%&*!_-]{9,13}$'),
 CHECK (substring(administrator_id FROM 4) ~ '[A-Z]' AND substring(administrator_id FROM 4) ~ '[a-z]'
    AND substring(administrator_id FROM 4) ~ '[0-9]' AND substring(administrator_id FROM 4) ~ '[@#$%&*!_-]'),
 CHECK (NOT mfa_enrolled OR (password_hash IS NOT NULL AND totp_ciphertext IS NOT NULL AND totp_key_version IS NOT NULL)),
 CHECK (status <> 'ACTIVE' OR mfa_enrolled)
);
CREATE INDEX sentinel_account_category_status ON sentinel_accounts(category,status);
-- A durable row serializes bootstrap/final-admin and single-use security mutations.
CREATE TABLE sentinel_guard (id INTEGER PRIMARY KEY CHECK (id=1), bootstrap_account UUID REFERENCES sentinel_accounts(id));
INSERT INTO sentinel_guard(id) VALUES(1);
CREATE TABLE sentinel_invitations (
 token_hash CHAR(64) PRIMARY KEY, account_id UUID NOT NULL REFERENCES sentinel_accounts(id),
 expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ
);
CREATE INDEX sentinel_invitation_account ON sentinel_invitations(account_id);
CREATE TABLE sentinel_challenges (
 token_hash CHAR(64) PRIMARY KEY, account_id UUID NOT NULL REFERENCES sentinel_accounts(id),
 context_hash CHAR(64) NOT NULL, kind VARCHAR(12) NOT NULL CHECK(kind IN ('LOGIN','ENROLL')),
 credential_version BIGINT NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5), consumed_at TIMESTAMPTZ
);
CREATE INDEX sentinel_challenge_expiry ON sentinel_challenges(expires_at);
CREATE INDEX sentinel_challenge_context ON sentinel_challenges(context_hash);
CREATE TABLE sentinel_sessions (
 token_hash CHAR(64) PRIMARY KEY, account_id UUID NOT NULL REFERENCES sentinel_accounts(id),
 challenge_hash CHAR(64) NOT NULL, context_hash CHAR(64) NOT NULL,
 credential_version BIGINT NOT NULL, authenticated_at TIMESTAMPTZ NOT NULL,
 mfa_at TIMESTAMPTZ NOT NULL, last_seen_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sentinel_session_account ON sentinel_sessions(account_id);
CREATE TABLE sentinel_recovery_codes (
 code_hash CHAR(64) PRIMARY KEY, account_id UUID NOT NULL REFERENCES sentinel_accounts(id), consumed_at TIMESTAMPTZ
);
CREATE INDEX sentinel_recovery_account ON sentinel_recovery_codes(account_id);
CREATE TABLE sentinel_rate_limits (
 bucket_hash CHAR(64) PRIMARY KEY, window_start TIMESTAMPTZ NOT NULL, attempts INTEGER NOT NULL
);
CREATE TABLE sentinel_audit (
 id UUID PRIMARY KEY, actor_id UUID REFERENCES sentinel_accounts(id), target_id UUID REFERENCES sentinel_accounts(id),
 event VARCHAR(60) NOT NULL, occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX sentinel_audit_time ON sentinel_audit(occurred_at DESC);
