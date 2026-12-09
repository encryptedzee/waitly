import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
function key(raw){
 if(typeof raw!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(raw))throw new Error('Share vault not configured');
 const k=Buffer.from(raw,'base64url');if(k.length!==32||k.toString('base64url')!==raw)throw new Error('Invalid share vault key');return k;
}
const aad=(uid,id)=>Buffer.from(JSON.stringify([uid,id]));
export function sealShares(value,secret,uid,id){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(secret),iv);
 cipher.setAAD(aad(uid,id));
 const body=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),body.toString('base64url')].join('.');
}
export function openShares(value,secret,uid,id){
 if(typeof value!=='string')throw new Error('No encrypted share data');
 const [version,iv,tag,body,...rest]=value.split('.');
 if(version!=='v1'||!iv||!tag||!body||rest.length)throw new Error('Invalid share data');
 const decipher=createDecipheriv('aes-256-gcm',key(secret),Buffer.from(iv,'base64url'));
 decipher.setAAD(aad(uid,id));decipher.setAuthTag(Buffer.from(tag,'base64url'));
 return JSON.parse(Buffer.concat([decipher.update(Buffer.from(body,'base64url')),decipher.final()]).toString('utf8'));
}
export function allowedPreviewEmail(email,configured){
 return typeof email==='string'&&typeof configured==='string'&&configured.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}
export function isOutcomeId(id){return typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)}
