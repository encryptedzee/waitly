\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.pay_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Payment test assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_payment_test_settings SET enabled=false;
DO $$
DECLARE u text:='neon:payment-test-owner'; x text:='neon:payment-test-other'; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); p text:='pri_'||repeat('a',26); t text:='txn_'||repeat('b',26); s text:='sub_'||repeat('c',26); e text:='evt_'||repeat('d',26); ts timestamptz:=now(); h text:=repeat('e',64);
BEGIN
 PERFORM pg_temp.pay_assert(waitly_payment_test_start(u,a,'pro',p)='disabled','closed default');
 UPDATE waitly_payment_test_settings SET enabled=true;
 PERFORM pg_temp.pay_assert(waitly_payment_test_start(u,a,'pro',p)='started','start');
 PERFORM pg_temp.pay_assert(waitly_payment_test_start(u,b,'business',p)='pending','duplicate pending');
 PERFORM pg_temp.pay_assert(NOT waitly_payment_test_attach(x,a,t),'owner bound');
 PERFORM pg_temp.pay_assert(waitly_payment_test_attach(u,a,t),'attach');
 PERFORM pg_temp.pay_assert(waitly_payment_test_event(e,t,'transaction.completed',h,ts)='recorded','signed notification signal');
 PERFORM pg_temp.pay_assert(waitly_payment_test_event(e,t,'transaction.completed',h,ts)='duplicate','dedup');
 PERFORM pg_temp.pay_assert(waitly_payment_test_event(e,t,'transaction.completed',repeat('f',64),ts)='conflict','conflicting replay');
 PERFORM pg_temp.pay_assert((SELECT status='ready' FROM waitly_payment_test_attempts WHERE id=a),'event is not proof');
 PERFORM pg_temp.pay_assert(waitly_payment_test_verify(x,a,t,'completed',s)='not_found','foreign read');
 PERFORM pg_temp.pay_assert(waitly_payment_test_verify(u,a,t,'paid',NULL)='pending','paid is not completed');
 PERFORM pg_temp.pay_assert(waitly_payment_test_verify(u,a,t,'completed',s)='verified','trusted sandbox verification');
 PERFORM pg_temp.pay_assert(waitly_payment_test_verify(u,a,t,'completed',s)='verified','idempotent');
 PERFORM pg_temp.pay_assert(NOT EXISTS(SELECT 1 FROM waitly_billing_periods WHERE owner_uid=u) AND NOT EXISTS(SELECT 1 FROM waitly_account_subscriptions WHERE owner_uid=u) AND NOT EXISTS(SELECT 1 FROM waitly_spend_budgets WHERE owner_uid=u),'sandbox never funds entitlements');
 PERFORM pg_temp.pay_assert(waitly_payment_test_start(u,b,'business',p)='started','next test');
 PERFORM pg_temp.pay_assert(waitly_payment_test_uncertain(u,b),'uncertain create');
 PERFORM pg_temp.pay_assert(waitly_payment_test_start(u,gen_random_uuid(),'pro',p)='pending','no blind retry');
END $$;
ROLLBACK;
