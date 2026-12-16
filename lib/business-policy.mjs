export const businessPricing=Object.freeze({currency:'USD',monthlyMinor:500});
export const businessEnabled=access=>access?.plan==='business'&&access?.status==='active'&&access?.subscriptionStatus==='active'&&Date.parse(access.expiresAt)>Date.now();
