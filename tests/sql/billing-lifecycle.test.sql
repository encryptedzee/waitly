\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.bill_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Billing assertion: %',msg; END IF; END $$;
BEGIN;
-- Other disposable concurrency fixtures may leave their release settings open.
-- Test the closed billing gates from an explicit initial state.
UPDATE waitly_billing_settings SET receipt_import_enabled=false;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:bill-owner'; x text:='neon:bill-other'; y text:='neon:bill-expired'; old_owner text:='neon:bill-legacy';
 a timestamptz:=now()-interval '1 day'; b timestamptz; c timestamptz; prior timestamptz; e timestamptz; op uuid:=gen_random_uuid();
BEGIN
 b:=((a AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC';
 c:=((b AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC';
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:1','pro',900,840,100,a,b,'test:e1')='disabled','closed receipt gate');
 UPDATE waitly_billing_settings SET receipt_import_enabled=true;
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:1','pro',900,840,100,a,b,'test:e1')='disabled','closed commercial gate');
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true,paid_spend_enabled=true;
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:bad','pro',899,840,100,a,b,'test:bad')='invalid','price mismatch');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:1','pro',900,840,100,a,b,'test:e1')='activated','verified period');
 PERFORM pg_temp.bill_assert((SELECT plan='pro' AND status='active' AND billing_reference='billing:test:1' FROM waitly_account_subscriptions WHERE owner_uid=u),'projection');
 PERFORM pg_temp.bill_assert((SELECT cap_micros=1520000 FROM waitly_spend_budgets WHERE owner_uid=u AND billing_reference='billing:test:1'),'net budget');
 PERFORM pg_temp.bill_assert(waitly_reserve_spend(u,op,100000)='reserved','existing ledger');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:1','pro',900,840,100,a,b,'test:e1')='duplicate','same receipt retry');
 PERFORM pg_temp.bill_assert((SELECT reserved_micros=100000 FROM waitly_spend_budgets WHERE owner_uid=u AND billing_reference='billing:test:1'),'no budget reset');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(x,'test:1','pro',900,840,100,a,b,'test:e1')='conflict','cross-owner reference');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:overlap','business',2900,2700,0,a,b,'test:overlap')='overlap','no overlapping upgrade');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(u,'test:2','business',2900,2700,200,b,c,'test:e2')='queued','next-period plan change');
 PERFORM pg_temp.bill_assert(waitly_commercial_plan(u)='pro','no premature upgrade');
 PERFORM pg_temp.bill_assert(waitly_sync_billing(u)='current','idempotent synchronization');
 PERFORM pg_temp.bill_assert(jsonb_array_length(waitly_billing_history(x))=0,'private receipt history');
 PERFORM pg_temp.bill_assert(jsonb_array_length(waitly_billing_history(u))=2,'receipt history');
 PERFORM pg_temp.bill_assert(waitly_record_billing_event('test:1','test:stop','renewal_stopped')='renewal_stopped','record provider cancellation');
 PERFORM pg_temp.bill_assert(waitly_commercial_plan(u)='pro','cancellation preserves paid access');
 UPDATE waitly_billing_settings SET receipt_import_enabled=false;
 PERFORM pg_temp.bill_assert(waitly_record_billing_event('test:1','test:refund','refund')='reversed','refund blocks access even when imports disabled');
 PERFORM pg_temp.bill_assert(waitly_commercial_plan(u)='free','revoked entitlement');
 PERFORM pg_temp.bill_assert(waitly_record_billing_event('test:1','test:refund','refund')='duplicate','idempotent event');
 PERFORM pg_temp.bill_assert(waitly_settle_spend(u,op,2000)='settled','reversal retains actual incurred cost');
 PERFORM pg_temp.bill_assert((SELECT charged_micros=2000 AND reserved_micros=0 FROM waitly_spend_budgets WHERE owner_uid=u AND billing_reference='billing:test:1'),'cost preserved');
 PERFORM pg_temp.bill_assert((SELECT status='paid' FROM waitly_billing_periods WHERE reference='test:2'),'future paid period unchanged');
 UPDATE waitly_billing_settings SET receipt_import_enabled=true;
 -- Fixture of an expired paid period and a currently due renewal, imported
 -- beforehand. Synchronization must not mint a new budget or grant old access.
 e:=now()-interval '2 days';prior:=((e AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC';
 e:=((prior AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC';
 INSERT INTO waitly_billing_periods(reference,owner_uid,plan,gross_minor,net_minor,other_cost_minor,budget_micros,starts_at,ends_at,verified_at,evidence_ref)
 VALUES('test:old',y,'pro',900,900,0,1800000,prior,e,prior,'test:eold');
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference) VALUES(y,'pro','active',prior,e,prior,'billing:test:old');
 PERFORM pg_temp.bill_assert(waitly_commercial_plan(y)='free','expired period');
 PERFORM pg_temp.bill_assert(waitly_sync_billing(y)='no_current','no fabricated renewal');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(y,'test:new','business',2900,2700,200,e,((e AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC','test:enew')='activated','new verified period');
 PERFORM pg_temp.bill_assert(waitly_commercial_plan(y)='business','renewal access');
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference) VALUES(old_owner,'pro','active',a,b,a,'legacy:test');
 PERFORM pg_temp.bill_assert(waitly_record_billing_period(old_owner,'test:legacy','pro',900,840,100,a,b,'test:elegacy')='unmanaged','legacy subscription protected');
END $$;
ROLLBACK;
