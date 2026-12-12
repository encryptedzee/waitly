// Same-origin owner API only. Never accept an owner ID, a different host, or
// client-side plan assertions. Server authorization remains decisive.
const actions=Object.freeze({
 connect:Object.freeze(['list','create','revoke','products','report']),
 autopilot:Object.freeze(['list','create','pause','resume','cancel','read'])
});
export async function operationsRequest(service,body,options={}){
 if(!Object.hasOwn(actions,service)||!body||typeof body!=='object'||!actions[service].includes(body.action)||Object.hasOwn(body,'ownerUid')||Object.hasOwn(body,'owner_uid')||Object.hasOwn(body,'plan'))throw Error('Invalid management request.');
 const fetcher=options.fetcher||fetch;
 const response=await fetcher('/api/'+service,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:options.signal});
 let data;try{data=await response.json()}catch{throw Error('The management service did not return a valid response.')}
 if(!response.ok)throw Object.assign(Error(typeof data?.error==='string'?data.error:'The management request could not be completed.'),{status:response.status});
 return data;
}
export function managementSummary(connect,autopilot){
 const connections=connect?.connections,assignments=autopilot?.assignments,notices=autopilot?.notices;
 if(!Array.isArray(connections)||!Array.isArray(assignments)||!Array.isArray(notices))return null;
 return {activeConnections:connections.filter(x=>x.status==='active').length,activeResponsibilities:assignments.filter(x=>x.status==='active'&&x.connection_status==='active').length,pausedResponsibilities:assignments.filter(x=>x.status==='paused').length,unreadListedNotices:notices.filter(x=>!x.read_at).length};
}
export const noticeLabels=Object.freeze({data_gap:'Tracking coverage needs attention',no_views:'50 days without recorded views',low_conversion:'High interest, few purchases',purchases_up:'Purchases rising',purchases_down:'Purchases falling',insufficient_history:'Limited tracking history'});
