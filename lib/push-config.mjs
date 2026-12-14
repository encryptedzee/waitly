import {createECDH,timingSafeEqual} from 'node:crypto';
function bytes(value,n){if(typeof value!=='string')return null;const v=value.trim();if(!/^[A-Za-z0-9_-]+$/.test(v))return null;const b=Buffer.from(v,'base64url');return b.length===n&&b.toString('base64url')===v?b:null}
function validateVapid(env){
 const pub=bytes(env.WAITLY_VAPID_PUBLIC_KEY,65),priv=bytes(env.WAITLY_VAPID_PRIVATE_KEY,32);
 const subject=typeof env.WAITLY_VAPID_SUBJECT==='string'?env.WAITLY_VAPID_SUBJECT.trim():'';
 if(!pub||pub[0]!==4)return {issue:'VAPID_PUBLIC_KEY_INVALID'};
 if(!priv)return {issue:'VAPID_PRIVATE_KEY_INVALID'};
 if(!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject))return {issue:'VAPID_SUBJECT_INVALID'};
 try{const e=createECDH('prime256v1');e.setPrivateKey(priv);if(!timingSafeEqual(e.getPublicKey(),pub))return {issue:'VAPID_KEY_PAIR_MISMATCH'}}catch{return {issue:'VAPID_CRYPTO_VALIDATION_FAILED'}}
 return {issue:null,config:{publicKey:pub.toString('base64url'),privateKey:priv.toString('base64url'),subject}}
}
export function readVapid(env=process.env){return validateVapid(env).config||null}
export function vapidConfigIssue(env=process.env){return validateVapid(env).issue}
export function automaticPushEnabled(env=process.env){return env.WAITLY_AUTOMATIC_PUSH==='true'&&typeof env.CRON_SECRET==='string'&&env.CRON_SECRET.length>=32&&!!readVapid(env)}
