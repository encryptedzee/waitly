import test from 'node:test';
import assert from 'node:assert/strict';
import {creatorIdentity,requireSameOrigin,normalizeAuthEmail,applicationOriginForUrl,requireApplicationOrigin} from '../lib/auth-policy.mjs';
const user={id:'u1',email:'test@example.com',emailVerified:true};
test('any verified email can get its own provider-namespaced identity without invitation',()=>{assert.deepEqual(creatorIdentity(user),{uid:'neon:u1'});assert.deepEqual(creatorIdentity({...user,id:'u2',email:'new.user+test@example.org'},''),{uid:'neon:u2'});assert.deepEqual(creatorIdentity({...user,id:'u3',email:'person@example.net'},'unrelated@example.org'),{uid:'neon:u3'});for(const u of [null,{...user,emailVerified:false},{...user,emailVerified:'true'},{...user,email:null},{...user,email:'invalid'},{...user,id:''}])assert.throws(()=>creatorIdentity(u))});
test('email input is validated and normalized for the existing per-email rate limit, not an allowlist',()=>{for(const e of ['person@example.org','person+tag@different.example','  NAME@Example.NET  '])assert.equal(normalizeAuthEmail(e),e.trim().toLowerCase());for(const e of [undefined,null,{},'','user','@example.org','user@','a@@example.org','a b@example.org','a\u0000@example.org','a'.repeat(255)+'@example.org'])assert.equal(normalizeAuthEmail(e),null)});
test('creator mutations require exact trusted origin',()=>{const origin='https://waitly.example.com';const req=(o,site)=>({headers:new Headers({...(o?{origin:o}:{}),...(site?{'sec-fetch-site':site}:{})})});assert.doesNotThrow(()=>requireSameOrigin(req(origin,'same-origin'),origin));for(const [o,site] of [[null,null],['https://evil.example.com','cross-site'],[origin,'cross-site'],[origin+'.evil.test','same-site']])assert.throws(()=>requireSameOrigin(req(o,site),origin));assert.throws(()=>requireSameOrigin(req(origin),undefined))});

test('canonical production and legacy origins remain independently same-origin',()=>{
 const legacy='https://waitly-busy15.vercel.app',canonical='https://fultrail.xyz',env={VERCEL_ENV:'production',WAITLY_PREVIEW_ORIGIN:legacy,WAITLY_PUBLIC_ORIGIN:canonical};
 const req=(target,origin,site='same-origin',extra={})=>({url:target+'/api/account',headers:new Headers({...extra,...(origin?{origin}:{}),'sec-fetch-site':site})});
 for(const host of [legacy,canonical]){assert.equal(applicationOriginForUrl(host+'/api/health',env),host);assert.equal(requireApplicationOrigin(req(host,host),env),host)}
 for(const [target,origin,site] of [[canonical,legacy,'same-site'],[legacy,canonical,'same-site'],[canonical,canonical,'cross-site'],[canonical,null,'same-origin'],['https://evil.example',canonical,'same-origin'],[canonical,canonical+'.evil.example','same-origin'],['http://fultrail.xyz','http://fultrail.xyz','same-origin']])assert.throws(()=>requireApplicationOrigin(req(target,origin,site),env));
 assert.throws(()=>requireApplicationOrigin(req('https://evil.example',canonical,'same-origin',{'x-forwarded-host':'fultrail.xyz'}),env));
 assert.throws(()=>requireApplicationOrigin(req(canonical,canonical),{...env,VERCEL_ENV:'preview'}));
 assert.throws(()=>requireApplicationOrigin(req(canonical,canonical),{...env,WAITLY_PUBLIC_ORIGIN:canonical+'/'}));
 assert.equal(applicationOriginForUrl(canonical+'/api/health',{...env,VERCEL_ENV:undefined}),null);
});
