// Provider-neutral daily aggregate protocol. No customer data or open-ended JSON.
export const connectLimits=Object.freeze({activeConnections:5,totalConnections:20,productsPerConnection:200,snapshotsPerConnection:18000,historyDays:90,bodyBytes:4096});
export const connectReleased=false;
const DAY=86400000;
export const validConnectId=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
export const validProductId=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v);
export const validEventId=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v);
export const validLabel=v=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=120&&!/[\u0000-\u001f\u007f]/.test(v);
export function completedThrough(now=Date.now()){if(!Number.isFinite(now))throw Error('Invalid clock');return new Date(Math.floor(now/DAY)*DAY-DAY).toISOString().slice(0,10)}
export function validateSnapshot(raw,now=Date.now()){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).sort().join(',')!=='complete,date,eventId,productId,productName,purchases,views')throw Error('Use only the documented aggregate fields.');
 if(!validEventId(raw.eventId)||!validProductId(raw.productId)||!validLabel(raw.productName)||raw.complete!==true)throw Error('Invalid event, product or coverage declaration.');
 const t=typeof raw.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.date)?Date.parse(raw.date+'T00:00:00Z'):NaN;
 const today=Math.floor(now/DAY)*DAY;
 if(!Number.isFinite(t)||!Number.isFinite(today)||new Date(t).toISOString().slice(0,10)!==raw.date||t>=today||t<today-connectLimits.historyDays*DAY)throw Error('Date must be a completed UTC day within the last 90 days.');
 if(![raw.views,raw.purchases].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000))throw Error('Counts must be integers from 0 to 1000000000.');
 return {eventId:raw.eventId,productId:raw.productId,productName:raw.productName,date:raw.date,complete:true,views:raw.views,purchases:raw.purchases};
}
