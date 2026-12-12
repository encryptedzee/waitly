\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.ai_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assistant meter assertion failed: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_ai_release_settings SET enabled=true,daily_cap_micros=1000000;
DO $$
DECLARE u text:='neon:ai-meter-test'; op uuid:=gen_random_uuid(); next_op uuid:=gen_random_uuid(); last_op uuid:=gen_random_uuid(); gen text:='gen_01ABCDEFGHIJKLMNOPQRSTUVWX'; second_gen text:='gen_02ABCDEFGHIJKLMNOPQRSTUVWX';
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'pro','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','ai-meter-synthetic');
 UPDATE waitly_commercial_settings SET paid_spend_enabled=false,paid_entitlements_enabled=false;
 PERFORM pg_temp.ai_assert(waitly_begin_ai_attempt(u,op,100000)='disabled','closed spend');
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true,paid_spend_enabled=true;
 PERFORM pg_temp.ai_assert(waitly_begin_ai_attempt(u,op,100000)='no_budget','explicit budget required');
 INSERT INTO waitly_spend_budgets(owner_uid,billing_reference,period_start,period_end,cap_micros)
 SELECT owner_uid,billing_reference,valid_from,expires_at,300000 FROM waitly_account_subscriptions WHERE owner_uid=u;
 PERFORM pg_temp.ai_assert(waitly_begin_ai_attempt(u,op,100000)='reserved','atomic reservation');
 PERFORM pg_temp.ai_assert(waitly_begin_ai_attempt(u,next_op,100000)='pending','unresolved blocks new calls');
 PERFORM pg_temp.ai_assert(waitly_finish_ai_attempt(u,op,gen,1000)='not_found','generation required');
 PERFORM pg_temp.ai_assert(waitly_attach_ai_generation('neon:other',op,gen)='not_found','owner isolation');
 PERFORM pg_temp.ai_assert(waitly_attach_ai_generation(u,op,gen)='attached','record generation');
 PERFORM pg_temp.ai_assert(waitly_attach_ai_generation(u,op,gen)='already_attached','idempotent attach');
 PERFORM pg_temp.ai_assert(waitly_attach_ai_generation(u,op,second_gen)='conflict','immutable receipt');
 PERFORM pg_temp.ai_assert(waitly_finish_ai_attempt(u,op,gen,3000)='settled','actual cost settlement');
 PERFORM pg_temp.ai_assert(waitly_finish_ai_attempt(u,op,gen,3000)='already_settled','no duplicate charge');
 PERFORM pg_temp.ai_assert(waitly_begin_ai_attempt(u,next_op,100000)='reserved','next call allowed after settlement');
 PERFORM pg_temp.ai_assert(waitly_attach_ai_generation(u,next_op,second_gen)='attached','next receipt');
 PERFORM pg_temp.ai_assert(waitly_finish_ai_attempt(u,next_op,second_gen,110000)='overrun','record overrun');
 PERFORM pg_temp.ai_assert(waitly_begin_ai_attempt(u,last_op,100000)='pending','overrun requires manual review');
 PERFORM pg_temp.ai_assert((SELECT charged_micros=113000 AND reserved_micros=0 FROM waitly_spend_budgets WHERE owner_uid=u),'ledger reflects actual provider costs');
END $$;
ROLLBACK;
