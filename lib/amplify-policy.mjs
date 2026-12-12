import {validRelayCode} from './relay.mjs';
export const amplifyChannels=Object.freeze([['whatsapp','WhatsApp'],['email','Email'],['telegram','Telegram'],['sms','SMS'],['instagram','Instagram'],['facebook','Facebook'],['website','Website'],['other','Other']]);
export const amplifyChannelLimit=12;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
export function amplifyRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid Amplify request');
 const keys=(...x)=>Object.keys(b).sort().join(',')===['action',...x].sort().join(',');
 if(b.action==='list'&&keys())return b;
 if(!uuid(b.id))throw Error('Invalid collection');
 if(b.action==='report'&&keys('id'))return b;
 if(['share','disable'].includes(b.action)&&keys('id','channelId')&&validRelayCode(b.channelId))return b;
 if(b.action==='create'&&keys('id','label','kind')&&typeof b.label==='string'&&b.label===b.label.trim()&&b.label.length>=1&&b.label.length<=80&&!/[\u0000-\u001f\u007f]/.test(b.label)&&amplifyChannels.some(c=>c[0]===b.kind))return b;
 throw Error('Invalid Amplify request');
}
export function measuredResponseRate(visits,responses){
 if(![visits,responses].every(n=>Number.isSafeInteger(n)&&n>=0)||responses>visits)throw Error('Invalid engagement counts');
 return visits===0?null:Math.round(responses/visits*1000)/10;
}
