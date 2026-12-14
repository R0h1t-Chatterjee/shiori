
-- Allow new member accounts to register without usernames.
-- Existing usernames and their unique constraint are preserved.

ALTER TABLE users
    ALTER COLUMN username DROP NOT NULL;
