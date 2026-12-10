BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_rate_limits (
 scope text NOT NULL CHECK (scope ~ '^[a-z][a-z0-9_]{0,39}$'),
 subject_hash char(64) NOT NULL CHECK (subject_hash ~ '^[0-9a-f]{64}$'),
 window_slot bigint NOT NULL,
 hits integer NOT NULL CHECK(hits BETWEEN 1 AND 2000),
 touched_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(scope,subject_hash)
);
-- statement
CREATE INDEX IF NOT EXISTS waitly_rate_limits_expiry_idx ON waitly_rate_limits(touched_at);
-- statement
CREATE OR REPLACE FUNCTION waitly_take_rate(p_scope text,p_key text,p_limit integer,p_window integer) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE slot bigint; allowed boolean;
BEGIN
 IF p_scope IS NULL OR p_scope !~ '^[a-z][a-z0-9_]{0,39}$' OR p_key IS NULL OR p_key !~ '^[0-9a-f]{64}$' OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 2000 OR p_window IS NULL OR p_window NOT IN (60,3600) THEN RETURN false; END IF;
 slot:=floor(extract(epoch FROM clock_timestamp())/p_window)::bigint;
 INSERT INTO waitly_rate_limits(scope,subject_hash,window_slot,hits,touched_at)
 VALUES(p_scope,p_key,slot,1,clock_timestamp())
 ON CONFLICT(scope,subject_hash) DO UPDATE
 SET window_slot=EXCLUDED.window_slot,hits=CASE WHEN waitly_rate_limits.window_slot=EXCLUDED.window_slot THEN waitly_rate_limits.hits+1 ELSE 1 END,touched_at=EXCLUDED.touched_at
 WHERE waitly_rate_limits.window_slot<>EXCLUDED.window_slot OR waitly_rate_limits.hits<p_limit
 RETURNING true INTO allowed;
 RETURN coalesce(allowed,false);
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_prune_rate_limits() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE removed integer;
BEGIN
 WITH expired AS (SELECT scope,subject_hash FROM waitly_rate_limits WHERE touched_at<now()-interval '48 hours' ORDER BY touched_at LIMIT 10000 FOR UPDATE SKIP LOCKED)
 DELETE FROM waitly_rate_limits r USING expired e WHERE r.scope=e.scope AND r.subject_hash=e.subject_hash;
 GET DIAGNOSTICS removed=ROW_COUNT;
 RETURN removed;
END; $$;
COMMIT;
