// Native Google Analytics reporting is isolated from verified daily snapshots.
export const gaReleased=false;
export const gaScope='https://www.googleapis.com/auth/analytics.readonly';
export const gaReportDays=50;
export const validGaProperty=v=>typeof v==='string'&&/^[1-9][0-9]{0,19}$/.test(v);
export const validGaItem=v=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=100&&!/[\u0000-\u001f\u007f]/.test(v)&&!['(not set)','(other)'].includes(v);
export function gaRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid Analytics request');
 const keys=Object.keys(b).sort().join(',');
 if(['list','disconnect'].includes(b.action)&&keys==='action')return b;
 if(b.action==='start'&&keys==='action,propertyId'&&validGaProperty(b.propertyId))return b;
 if(b.action==='report'&&keys==='action,itemId'&&validGaItem(b.itemId))return b;
 throw Error('Invalid Analytics request');
}
const DAY=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
export function gaWindow(timeZone,now=Date.now()){
 if(typeof timeZone!=='string'||!timeZone||timeZone.length>100||!Number.isFinite(now))throw Error('Invalid reporting timezone');
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 const local=Date.parse(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z');
 if(!Number.isFinite(local))throw Error('Invalid local reporting day');
 const end=local-3*DAY,start=end-(gaReportDays-1)*DAY;
 return {startDate:iso(start),endDate:iso(end),dates:Array.from({length:gaReportDays},(_,i)=>iso(start+i*DAY))};
}
export function gaReportBody(itemId,window){
 if(!validGaItem(itemId)||!Array.isArray(window?.dates)||window.dates.length!==gaReportDays)throw Error('Invalid item report');
 return {dimensions:[{name:'date'},{name:'itemId'}],metrics:[{name:'itemsViewed'},{name:'itemsPurchased'}],dateRanges:[{startDate:window.startDate,endDate:window.endDate}],dimensionFilter:{filter:{fieldName:'itemId',stringFilter:{matchType:'EXACT',value:itemId,caseSensitive:true}}},keepEmptyRows:true,limit:'51',returnPropertyQuota:false};
}
export function gaReportResult(raw,itemId,window,timeZone){
 if(!raw||!validGaItem(itemId)||!Array.isArray(window?.dates)||window.dates.length!==gaReportDays||raw.dimensionHeaders?.map(h=>h.name).join(',')!=='date,itemId'||raw.metricHeaders?.map(h=>h.name).join(',')!=='itemsViewed,itemsPurchased')throw Error('Unexpected Analytics report schema');
 const rows=raw.rows===undefined?[]:raw.rows,count=raw.rowCount===undefined?0:raw.rowCount;
 if(!Array.isArray(rows)||!Number.isSafeInteger(count)||count!==rows.length||count>gaReportDays)throw Error('Incomplete or invalid Analytics report');
 const m=raw.metadata,quality=[];
 if(!m||m.timeZone!==timeZone)quality.push('timezone_unconfirmed');
 if(m?.dataLossFromOtherRow===true)quality.push('other_row_loss');
 if(m?.subjectToThresholding===true)quality.push('thresholding');
 if(m?.samplingMetadatas?.length)quality.push('sampling');
 if(m?.dataTruncationReasons?.length)quality.push('truncation');
 if(m?.schemaRestrictionResponse?.activeMetricRestrictions?.length)quality.push('restricted_metrics');
 if(m?.emptyReason)quality.push('provider_empty_reason');
 const byDate=new Map(),allowed=new Set(window.dates);
 const metric=x=>{if(typeof x!=='string'||!/^(0|[1-9][0-9]{0,9})$/.test(x)||Number(x)>1000000000)throw Error('Invalid item count');return Number(x)};
 for(const r of rows){
  const d=r.dimensionValues,v=r.metricValues;
  if(!Array.isArray(d)||d.length!==2||!Array.isArray(v)||v.length!==2||d[1]?.value!==itemId||!/^\d{8}$/.test(d[0]?.value||''))throw Error('Unexpected Analytics item row');
  const s=d[0].value,date=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);
  if(!allowed.has(date)||byDate.has(date))throw Error('Unexpected or duplicate reporting day');
  byDate.set(date,{date,unitsViewed:metric(v[0]?.value),unitsPurchased:metric(v[1]?.value),status:quality.length?'limited':'reported'});
 }
 // Even a returned zero is not independent proof that ecommerce tracking ran.
 // Never fill absent rows with zeros or declare monitoring coverage complete.
 const days=window.dates.map(date=>byDate.get(date)||{date,unitsViewed:null,unitsPurchased:null,status:'missing'});
 return {itemId,timeZone,startDate:window.startDate,endDate:window.endDate,days,quality,reportedDays:rows.length,missingDays:gaReportDays-rows.length,monitoringEligible:false};
}
