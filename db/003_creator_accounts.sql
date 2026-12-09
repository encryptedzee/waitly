BEGIN;
-- statement
ALTER TABLE waitly_outcomes ADD COLUMN IF NOT EXISTS owner_uid text CHECK (owner_uid IS NULL OR char_length(owner_uid) BETWEEN 1 AND 128);
-- statement
ALTER TABLE waitly_outcomes ADD COLUMN IF NOT EXISTS share_ciphertext text;
-- statement
CREATE INDEX IF NOT EXISTS waitly_outcomes_owner_uid_idx ON waitly_outcomes(owner_uid,created_at DESC,id DESC) WHERE owner_uid IS NOT NULL;
COMMIT;
