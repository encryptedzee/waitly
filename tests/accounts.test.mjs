import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {sealShares,openShares,allowedPreviewEmail,isOutcomeId} from '../lib/share-vault.mjs';
const key=randomBytes(32).toString('base64url');
test('share vault binds ciphertext to account and outcome',()=>{
 const secret={participants:[{name:'A',token:'private-response-token'}]};
 const value=sealShares(secret,key,'owner-a','activity-a');
 assert.ok(!value.includes('private-response-token'));
 assert.deepEqual(openShares(value,key,'owner-a','activity-a'),secret);
 assert.throws(()=>openShares(value,key,'owner-b','activity-a'));
 assert.throws(()=>openShares(value,key,'owner-a','activity-b'));
 assert.throws(()=>openShares(value,randomBytes(32).toString('base64url'),'owner-a','activity-a'));
 assert.notEqual(sealShares(secret,key,'owner-a','activity-a'),value);
});
test('vault rejects invalid key and tampering',()=>{
 assert.throws(()=>sealShares({},'not-a-key','u','a'));
 const value=sealShares({guest:'test'},key,'u','a');
 const parts=value.split('.');const bytes=Buffer.from(parts[3],'base64url');bytes[0]^=1;parts[3]=bytes.toString('base64url');
 assert.throws(()=>openShares(parts.join('.'),key,'u','a'));
});
test('preview creator allowlist is exact and fails closed',()=>{
 assert.ok(allowedPreviewEmail('A@example.com',' a@example.com, b@example.com '));
 assert.ok(!allowedPreviewEmail('other@example.com','a@example.com'));
 assert.ok(!allowedPreviewEmail('a@example.com',''));
 assert.ok(!allowedPreviewEmail('a@example.com',undefined));
});
test('management identifiers are validated',()=>{
 assert.ok(isOutcomeId('3018abcf-91ac-4abf-896e-3365f90aa924'));
 assert.ok(!isOutcomeId('anything else'));
 assert.ok(!isOutcomeId(undefined));
});
