import {createHmac,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {sealShares,openShares} from './share-vault.mjs';
import {validConnectId} from './connect-payload.mjs';
function key(v){if(typeof v!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(v))throw Error('Invalid connection key');const b=Buffer.from(v,'base64url');if(b.length!==32||b.toString('base64url')!==v)throw Error('Invalid connection key');return b}
export function connectionVaultReady(env=process.env){try{key(env.WAITLY_CONNECT_KEY);return env.WAITLY_CONNECT_KEY!==env.WAITLY_LINK_KEY}catch{return false}}
export function makeConnectionSecret(){return randomBytes(32).toString('base64url')}
export function sealConnectionSecret(secret,vault,uid,id){key(secret);key(vault);return sealShares({secret},vault,'connect:'+uid,id)}
export function openConnectionSecret(ciphertext,vault,uid,id){const {secret}=openShares(ciphertext,vault,'connect:'+uid,id);key(secret);return secret}
export function signSnapshot(secret,id,timestamp,body){
 if(!validConnectId(id)||typeof timestamp!=='string'||!/^\d{10}$/.test(timestamp)||!Buffer.isBuffer(body))throw Error('Invalid signing input');
 return createHmac('sha256',key(secret)).update('waitly-v1\n'+id+'\n'+timestamp+'\n').update(body).digest('hex');
}
export function verifySnapshotSignature(secret,id,timestamp,signature,body,now=Date.now()){
 if(typeof timestamp!=='string'||!/^\d{10}$/.test(timestamp)||typeof signature!=='string'||!/^v1=[a-f0-9]{64}$/.test(signature)||!Number.isFinite(now)||Math.abs(Number(timestamp)-Math.floor(now/1000))>300)return false;
 try{return timingSafeEqual(Buffer.from(signature.slice(3),'hex'),Buffer.from(signSnapshot(secret,id,timestamp,body),'hex'))}catch{return false}
}
export const snapshotDigest=body=>createHash('sha256').update(body).digest('hex');
export async function readBoundedBody(req,limit){
 if(!req.body)throw Object.assign(Error('Body required'),{status:400});
 const reader=req.body.getReader(),parts=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw Object.assign(Error('Request too large'),{status:413})}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return Buffer.concat(parts,n);
}
export function parseJSONBytes(body){return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body))}
