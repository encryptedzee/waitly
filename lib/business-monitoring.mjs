// Provider-independent deterministic rules. No network, model calls, sends,
// persistent execution or connection credentials. A future ingestion worker
// must supply authorized, deduplicated, verified complete daily observations.
export const connectionCatalog=Object.freeze([
 {id:'shopify',name:'Shopify',scope:'Products, orders and available store events'},
 {id:'woocommerce',name:'WooCommerce',scope:'Products, orders and store events'},
 {id:'analytics',name:'Google Analytics',scope:'Instrumented website and product engagement'},
 {id:'meta',name:'Instagram / Facebook',scope:'Authorized professional-account insights'},
 {id:'sheets',name:'Google Sheets',scope:'Supplier lists and business records'},
 {id:'email',name:'Business email',scope:'Approved communication and follow-ups'},
 {id:'webhook',name:'Custom API / webhooks',scope:'Business-owned system events'}
].map(Object.freeze));
const DAY=86400000;
function dateValue(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;
 const time=Date.parse(value+'T00:00:00.000Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?time:NaN;
}
function validCount(v){return Number.isSafeInteger(v)&&v>=0}
function summarize(rows){
 return rows.reduce((a,r)=>({views:a.views+r.views,purchases:a.purchases+r.purchases}),{views:0,purchases:0});
}
export function evaluateProduct({connectionId,productId,productName,days,throughDate}){
 if(typeof connectionId!=='string'||!connectionId||typeof productId!=='string'||!productId||typeof productName!=='string'||!productName||!Array.isArray(days)||days.length>400)throw Error('Invalid product observation');
 const end=dateValue(throughDate);if(!Number.isFinite(end))throw Error('Invalid completed-through date');
 const byDay=new Map(),ambiguous=new Set();
 for(const row of days){
  const t=dateValue(row?.date);if(!Number.isFinite(t)||t>end)continue;
  if(byDay.has(t)){ambiguous.add(t);continue}
  byDay.set(t,row);
 }
 const series=[];
 for(let t=end;series.length<50;t-=DAY){
  const r=byDay.get(t);
  if(ambiguous.has(t)||!r||r.complete!==true||!validCount(r.views)||!validCount(r.purchases))break;
  series.push(r);
 }
 const result={connectionId,productId,productName,throughDate,verifiedDays:series.length,alerts:[]};
 const add=(kind,title,detail,recommendation)=>result.alerts.push({key:JSON.stringify([connectionId,productId,kind]),kind,title,detail,recommendation});
 if(series.length<7){
  add('data_gap','Tracking needs attention','Fewer than seven consecutive verified complete days are available. Inactivity cannot be inferred.','Verify tracking coverage and the authorized connection.');
  return result;
 }
 const week=summarize(series.slice(0,7));
 result.last7Days=week;
 if(series.length===50&&summarize(series).views===0&&summarize(series).purchases===0){
  add('no_views','50 days without recorded views','No views or purchases were recorded in 50 consecutive verified complete days.','Review visibility, tracking configuration and product demand before changing the listing.');
 }
 if(week.views>=100&&week.purchases/week.views<=0.01){
  add('low_conversion','High interest, few purchases',week.views+' recorded views and '+week.purchases+' purchases in seven complete days.','Investigate price, delivery and product information; consider a feedback collection.');
 }
 if(series.length>=14){
  const previous=summarize(series.slice(7,14));result.previous7Days=previous;
  if(previous.purchases>=10){
   const change=(week.purchases-previous.purchases)/previous.purchases;
   if(Math.abs(change)>=0.2){
    const percent=Math.round(Math.abs(change)*100);
    add(change>0?'purchases_up':'purchases_down',change>0?'Purchases rising':'Purchases falling',percent+'% '+(change>0?'increase':'decrease')+' against the previous seven complete days.','Review this product and compare relevant business conditions.');
   }
  }
 }
 if(series.length<50&&week.views===0&&week.purchases===0)add('insufficient_history','Limited tracking history','Only '+series.length+' consecutive verified days; a 50-day inactivity conclusion is not supported.','Continue collecting complete observations.');
 return result;
}
