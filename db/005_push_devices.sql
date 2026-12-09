CREATE TABLE IF NOT EXISTS waitly_push_devices (
 endpoint text PRIMARY KEY CHECK (length(endpoint)<=2048),
 owner_uid text NOT NULL,
 p256dh text NOT NULL,
 auth_key text NOT NULL,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 last_test_at timestamptz
);
CREATE INDEX IF NOT EXISTS waitly_push_owner_idx ON waitly_push_devices(owner_uid) WHERE enabled;
CREATE TABLE IF NOT EXISTS waitly_push_test_limits (
 owner_uid text PRIMARY KEY,
 last_test_at timestamptz NOT NULL DEFAULT now()
);
