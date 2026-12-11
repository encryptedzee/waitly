import test from 'node:test';import assert from 'node:assert/strict';
import {candidateLimits,checkCandidateAllowance,remainingCostEnvelope} from '../lib/commercial-policy.mjs';
import {resolveAccountAccess,freeAccess,releaseGates,mayUseBusinessMonitoring,mayUseConnections,mayUseAutopilot} from '../lib/access-policy.mjs';
const now=Date.parse('2026-12-11T12:00:00Z'),record={plan:'business',status:'active',valid_from:'2026-12-01T00:00:00Z',expires_at:'2027-01-01T00:00:00Z',verified_at:'2026-12-01T00:00:00Z',billing_reference:'synthetic'};
const gates={billing:true,organizations:true,connections:true,autopilot:true,businessMonitoring:true};
test('continuous business monitoring is never a Free or Pro entitlement',()=>{
 assert.equal(mayUseBusinessMonitoring(freeAccess(),gates),false);
 const pro=resolveAccountAccess({...record,plan:'pro'},gates,now);
 assert.equal(mayUseConnections(pro,gates),true);assert.equal(mayUseAutopilot(pro,gates),true);assert.equal(mayUseBusinessMonitoring(pro,gates),false);
 const b=resolveAccountAccess(record,gates,now);assert.equal(mayUseBusinessMonitoring(b,gates),true);
 assert.equal(mayUseBusinessMonitoring(b,releaseGates),false);
 assert.equal(mayUseBusinessMonitoring(resolveAccountAccess({...record,status:'revoked'},gates,now),gates),false);
 for(const key of ['billing','organizations','connections','autopilot','businessMonitoring']){const closed={...gates,[key]:false};assert.equal(mayUseBusinessMonitoring(resolveAccountAccess(record,closed,now),closed),false)}
});
test('candidate survey allowances are bounded and do not alter live pilot limits',()=>{
 assert.equal(candidateLimits('free').surveysPerMonth,2);assert.equal(candidateLimits('unknown').surveysPerMonth,2);
 assert.equal(checkCandidateAllowance('free','surveysPerMonth',1).allowed,true);assert.equal(checkCandidateAllowance('free','surveysPerMonth',2).allowed,false);
 assert.equal(checkCandidateAllowance('business','surveyResponsesPerMonth',4999,2).allowed,false);
 assert.throws(()=>checkCandidateAllowance('pro','fake',0));assert.throws(()=>checkCandidateAllowance('pro','surveysPerMonth',-1));assert.throws(()=>checkCandidateAllowance('pro','surveysPerMonth',0,0));
 assert.equal(freeAccess().limits.responsesPerCollection,200);
});
test('cost envelope reserves spending against net receipts, clamps at zero',()=>{
 assert.equal(remainingCostEnvelope({netReceiptMinor:900,marginBasisPoints:7000,committedMinor:120,reservedMinor:50}),100);
 assert.equal(remainingCostEnvelope({netReceiptMinor:900,marginBasisPoints:7000,committedMinor:300,reservedMinor:0}),0);
 assert.equal(remainingCostEnvelope({netReceiptMinor:1,marginBasisPoints:7000,committedMinor:0,reservedMinor:0}),0);
 assert.throws(()=>remainingCostEnvelope({netReceiptMinor:900,marginBasisPoints:11000,committedMinor:0,reservedMinor:0}));
});
