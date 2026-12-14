// Launch offer in integer USD cents. No checkout or entitlement is granted here.
export const plusPricing=Object.freeze({currency:'USD',monthlyMinor:500,firstMonthMinor:500});
export function requiresPlusForPublication(survey,presentation){
 return Boolean(survey)&&(!presentation||['survey','feedback','poll'].includes(presentation.kind));
}
export function mayPublishResearch(access,now=Date.now()){
 return ['plus','business'].includes(access?.plan)&&access?.status==='active'&&access?.subscriptionStatus==='active'&&Number.isFinite(Date.parse(access.expiresAt))&&Number.isFinite(now)&&Date.parse(access.expiresAt)>now;
}
