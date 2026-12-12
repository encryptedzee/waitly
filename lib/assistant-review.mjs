// Model ranks a bounded set of evidence-derived review steps. Only the
// allowed step identifiers are accepted; no generated factual assertions.
export const reviewSteps=Object.freeze({
 tracking:{title:'Verify ecommerce tracking',detail:'Check item tagging, instrumentation and the correspondence between the store product and Analytics item.'},
 quality:{title:'Review report quality',detail:'Check provider thresholds, sampling, restrictions and property settings before comparing quantities.'},
 listing:{title:'Review the product listing',detail:'Inspect product descriptions, images, pricing and delivery options before deciding whether to change anything.'},
 compare:{title:'Investigate reported quantity changes',detail:'Compare the periods with stock, promotions, seasonality and tracking changes. Reported quantities are not verified orders.'},
 reconnect:{title:'Check source authorization',detail:'Review connection permissions, catalog freshness and mapping availability before retrieving another report.'},
 retry:{title:'Review retrieval status',detail:'Check provider availability and shared request limits. Use the next approved review or manually refresh when permitted.'},
 continue:{title:'Continue observing the product',detail:'Review the next available report before drawing a conclusion about underlying business activity.'}
});
const codes=new Set(['quality','coverage_gap','reported_interest','check_zero','reported_trend','historical_gaps','no_pattern','source_unavailable','request_failed','interrupted']);
const integer=(v,max)=>{if(v===null)return null;if(typeof v==='string'&&!/^(0|[1-9]\d*)$/.test(v))throw Error('Invalid evidence');const n=typeof v==='string'?Number(v):v;if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Invalid evidence');return n};
export function reviewEvidence(row){
 if(!row||!['completed','blocked','failed','abandoned'].includes(row.status)||!Array.isArray(row.kinds)||!row.kinds.length||row.kinds.length>10||row.kinds.some(k=>!codes.has(k))||new Set(row.kinds).size!==row.kinds.length)throw Error('Review evidence unavailable');
 const completed=row.status==='completed',reportedDays=integer(row.reported_days,50),weekViewed=integer(row.week_viewed,7000000000),weekPurchased=integer(row.week_purchased,7000000000);
 if(completed?reportedDays===null:reportedDays!==null||weekViewed!==null||weekPurchased!==null)throw Error('Invalid evidence');
 if((weekViewed===null)!==(weekPurchased===null)||weekViewed!==null&&reportedDays<7)throw Error('Invalid evidence');
 const kinds=[...row.kinds].sort(),allowed=new Set();
 for(const k of kinds){
  if(k==='quality')allowed.add('quality');
  if(['coverage_gap','check_zero','historical_gaps'].includes(k))allowed.add('tracking');
  if(k==='reported_interest')allowed.add('listing');
  if(k==='reported_trend')allowed.add('compare');
  if(k==='source_unavailable')allowed.add('reconnect');
  if(['request_failed','interrupted'].includes(k))allowed.add('retry');
 }
 if(completed)allowed.add('tracking');allowed.add('continue');
 // Nothing identifying the account, store, product or Analytics property.
 return {status:row.status,reportedDays,weekViewed,weekPurchased,kinds,coverage:'unverified',allowedSteps:[...allowed]};
}
export function reviewRequest(b){
 const validId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
 const day=b?.runDate,validDay=typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='action,consent,id,runDate'||b.action!=='review'||b.consent!==true||!validId(b.id)||!validDay)throw Error('Select a monitoring finding and approve aggregate AI processing.');
 return b;
}
export const reviewInstructions='Rank the most useful next review steps for the supplied aggregate monitoring evidence. Only use allowed step IDs. Tracking coverage is unverified. Missing data is not zero. Do not infer verified sales, conversion, inactivity or causation. If quality or coverage is limited, prioritize validating it. No external actions. Return the selected step identifiers only.';
export function reviewSchema(e){return {type:'object',additionalProperties:false,required:['steps'],properties:{steps:{type:'array',minItems:1,maxItems:Math.min(3,e.allowedSteps.length),items:{type:'string',enum:e.allowedSteps}}}}}
export function checkedReview(raw,e){
 if(!raw||Object.keys(raw).join(',')!=='steps'||!Array.isArray(raw.steps)||raw.steps.length<1||raw.steps.length>3||new Set(raw.steps).size!==raw.steps.length||raw.steps.some(k=>!e.allowedSteps.includes(k)))throw Error('Invalid Assistant review plan');
 // A provider limitation or missing coverage cannot be hidden by the model.
 const first=e.kinds.includes('quality')?'quality':e.kinds.some(k=>['coverage_gap','check_zero','historical_gaps'].includes(k))?'tracking':null;
 const ranked=first?[first,...raw.steps.filter(k=>k!==first)].slice(0,3):raw.steps;
 return ranked.map(k=>({id:k,...reviewSteps[k]}));
}
