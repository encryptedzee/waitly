import {createECDH,timingSafeEqual} from 'node:crypto';
function bytes(value,n){if(typeof value!=='string')return null;const v=value.trim();if(!/^[A-Za-z0-9_-]+$/.test(v))return null;const b=Buffer.from(v,'base64url');return b.length===n&&b.toString('base64url')===v?b:null}
export function readVapid(env=process.env){
 const pub=bytes(env.WAITLY_VAPID_PUBLIC_KEY,65),priv=bytes(env.WAITLY_VAPID_PRIVATE_KEY,32),subject=env.WAITLY_VAPID_SUBJECT?.trim();
 if(!pub||!priv||!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject||''))return null;
 try{const e=createECDH('prime256v1');e.setPrivateKey(priv);if(!timingSafeEqual(e.getPublicKey(),pub))return null}catch{return null}
 return {publicKey:pub.toString('base64url'),privateKey:priv.toString('base64url'),subject}
}
export function automaticPushEnabled(env=process.env){return env.WAITLY_AUTOMATIC_PUSH==='true'&&typeof env.CRON_SECRET==='string'&&env.CRON_SECRET.length>=32&&!!readVapid(env)}
