// Launch offer in integer USD cents. No checkout or entitlement is granted here.
export const plusPricing=Object.freeze({currency:'USD',monthlyMinor:500,firstMonthMinor:298});
export function requiresPlusForPublication(survey,presentation){
 return Boolean(survey)&&(!presentation||['survey','feedback','poll'].includes(presentation.kind));
}
export function mayPublishResearch(access){
 return access?.plan==='plus'&&access?.status==='active'&&access?.subscriptionStatus==='active'&&Number.isFinite(Date.parse(access.expiresAt))&&Date.parse(access.expiresAt)>Date.now();
}
