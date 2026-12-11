// Commercial candidates, not currently enforced pilot allowances.
// All counters must eventually be atomically reserved in the database by the
// authenticated owner or verified organization, not trusted client state.
export const proposedCommercialLimits=Object.freeze({
 free:Object.freeze({surveysPerMonth:2,surveyResponsesPerMonth:100}),
 pro:Object.freeze({surveysPerMonth:10,surveyResponsesPerMonth:1000}),
 business:Object.freeze({surveysPerMonth:50,surveyResponsesPerMonth:5000})
});
export function candidateLimits(plan){return proposedCommercialLimits[plan]||proposedCommercialLimits.free}
export function checkCandidateAllowance(plan,metric,used,requested=1){
 const limits=candidateLimits(plan),limit=Object.hasOwn(limits,metric)?limits[metric]:null;
 if(!Number.isSafeInteger(limit)||!Number.isSafeInteger(used)||used<0||!Number.isSafeInteger(requested)||requested<1)throw Error('Invalid allowance calculation');
 const remaining=Math.max(0,limit-used);
 return {limit,remaining,allowed:requested<=remaining};
}
// Net receipts and costs in integer minor units of one currency. Estimate
// the remaining direct-cost envelope; never use estimates as spending authority.
export function remainingCostEnvelope({netReceiptMinor,marginBasisPoints,committedMinor,reservedMinor}){
 for(const x of [netReceiptMinor,committedMinor,reservedMinor])if(!Number.isSafeInteger(x)||x<0)throw Error('Invalid cost amount');
 if(!Number.isInteger(marginBasisPoints)||marginBasisPoints<0||marginBasisPoints>10000)throw Error('Invalid margin');
 const envelope=BigInt(netReceiptMinor)*BigInt(10000-marginBasisPoints)/10000n;
 const left=envelope-BigInt(committedMinor)-BigInt(reservedMinor);
 return Number(left>0n?left:0n);
}
