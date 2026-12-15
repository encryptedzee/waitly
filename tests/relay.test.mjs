import test from 'node:test';import assert from 'node:assert/strict';import {parseRecipientHash,relayUrl,validRelayCode} from '../lib/relay.mjs';import {surveyTemplates,initialQuestions,validateSurvey} from '../lib/surveys.mjs';
const token='a'.repeat(43),code='a0b1c2d3-e4f5-4123-8abc-abcdefabcdef';
test('recipient tokens remain independent of the referral code',()=>{assert.deepEqual(parseRecipientHash('#o='+token),{token,source:null});assert.deepEqual(parseRecipientHash('#o='+token+'&r='+code),{token,source:code});assert.equal(parseRecipientHash('#manage='+token),null);assert.equal(parseRecipientHash('#o='+token+'&r=bad'),null);assert.equal(validRelayCode(code),true);assert.equal(relayUrl('https://example.test',token,code),'https://example.test/#o='+token+'&r='+code);assert.throws(()=>relayUrl('https://example.test',token,'bad'))});
test('outreach is explicit and cannot apply to named collections',()=>{const q=initialQuestions('offer');assert.equal(validateSurvey({questions:q,target:20,relay:true}).outreach,false);assert.equal(validateSurvey({questions:q,target:20,relay:true,outreach:true}).outreach,true);assert.equal(validateSurvey({questions:q,target:20,relay:false,outreach:true}).outreach,false);assert.equal(validateSurvey({questions:q,target:20,relay:true,outreach:true},['A','B']).outreach,false);for(const type of ['offer','service','job','find_work','community']){assert.ok(surveyTemplates.has(type));assert.equal(validateSurvey({questions:initialQuestions(type),target:20}).questions.length,2)}});

test('explicit public Relay URLs support social crawlers without revealing recipient token',()=>{const origin='https://example.test',id='a1111111-b222-4333-8444-c55555555555';const url=relayUrl(origin,token,code,id);assert.equal(url,origin+'/v/'+id+'?r='+code);assert.equal(url.includes(token),false);assert.equal(relayUrl(origin,token,code,'invalid'),origin+'/#o='+token+'&r='+code);assert.throws(()=>relayUrl(origin,token,'bad',id))});

import {readFileSync} from 'node:fs';
import {requireApplicationOrigin} from '../lib/auth-policy.mjs';
test('Relay uses the same strict configured request-origin policy as creator endpoints',()=>{
 const route=readFileSync(new URL('../app/api/relay/route.js',import.meta.url),'utf8');
 assert.match(route,/requireApplicationOrigin\(req\)/);
 assert.doesNotMatch(route,/requireSameOrigin\(req,process\.env\.WAITLY_PREVIEW_ORIGIN\)/);
 const primary='https://fultrail.xyz',legacy='https://waitly-busy15.vercel.app',env={VERCEL_ENV:'production',WAITLY_PREVIEW_ORIGIN:legacy,WAITLY_PUBLIC_ORIGIN:primary};
 const req=(url,origin,site='same-origin')=>new Request(url+'/api/relay',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':site}});
 for(const url of [primary,legacy])assert.equal(requireApplicationOrigin(req(url,url),env),url);
 for(const r of [req(primary,legacy),req(legacy,primary),req(primary,'https://other.example'),req(primary,primary,'cross-site'),req('https://other.example',primary)])assert.throws(()=>requireApplicationOrigin(r,env));
 assert.throws(()=>requireApplicationOrigin(req(primary,primary),{...env,VERCEL_ENV:'preview'}));
});
