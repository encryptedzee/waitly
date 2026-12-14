// The journey moves along an actual continuous curve; progress is not a filling bar.
export const campaignSteps=['Title','Introduction','Products','Closing date','Review','Share'];
export const requestSteps=['Title','Instructions','Details','Deadline','Review','Share'];
export const collectionOrder=kind=>['survey','feedback','poll'].includes(kind)?[0,1,3,2,4,5,6,7]:[0,1,2,3,4,5,6,7];
export const collectionSteps=kind=>{const labels=['Title','Introduction',kind==='offer'||kind==='affiliate'?'Products':['survey','feedback','poll'].includes(kind)?'Appearance':'Details','Questions','Audience','Preview','Publish','Share'];return collectionOrder(kind).map(i=>labels[i])};
export function adjacentCollectionPhase(kind,phase,delta){const order=collectionOrder(kind),i=order.indexOf(phase);if(i<0)throw Error('Invalid creation phase');return order[Math.max(0,Math.min(order.length-1,i+delta))]}
export function journeyPoints(count){
 if(!Number.isInteger(count)||count<2||count>10)throw Error('Invalid journey length');
 return Array.from({length:count},(_,i)=>({x:30+540*i/(count-1),y:i%2?42:52}));
}
export function journeySegments(count){const p=journeyPoints(count);return p.slice(0,-1).map((a,i)=>{const b=p[i+1],dx=b.x-a.x;return [a,{x:a.x+dx/3,y:a.y+(i%2?25:-25)},{x:b.x-dx/3,y:b.y+(i%2?-25:25)},b]})}
export function journeyPath(count){const s=journeySegments(count);return 'M '+s[0][0].x+' '+s[0][0].y+s.map(([,a,b,c])=>' C '+a.x+' '+a.y+', '+b.x+' '+b.y+', '+c.x+' '+c.y).join('')}
export function journeyPose(count,position){
 const s=journeySegments(count),p=Number.isFinite(position)?Math.max(0,Math.min(count-1,position)):0,i=Math.min(s.length-1,Math.floor(p)),t=p-i,u=1-t,[a,b,c,d]=s[i];
 const val=k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k];
 const derivative=k=>3*u*u*(b[k]-a[k])+6*u*t*(c[k]-b[k])+3*t*t*(d[k]-c[k]);
 return {x:val('x'),y:val('y'),angle:Math.atan2(derivative('y'),derivative('x'))*180/Math.PI};
}

// Only an explicit completion gesture advances a focused scene. Do not infer
// that the user finished from a pause in typing, focus loss or a timer.
export function sceneCompletionKey({key,tag,type,ctrl=false,meta=false,shift=false,alt=false,repeat=false,composing=false}){
 if(key!=='Enter'||repeat||composing||alt||shift)return false;
 if(tag==='TEXTAREA')return ctrl||meta;
 return tag==='INPUT'&&['text','search','email','url','tel','number','date','datetime-local','time'].includes(type)&&!ctrl&&!meta;
}

// Atmospheric framing follows the completed scene, never input or payment data.
export function journeyBeat(stage,count){return stage<=0?'arrival':stage>=count-2?'resolve':stage%2===0?'explore':'focus'}

// Each station is centered within an equal-height list row.
export function journeyRail(count,stage){
 if(!Number.isInteger(count)||count<2||count>10)throw Error('Invalid journey length');
 const index=Number.isFinite(stage)?Math.min(count-1,Math.max(0,Math.trunc(stage))):0;
 return {inset:50/count,position:100*(index+.5)/count};
}
