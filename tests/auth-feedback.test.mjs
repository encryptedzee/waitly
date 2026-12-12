import test from 'node:test';import assert from 'node:assert/strict';
import {authFailureCategory,friendlyAuthError,authErrorBody,configuredOriginMatchesUrl} from '../lib/auth-feedback.mjs';
const ref='123456abcdef';
test('invite, origin and unavailable errors remain distinct for SDK clients',()=>{
 for(const code of ['WAITLY_INVITE_REQUIRED','WAITLY_ORIGIN_REJECTED','WAITLY_AUTH_UNAVAILABLE','WAITLY_RATE_LIMITED']){
  const e=authErrorBody(code,ref);assert.equal(authFailureCategory(e),code);assert.match(friendlyAuthError(e),/Reference: 123456abcdef/);assert.equal(authFailureCategory({error:e}),code);
 }
 assert.notEqual(friendlyAuthError({code:'WAITLY_INVITE_REQUIRED'}),friendlyAuthError({code:'WAITLY_ORIGIN_REJECTED'}));
});
test('provider and legacy errors are classified without exposing raw payloads',()=>{
 assert.equal(authFailureCategory({code:'EMAIL_NOT_VERIFIED'}),'EMAIL_NOT_VERIFIED');
 assert.equal(authFailureCategory({message:'This account is not invited to the private preview',status:403}),'WAITLY_INVITE_REQUIRED');
 assert.equal(authFailureCategory({status:403}),'AUTH_FORBIDDEN');
 assert.equal(authFailureCategory({status:503}),'WAITLY_AUTH_UNAVAILABLE');
 assert.equal(authFailureCategory({status:429}),'WAITLY_RATE_LIMITED');
 assert.ok(!friendlyAuthError({message:'secret-test@example.com password=hidden',status:400}).includes('secret-test'));
 assert.ok(!friendlyAuthError({code:'UNTRUSTED_PROVIDER_CODE',reference:'private secret'}).includes('private secret'));
 assert.throws(()=>authErrorBody('constructor',ref));
});
test('health reports exact configured HTTPS origin without exposing settings',()=>{
 const origin='https://waitly-busy15.vercel.app';
 assert.equal(configuredOriginMatchesUrl(origin,origin+'/api/health'),true);
 for(const value of [undefined,'https://old.example.test',origin+'/',origin+'.evil.test','http://waitly-busy15.vercel.app'])assert.equal(configuredOriginMatchesUrl(value,origin+'/api/health'),false);
});
