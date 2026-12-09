export function validateMilestones(value,participants=[]){
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length<1||value.length>20||participants.length)throw Error('Tracked projects require one recipient and 1 to 20 checklist items.');
 const titles=value.map(x=>typeof x==='string'?x.trim():'');
 if(titles.some(x=>!x||x.length>120)||new Set(titles.map(x=>x.toLowerCase())).size!==titles.length)throw Error('Use unique checklist items of 1 to 120 characters.');
 return titles;
}
export function milestoneProgress(items){const total=items.length,submitted=items.filter(x=>x.state==='submitted'||x.state==='accepted').length,accepted=items.filter(x=>x.state==='accepted').length;return {total,submitted,accepted,reportedPercent:total?Math.round(submitted/total*100):0,acceptedPercent:total?Math.round(accepted/total*100):0}}
export function trackingAction(body){const kind=body.kind,note=typeof body.note==='string'?body.note.trim():'',position=body.position??null;
 if(!['start','submit','accept','changes','issue_open','issue_resolve','finish'].includes(kind)||note.length>1000)throw Error('Invalid tracking update.');
 if(['submit','accept','changes'].includes(kind)&&(!Number.isInteger(position)||position<1||position>20))throw Error('Choose a valid milestone.');
 if(['changes','issue_open','issue_resolve'].includes(kind)&&!note)throw Error('Add an explanation.');
 return {kind,position:['submit','accept','changes'].includes(kind)?position:null,note};
}
