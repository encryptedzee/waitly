import test from 'node:test';
import assert from 'node:assert/strict';
import {rateKey,clientSubject,limitRequest,limitActor,rateLimiterReady,rateFailureReason} from '../lib/rate-limits.mjs';
const env={VERCEL:'1',WAITLY_LINK_KEY:Buffer.alloc(32,7).toString('base64url')};
const req=new Request('https://test.invalid',{headers:{'x-vercel-forwarded-for':'192.0.2.10','x-forwarded-for':'198.51.100.22'}});
test('keys are hashed, purpose separated, stable and do not contain identifiers',()=>{
 const a=rateKey('outcomes_ip','192.0.2.10',env);
 assert.match(a,/^[a-f0-9]{64}$/);assert.equal(a,rateKey('outcomes_ip','192.0.2.10',env));assert.notEqual(a,rateKey('files_ip','192.0.2.10',env));assert.notEqual(a,rateKey('outcomes_ip','192.0.2.11',env));assert.throws(()=>rateKey('test','x',{}));
});
test('only platform client header used; invalid or absent input gets a shared bucket',()=>{
 assert.equal(clientSubject(req,env),'192.0.2.10');assert.equal(clientSubject(req,{}),'shared');assert.equal(clientSubject(new Request('https://test.invalid',{headers:{'x-vercel-forwarded-for':'invalid, 192.0.2.10'}}),env),'shared');
});
test('rate guards fail closed and expose bounded retry intervals',async()=>{
 const good=async()=>[{allowed:true}],denied=async()=>[{allowed:false}];
 await limitRequest(good,req,'outcomes',env);await limitActor(good,'create','neon:synthetic',env);
 await assert.rejects(()=>limitRequest(denied,req,'outcomes',env),e=>e.status===429&&e.retryAfter===60);
 await assert.rejects(()=>limitActor(denied,'create','neon:synthetic',env),e=>e.status===429&&e.retryAfter===3600);
});

test('readiness checks the actual HMAC without a database call and fails closed',()=>{
 assert.equal(rateLimiterReady(env),true);assert.equal(rateLimiterReady({}),false);assert.equal(rateLimiterReady({WAITLY_LINK_KEY:'invalid'}),false);
 assert.throws(()=>rateKey('auth_email','synthetic',{}),e=>e.status===503&&rateFailureReason(e)==='key_missing_or_invalid');
});
test('rate database failures have a safe fixed reason and never bypass throttling',async()=>{
 const failing=async()=>{throw Error('synthetic sensitive provider details')};
 for(const run of [()=>limitRequest(failing,req,'auth',env),()=>limitActor(failing,'auth_email','synthetic@example.invalid',env)]){
  await assert.rejects(run,e=>e.status===503&&rateFailureReason(e)==='database_query_failed'&&!e.message.includes('synthetic'));
 }
 assert.equal(rateFailureReason({code:'synthetic-secret'}),'unclassified');
});
