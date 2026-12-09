BEGIN;
CREATE TABLE IF NOT EXISTS waitly_received (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_uid text NOT NULL CHECK (char_length(user_uid) BETWEEN 1 AND 128),
 outcome_id uuid NOT NULL REFERENCES waitly_outcomes(id) ON DELETE CASCADE,
 token_hash char(64) NOT NULL CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 encrypted_token text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_uid,token_hash)
);
CREATE INDEX IF NOT EXISTS waitly_received_user_idx ON waitly_received(user_uid,created_at DESC,id DESC);
COMMIT;
