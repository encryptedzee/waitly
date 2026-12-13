import test from 'node:test';import assert from 'node:assert/strict';
import {billingBudgetMicros,billingHistoryRecord,billingReceiptImportReleased} from '../lib/billing-policy.mjs';
test('closed billing gate and conservative integer net-cost cap',()=>{assert.equal(billingReceiptImportReleased,false);assert.equal(billingBudgetMicros('pro',900,840,100),1520000);assert.equal(billingBudgetMicros('business',2900,2700,0),5400000);assert.equal(billingBudgetMicros('pro',900,840,300),0);assert.throws(()=>billingBudgetMicros('pro',1,1,0));assert.throws(()=>billingBudgetMicros('pro',900,901,0));assert.throws(()=>billingBudgetMicros('free',0,0,0));assert.throws(()=>billingBudgetMicros('pro',900,840,0.5))});
test('customer history projects only safe receipt fields and distinguishes empty from unavailable',()=>{assert.deepEqual(billingHistoryRecord([]),[]);assert.throws(()=>billingHistoryRecord(null));const r={plan:'pro',amountMinor:900,currency:'USD',startsAt:'2026-12-12T00:00:00Z',endsAt:'2027-01-12T00:00:00Z',status:'paid',renewalStopped:false};assert.deepEqual(billingHistoryRecord([{...r,owner_uid:'neon:other',evidence_ref:'private'}]),[r]);assert.throws(()=>billingHistoryRecord([{...r,amountMinor:0}]));assert.throws(()=>billingHistoryRecord([{...r,status:'pending'}]))});

test('Plus billing history reads both exact prices without enabling billing writes',()=>{
 const r={plan:'plus',amountMinor:298,currency:'USD',startsAt:'2026-12-12T00:00:00Z',endsAt:'2027-01-12T00:00:00Z',status:'paid',renewalStopped:false};
 assert.deepEqual(billingHistoryRecord([r,{...r,amountMinor:500}]),[r,{...r,amountMinor:500}]);
 for(const amountMinor of [0,297,299,499,501,900,2900,'298'])assert.throws(()=>billingHistoryRecord([{...r,amountMinor}]));
 assert.throws(()=>billingHistoryRecord([{...r,currency:'TZS'}]));
 assert.throws(()=>billingBudgetMicros('plus',298,298,0));
 assert.equal(billingReceiptImportReleased,false);
});
