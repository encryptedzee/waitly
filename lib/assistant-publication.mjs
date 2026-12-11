import {createHmac,createHash} from 'node:crypto';
import {reviewAssistantDraft,assistantPublishBody} from './assistant-draft.mjs';
// Operation identity belongs to the authenticated account. The existing
// encrypted share vault carries the private approval receipt; no new schema.
export function publicationRequest(raw,uid,secret,filesAvailable){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).sort().join(',')!=='action,approved,deadline,draft,operationId'||raw.action!=='assistant_publish'||raw.approved!==true)throw Error('Review and explicitly approve the draft.');
 if(typeof uid!=='string'||!uid.startsWith('neon:')||uid.length>125)throw Error('Invalid account.');
 if(typeof secret!=='string'||!(/^[A-Za-z0-9_-]{43}$/.test(secret)))throw Object.assign(Error('Publishing is unavailable.'),{status:503});
 const key=Buffer.from(secret,'base64url');if(key.length!==32||key.toString('base64url')!==secret)throw Object.assign(Error('Publishing is unavailable.'),{status:503});
 const review=reviewAssistantDraft(raw.draft,raw.deadline,filesAvailable),request=assistantPublishBody(review,raw.operationId);
 const bytes=createHmac('sha256',key).update(JSON.stringify(['waitly-assistant-publication-v1',uid,request.operationId.toLowerCase()])).digest().subarray(0,16);
 bytes[6]=(bytes[6]&15)|128;bytes[8]=(bytes[8]&63)|128;
 const h=bytes.toString('hex'),id=h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
 return {id,fingerprint:createHash('sha256').update(JSON.stringify(review.payload)).digest('hex'),payload:review.payload};
}
export function publicationReceipt(shares,publication){return publication?{...shares,assistantFingerprint:publication.fingerprint}:shares}
export function publicShares(value){if(!value||typeof value!=='object')return value;const {assistantFingerprint,...shares}=value;return shares}
export function matchesPublication(value,publication){return !!value&&typeof value.assistantFingerprint==='string'&&value.assistantFingerprint===publication.fingerprint}
