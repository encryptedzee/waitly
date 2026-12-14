# Fultrail production integration checklist

Canonical domain target: https://fultrail.xyz (not yet an active application origin). Existing Vercel deployment and Neon data remain unchanged.

## Polar
Use the existing Fultrail Plus product in the intended production organization. Monthly USD 5.00; first eligible paid month USD 2.98 through a once-only USD 2.02 discount. Confirm product, organization, discount and pricing through the provider API before releasing. Do not distribute generic checkout links: authenticated server-created sessions must bind the verified creator to a provider customer and atomically reserve introductory pricing. Success redirects do not grant access. A neutral /payment/success page exists but does not verify or activate payments.

Proposed secret configuration (not consumed by an implemented checkout yet):
- POLAR_ACCESS_TOKEN (server secret, least-privilege)
- POLAR_PRODUCT_ID
- POLAR_DISCOUNT_ID
- POLAR_WEBHOOK_SECRET (server secret, generated only for this integration)
- POLAR_SUCCESS_URL (target https://fultrail.xyz/payment/success?checkout_id={CHECKOUT_ID})
- POLAR_ORGANIZATION_ID

Do not create a live webhook until its actual handler exists. The intended path is /api/polar/webhook; it is not implemented. Verify signed events, deduplicate, fetch canonical provider state, prove product, currency, amount, customer and paid period, handle refunds/revocations/renewals. See plus-billing-launch-contract.md. Separate provider-specific schema and access gate from legacy Paddle plans. Identity and payout eligibility must be confirmed by Polar. Never place credentials in GitHub or browser variables. No production billing activation or SQL migration is included here.

## Hosting
Prepare a separate Workers deployment without the purchased domain. Review Next.js 16 compatibility, lockfile, node compatibility, Neon Auth trusted origin, required build/runtime secrets, file storage (Vercel Blob), cron follow-up/business/payment-watch replacements and social image routes. Validate authenticated flows before changing the canonical origin or nameservers. Do not assume Free tier resource limits are sufficient. Preserve existing links, database and encryption keys. Domain ownership/payment verification with registrar remains outstanding; no domain cutover or paid traffic until resolved.
