import test from 'node:test';
import assert from 'node:assert/strict';
import {createECDH} from 'node:crypto';
import {readVapid,vapidConfigIssue,automaticPushEnabled} from '../lib/push-config.mjs';
function pair(){const e=createECDH('prime256v1');e.generateKeys();return {WAITLY_VAPID_PUBLIC_KEY:e.getPublicKey().toString('base64url'),WAITLY_VAPID_PRIVATE_KEY:Buffer.concat([Buffer.alloc(32-e.getPrivateKey().length),e.getPrivateKey()]).toString('base64url')}}
test('VAPID diagnostics distinguish malformed values, mismatched pairs and invalid crypto without exposing values',()=>{
 const e={...pair(),WAITLY_VAPID_SUBJECT:'mailto:support@example.test'};
 assert.equal(vapidConfigIssue(e),null);
 assert.ok(readVapid(e));
 assert.equal(vapidConfigIssue({...e,WAITLY_VAPID_PUBLIC_KEY:'Public Key: '+e.WAITLY_VAPID_PUBLIC_KEY}),'VAPID_PUBLIC_KEY_INVALID');
 assert.equal(vapidConfigIssue({...e,WAITLY_VAPID_PRIVATE_KEY:'invalid'}),'VAPID_PRIVATE_KEY_INVALID');
 assert.equal(vapidConfigIssue({...e,WAITLY_VAPID_SUBJECT:'support@example.test'}),'VAPID_SUBJECT_INVALID');
 assert.equal(vapidConfigIssue({...e,WAITLY_VAPID_PRIVATE_KEY:pair().WAITLY_VAPID_PRIVATE_KEY}),'VAPID_KEY_PAIR_MISMATCH');
 assert.equal(vapidConfigIssue({...e,WAITLY_VAPID_PRIVATE_KEY:Buffer.alloc(32).toString('base64url')}),'VAPID_CRYPTO_VALIDATION_FAILED');
 assert.equal(readVapid({...e,WAITLY_VAPID_SUBJECT:''}),null);
 assert.equal(automaticPushEnabled(e),false);
});
