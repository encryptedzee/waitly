import test from 'node:test';
import assert from 'node:assert/strict';
import {allowed,token,digest,validToken,verifyKey,validateCreate} from '../lib/outcomes.mjs';
test('request permissions',()=>{assert.deepEqual(allowed('request','owner','pending'),['cancelled']);assert.deepEqual(allowed('request','guest','pending'),['in_progress','completed','declined']);});
test('progress guest is read only',()=>{assert.deepEqual(allowed('progress','guest','pending'),[]);assert.ok(allowed('progress','owner','pending').includes('completed'));});
test('terminal states are immutable',()=>{for(const s of ['completed','declined','cancelled'])assert.deepEqual(allowed('request','guest',s),[]);});
test('tokens and preview key',()=>{const a=token(),b=token();assert.ok(validToken(a));assert.notEqual(digest(a),digest(b));assert.ok(verifyKey(a,a));assert.ok(!verifyKey(b,a));});
test('validation',()=>{const now=Date.now();assert.equal(validateCreate({mode:'request',title:'  Test ',deadline:new Date(now+60000).toISOString()},now).title,'Test');assert.throws(()=>validateCreate({mode:'request',title:'x',deadline:new Date(now-1).toISOString()},now));});
