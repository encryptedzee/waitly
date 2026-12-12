import {validConnectId} from './connect-payload.mjs';
import {validGaItem,gaReportDays} from './ga-policy.mjs';
export const nativeIntelligenceReleased=false;
export const nativeMappingLimit=20;
const productId=x=>typeof x==='string'&&/^gid:\/\/shopify\/Product\/[1-9][0-9]{0,24}$/.test(x);
export function mappingRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid mapping request');
 const keys=Object.keys(b).sort().join(',');
 if(b.action==='list'&&keys==='action')return b;
 if(['remove','report'].includes(b.action)&&keys==='action,id'&&validConnectId(b.id))return b;
 if(b.action==='create'&&keys==='action,confirmed,itemId,productId'&&b.confirmed===true&&productId(b.productId)&&validGaItem(b.itemId))return b;
 throw Error('Invalid mapping request');
}
const DAY=86400000;
const validCount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
export function summarizeNativeReport(r){
 if(!r||!Array.isArray(r.days)||r.days.length!==gaReportDays||!Array.isArray(r.quality)||r.monitoringEligible!==false)throw Error('Invalid Analytics report');
 const end=Date.parse(r.endDate+'T00:00:00Z');
 if(!Number.isFinite(end))throw Error('Invalid report day');
 let reportedDays=0;
 for(let i=0;i<r.days.length;i++){
  const d=r.days[i],expected=new Date(end-(gaReportDays-1-i)*DAY).toISOString().slice(0,10);
  if(d?.date!==expected||!['reported','limited','missing'].includes(d.status))throw Error('Invalid reporting sequence');
  if(d.status==='missing'){if(d.unitsViewed!==null||d.unitsPurchased!==null)throw Error('Missing data cannot have counts');}
  else{if(!validCount(d.unitsViewed)||!validCount(d.unitsPurchased))throw Error('Invalid reported quantities');reportedDays++}
 }
 const result={reportedDays,missingDays:gaReportDays-reportedDays,coverage:'unverified',monitoringEligible:false,recent:null,previous:null,findings:[]};
 const add=(kind,title,detail,recommendation)=>result.findings.push({kind,title,detail,recommendation});
 if(r.quality.length||r.days.some(d=>d.status==='limited')){
  add('quality','Report has provider limitations','Sampling, restrictions or another report-quality limitation is present. Numerical comparisons are withheld.','Review the Analytics property and report quality flags.');
  return result;
 }
 const sum=a=>a.every(d=>d.status==='reported')?a.reduce((t,d)=>({unitsViewed:t.unitsViewed+d.unitsViewed,unitsPurchased:t.unitsPurchased+d.unitsPurchased}),{unitsViewed:0,unitsPurchased:0}):null;
 result.recent=sum(r.days.slice(-7));result.previous=sum(r.days.slice(-14,-7));
 if(!result.recent)add('coverage_gap','Recent reporting days are missing','A seven-day comparison requires all seven returned rows. Missing days are not zero.','Check ecommerce tags, item mapping and report access.');
 else{
  const w=result.recent,p=result.previous;
  if(w.unitsViewed>=100&&w.unitsPurchased/w.unitsViewed<=0.01)add('reported_interest','High reported item views, few reported purchase units','The latest seven returned days contain '+w.unitsViewed+' viewed units and '+w.unitsPurchased+' purchased units. This is not a verified conversion rate.','Review the listing, delivery, pricing and tracking before making changes.');
  if(w.unitsViewed===0&&w.unitsPurchased===0)add('check_zero','Zero quantities reported','All seven returned rows have zero quantities, but tracking coverage remains unverified.','Validate instrumentation before concluding there is no activity.');
  if(p&&p.unitsPurchased>=10&&Math.abs(w.unitsPurchased-p.unitsPurchased)/p.unitsPurchased>=0.2){const pct=Math.round(Math.abs(w.unitsPurchased-p.unitsPurchased)/p.unitsPurchased*100);add('reported_trend','Reported purchase quantities changed',pct+'% '+(w.unitsPurchased>p.unitsPurchased?'increase':'decrease')+' versus the preceding seven returned days.','Check tracking consistency and other business conditions.');}
 }
 if(result.missingDays>0)add('historical_gaps','Incomplete reporting history',result.missingDays+' of 50 dates lack an item row. No inactivity conclusion is supported.','Confirm the item ID and collection coverage.');
 if(!result.findings.length)add('no_pattern','No additional pattern in returned counts','The current report did not match the provisional quantity-based rules. Tracking coverage is still unverified.','Continue reviewing the underlying data.');
 return result;
}
