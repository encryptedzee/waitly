import test from 'node:test';
import assert from 'node:assert/strict';
import {creatorIdentity,requireSameOrigin} from '../lib/auth-policy.mjs';
const user={id:'u1',email:'test@example.com',emailVerified:true};
test('only verified invited users get provider-namespaced identities',()=>{assert.deepEqual(creatorIdentity(user,'test@example.com'),{uid:'neon:u1'});for(const u of [null,{...user,emailVerified:false},{...user,emailVerified:'true'},{...user,email:'no@example.com'},{...user,id:''}])assert.throws(()=>creatorIdentity(u,'test@example.com'));assert.throws(()=>creatorIdentity(user,''))});
test('creator mutations require exact trusted origin',()=>{const origin='https://waitly.example.com';const req=(o,site)=>({headers:new Headers({...(o?{origin:o}:{}),...(site?{'sec-fetch-site':site}:{})})});assert.doesNotThrow(()=>requireSameOrigin(req(origin,'same-origin'),origin));for(const [o,site] of [[null,null],['https://evil.example.com','cross-site'],[origin,'cross-site'],[origin+'.evil.test','same-site']])assert.throws(()=>requireSameOrigin(req(o,site),origin));assert.throws(()=>requireSameOrigin(req(origin),undefined))});
