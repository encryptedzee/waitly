import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
export const terminal = new Set(['completed','declined','cancelled']);
export const statuses = ['pending','in_progress','completed','declined','cancelled'];
export function token(){return randomBytes(32).toString('base64url')}
export function validToken(value){return typeof value==='string' && /^[A-Za-z0-9_-]{43}$/.test(value)}
export function digest(value){return createHash('sha256').update(value).digest('hex')}
export function verifyKey(value,secret){return typeof value==='string' && typeof secret==='string' && secret.length>=32 && timingSafeEqual(Buffer.from(digest(value)),Buffer.from(digest(secret)))}
export function validateCreate(body, now=Date.now()){
 const mode=body.mode, title=typeof body.title==='string'?body.title.trim():'', description=typeof body.description==='string'?body.description.trim():'';
 const deadline=typeof body.deadline==='string'?new Date(body.deadline):new Date(NaN);
 if(!['request','progress'].includes(mode)||!title||title.length>120||description.length>2000||!Number.isFinite(deadline.getTime())||deadline.getTime()<=now) throw new Error('Choose a valid mode, title and future deadline.');
 return {mode,title,description,deadline:deadline.toISOString()};
}
export function allowed(mode,role,current){
 if(terminal.has(current)) return [];
 if(role==='owner') return mode==='progress'?['in_progress','completed','cancelled'].filter(s=>s!==current):['cancelled'];
 if(role==='guest'&&mode==='request') return ['in_progress','completed','declined'].filter(s=>s!==current);
 return [];
}

export function validateParticipants(body,mode){
 const list=body.participants;
 if(list===undefined||(Array.isArray(list)&&list.length===0))return [];
 if(mode!=='request'||!Array.isArray(list)||list.length<2||list.length>20)throw new Error('Group requests require 2 to 20 participants.');
 const names=list.map(n=>typeof n==='string'?n.trim():'');
 if(names.some(n=>!n||n.length>80)||new Set(names.map(n=>n.toLowerCase())).size!==names.length)throw new Error('Use a unique name of up to 80 characters for each participant.');
 return names;
}
export function groupActions(parentStatus,memberStatus){
 return terminal.has(parentStatus)?[]:allowed('request','guest',memberStatus);
}
