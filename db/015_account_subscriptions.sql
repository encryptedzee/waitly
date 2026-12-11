BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_account_subscriptions(
 owner_uid text PRIMARY KEY CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 plan text NOT NULL CHECK(plan IN ('pro','business')),
 status text NOT NULL CHECK(status IN ('active','past_due','canceled','revoked')),
 valid_from timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 verified_at timestamptz NOT NULL,
 billing_reference text NOT NULL UNIQUE CHECK(char_length(billing_reference) BETWEEN 1 AND 200),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(expires_at>valid_from),
 CHECK(verified_at<expires_at)
);
-- statement
REVOKE ALL ON TABLE waitly_account_subscriptions FROM PUBLIC;
COMMIT;
