export const billingReceiptImportReleased=false;
export const billingPricesMinor=Object.freeze({pro:900,business:2900});
export function billingBudgetMicros(plan,grossMinor,netMinor,otherCostMinor){
 if(!Object.hasOwn(billingPricesMinor,plan)||grossMinor!==billingPricesMinor[plan]||![netMinor,otherCostMinor].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=grossMinor))throw Error('Invalid verified receipt amounts.');
 return Math.max(0,Math.min(Math.floor(netMinor/5),Math.floor(netMinor*3/10)-otherCostMinor))*10000;
}
export function billingHistoryRecord(value){
 if(!Array.isArray(value)||value.length>24)throw Error('Billing history unavailable.');
 return value.map(x=>{
  if(!x||!Object.hasOwn(billingPricesMinor,x.plan)||x.amountMinor!==billingPricesMinor[x.plan]||x.currency!=='USD'||!['paid','queued','expired','reversed'].includes(x.status)||typeof x.renewalStopped!=='boolean'||!Number.isFinite(Date.parse(x.startsAt))||!Number.isFinite(Date.parse(x.endsAt))||Date.parse(x.endsAt)<=Date.parse(x.startsAt))throw Error('Billing history unavailable.');
  const {plan,amountMinor,currency,startsAt,endsAt,status,renewalStopped}=x;
  return {plan,amountMinor,currency,startsAt,endsAt,status,renewalStopped};
 });
}
