\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.release_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assistant release assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_ai_release_settings SET enabled=false,daily_cap_micros=0;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:ai-release-a'; x text:='neon:ai-release-b'; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); gen text:='gen_releaseABCDEFGHIJKLMNOPQRSTUV'; gen2 text:='gen_releaseZYXWVUTSRQPONMLKJIHG'; usage jsonb;
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'pro','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','release-a'),(x,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','release-b');
 INSERT INTO waitly_spend_budgets(owner_uid,billing_reference,period_start,period_end,cap_micros)
 SELECT owner_uid,billing_reference,valid_from,expires_at,500000 FROM waitly_account_subscriptions WHERE owner_uid IN (u,x);
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true,paid_spend_enabled=true;
 PERFORM pg_temp.release_assert(waitly_begin_ai_attempt(u,a,100000)='disabled','independent default lock');
 UPDATE waitly_ai_release_settings SET enabled=true,daily_cap_micros=100000;
 PERFORM pg_temp.release_assert(waitly_begin_ai_attempt(u,a,100000)='reserved','first reservation');
 PERFORM pg_temp.release_assert(waitly_begin_ai_attempt(x,b,100000)='global_limit','cross-account ceiling');
 usage:=waitly_ai_usage(u);
 PERFORM pg_temp.release_assert(usage->>'pending'='reserved' AND (usage->'allowance'->>'remainingMicros')::bigint=400000,'private allowance');
 PERFORM pg_temp.release_assert(waitly_ai_usage(x)->>'pending' IS NULL,'other account pending not exposed');
 PERFORM pg_temp.release_assert(NOT(usage?'generation_id') AND NOT(usage?'owner_uid'),'no private identifiers');
 UPDATE waitly_ai_attempts SET created_at=now()-interval '2 days' WHERE owner_uid=u AND operation_id=a;
 PERFORM pg_temp.release_assert(waitly_begin_ai_attempt(x,b,100000)='global_limit','old unknown cost retains global hold');
 PERFORM pg_temp.release_assert(waitly_attach_ai_generation(u,a,gen)='attached','known receipt');
 UPDATE waitly_ai_release_settings SET enabled=false;
 PERFORM pg_temp.release_assert(waitly_finish_ai_attempt(u,a,gen,2000)='settled','settlement after lock');
 UPDATE waitly_ai_release_settings SET enabled=true;
 PERFORM pg_temp.release_assert(waitly_begin_ai_attempt(x,b,100000)='reserved','verified old reservation released');
 PERFORM pg_temp.release_assert(waitly_attach_ai_generation(x,b,gen2)='attached','new receipt');
 PERFORM pg_temp.release_assert(waitly_finish_ai_attempt(x,b,gen2,110000)='overrun','overrun retained');
 PERFORM pg_temp.release_assert(waitly_begin_ai_attempt(u,c,100000)='review_required','global overrun stop');
 PERFORM pg_temp.release_assert((waitly_ai_usage(x)->'allowance'->>'chargedMicros')::bigint=110000,'actual cost retained');
END $$;
ROLLBACK;
