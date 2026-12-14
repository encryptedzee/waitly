# Cloudflare authentication verification

This release adds a non-sensitive revision marker and rate-limiter HMAC readiness to /api/health, plus fixed diagnostic reasons to existing auth warnings. It does not rotate or recover encryption keys, change rate policies, bypass authentication, change the database, or activate payment processing.

Use the protected Worker only. Confirm the latest GitHub main revision is deployed, then check /api/health:
- release: cloudflare-auth-diagnostics-v1
- databaseReachable, authConfigured, authOriginMatchesRequest, linkVaultConfigured, rateLimitSchemaReady, rateLimiterReady: true.

If sign-in fails, inspect Workers Observability live logs for waitly-auth-failure and share only stage, status, category, reason and reference. A key_missing_or_invalid reason means the runtime key is missing or malformed; hmac_failed means the runtime HMAC operation failed; database_query_failed means the guarded rate-limiting SQL failed. Never log or share keys, credentials, request bodies, emails or cookies.

The new key chosen for Cloudflare is not compatible with the nine historical encrypted test activities. Preserve them and the original Vercel secret; do not delete rows or try to retrieve hidden secrets. Keep the Worker protected while testing; do not run both public hosts with different rate keys or create shared production links during migration. Before cutover, reconcile or isolate the legacy test activities, verify authenticated and recipient flows, storage, reminders, push and billing separately, and verify the registrar payment.
