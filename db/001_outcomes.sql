BEGIN;
CREATE TABLE IF NOT EXISTS waitly_outcomes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 mode text NOT NULL CHECK (mode IN ('request','progress')),
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
 description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
 deadline timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','declined','cancelled')),
 owner_hash char(64) UNIQUE NOT NULL,
 guest_hash char(64) UNIQUE NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz
);
CREATE TABLE IF NOT EXISTS waitly_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES waitly_outcomes(id),
 actor text NOT NULL CHECK (actor IN ('owner','guest')),
 status text NOT NULL CHECK (status IN ('pending','in_progress','completed','declined','cancelled')),
 note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS waitly_events_outcome_idx ON waitly_events(outcome_id,id);
CREATE INDEX IF NOT EXISTS waitly_outcomes_pending_idx ON waitly_outcomes(deadline) WHERE status IN ('pending','in_progress');
COMMIT;
