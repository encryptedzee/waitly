import test from 'node:test';import assert from 'node:assert/strict';
import {parsePrompt} from '../lib/composer.mjs';
import {reviseRulesDraft,reviewAssistantDraft,assistantPublishBody} from '../lib/assistant-draft.mjs';
import {publicationRequest,publicationReceipt,publicShares,matchesPublication} from '../lib/assistant-publication.mjs';
import {sealShares,openShares} from '../lib/share-vault.mjs';
import {assistantModelExecutionReleased} from '../lib/ai-policy.mjs';
const original=()=>parsePrompt('Create a customer feedback survey for 30 responses within 7 days.');
const deadline=()=>new Date(Date.now()+86400000*7).toISOString();
const op='11111111-1111-4111-8111-111111111111',uid='neon:assistant-test',key=Buffer.alloc(32,7).toString('base64url');
test('revisions are bounded and preserve unrelated details',()=>{
 const d=original(),r=reviseRulesDraft(d,'set target to 50');assert.equal(r.draft.target,50);assert.equal(r.durationChanged,false);assert.equal(r.draft.days,7);assert.equal(d.target,30);
 const q=reviseRulesDraft({...r.draft,relay:true},'add question: How was delivery?');assert.equal(q.draft.questions.length,d.questions.length+1);assert.equal(q.draft.relay,true);
 const t=reviseRulesDraft(q.draft,'set duration to 30 days');assert.equal(t.durationChanged,true);assert.equal(t.draft.days,30);assert.throws(()=>reviseRulesDraft(d,'set target to 201'));assert.throws(()=>reviseRulesDraft(d,'delete all products'));assert.throws(()=>reviseRulesDraft(q.draft,'add question: How was delivery?'));
});
test('publication requires an explicit approval and valid final draft',()=>{
 const review=reviewAssistantDraft(original(),deadline(),false),raw=assistantPublishBody(review,op);
 assert.equal(raw.approved,true);assert.equal(raw.action,'assistant_publish');assert.throws(()=>publicationRequest({...raw,approved:false},uid,key,false));assert.throws(()=>publicationRequest({...raw,owner_uid:'neon:other'},uid,key,false));assert.throws(()=>publicationRequest({...raw,deadline:'2000-01-01'},uid,key,false));
 assert.throws(()=>reviewAssistantDraft({...original(),questions:[]},deadline(),false));assert.throws(()=>assistantPublishBody(review,'bad'));
});
test('same operation is owner-bound and edited contents cannot replay',()=>{
 const review=reviewAssistantDraft(original(),deadline(),false),raw=assistantPublishBody(review,op),a=publicationRequest(raw,uid,key,false),b=publicationRequest(raw,uid,key,false);
 assert.equal(a.id,b.id);assert.equal(a.fingerprint,b.fingerprint);assert.notEqual(a.id,publicationRequest(raw,'neon:another',key,false).id);
 const c=publicationRequest({...raw,draft:{...raw.draft,title:'Edited'}},uid,key,false);assert.equal(a.id,c.id);assert.notEqual(a.fingerprint,c.fingerprint);
 const shares={guest:'synthetic',reusable:true},encrypted=sealShares(publicationReceipt(shares,a),key,uid,a.id),receipt=openShares(encrypted,key,uid,a.id);
 assert.ok(matchesPublication(receipt,b));assert.equal(matchesPublication(receipt,c),false);assert.deepEqual(publicShares(receipt),shares);
});
test('provider execution remains independently locked',()=>assert.equal(assistantModelExecutionReleased,false));
