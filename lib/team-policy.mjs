import {validConnectId,validLabel} from './connect-payload.mjs';
export const teamReleased=false;
export const inviteRoles=Object.freeze(['admin','member','viewer']);
export const teamActions=Object.freeze(['list','detail','create','invite','accept','remove','revoke_invite','task','status']);
export function teamRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b)||!teamActions.includes(b.action))throw Error('Invalid team request');
 const keys=(...x)=>Object.keys(b).sort().join(',')===['action',...x].sort().join(',');
 const team=()=>validConnectId(b.teamId);
 const uid=x=>typeof x==='string'&&x.startsWith('neon:')&&x.length>=6&&x.length<=125;
 const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
 const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 switch(b.action){
 case 'list':if(keys())return b;break;
 case 'detail':if(keys('teamId')&&team())return b;break;
 case 'create':if(keys('name','displayName')&&validLabel(b.name)&&validLabel(b.displayName))return b;break;
 case 'invite':if(keys('teamId','email','role')&&team()&&email(b.email)&&inviteRoles.includes(b.role))return b;break;
 case 'accept':if(keys('code','displayName')&&typeof b.code==='string'&&/^[A-Za-z0-9_-]{43}$/.test(b.code)&&validLabel(b.displayName))return b;break;
 case 'remove':if(keys('teamId','uid')&&team()&&uid(b.uid))return b;break;
 case 'revoke_invite':if(keys('teamId','id')&&team()&&validConnectId(b.id))return b;break;
 case 'task':if(keys('teamId','title','assignee','dueDate')&&team()&&validLabel(b.title)&&uid(b.assignee)&&day(b.dueDate))return b;break;
 case 'status':if(keys('teamId','id','status')&&team()&&validConnectId(b.id)&&['in_progress','completed','cancelled'].includes(b.status))return b;break;
 }
 throw Error('Invalid team request');
}
