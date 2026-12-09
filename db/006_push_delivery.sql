ALTER TABLE waitly_push_devices ADD COLUMN IF NOT EXISTS automatic_enabled_at timestamptz;
CREATE TABLE IF NOT EXISTS waitly_push_deliveries (
 notice_id uuid NOT NULL REFERENCES waitly_notices(id),
 endpoint text NOT NULL REFERENCES waitly_push_devices(endpoint),
 state text NOT NULL DEFAULT 'claimed' CHECK (state IN ('claimed','accepted','failed','skipped')),
 claimed_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 PRIMARY KEY(notice_id,endpoint)
);
CREATE OR REPLACE VIEW waitly_eligible_push AS
 SELECT n.id AS notice_id,d.endpoint,n.created_at
 FROM waitly_notices n
 JOIN waitly_outcomes o ON o.id=n.outcome_id
 JOIN waitly_push_devices d ON d.owner_uid=o.owner_uid
 WHERE d.enabled AND d.automatic_enabled_at IS NOT NULL
 AND d.last_test_at>=d.updated_at
 AND n.created_at>=d.automatic_enabled_at
 AND n.created_at>now()-interval '48 hours'
 AND n.read_at IS NULL
 AND (n.kind=o.status OR (o.status IN ('pending','in_progress') AND
 ((n.kind='due_soon' AND o.deadline>now() AND o.deadline<=now()+interval '24 hours')
 OR (n.kind='overdue' AND o.deadline<=now()))));
