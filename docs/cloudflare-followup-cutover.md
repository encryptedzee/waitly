# Fultrail Cloudflare follow-up scheduler

The existing /api/cron/follow-ups handler remains the only scanner and push-delivery entrypoint. The custom Worker delegates HTTP requests to OpenNext and, on the daily 09:00 UTC (12:00 EAT) trigger, invokes the same authenticated route. No new database schema, paid resource, or automatic push enablement is introduced.

Cloudflare defaults to no-op scheduled events. Do not enable two scanners against the shared production database. The legacy Vercel schedule remains the owner until explicit cutover.

## Verify and transfer ownership

1. Confirm the Cloudflare build from this revision succeeds and /api/health returns release fultrail-reminder-scheduler-v1, status ok, databaseReachable true. Retest login and the recipient workflow.
2. On Vercel production set WAITLY_FOLLOWUP_SCHEDULER=disabled and redeploy; check health followupSchedulerMode is disabled. This disables the existing authenticated follow-up route without touching business or payment jobs.
3. In Cloudflare set CRON_SECRET as a new random secret of at least 32 non-whitespace characters (e.g. locally generated openssl rand -hex 32). Never send it in chat. Keep WAITLY_PREVIEW_ORIGIN set to the verified worker origin.
4. Set WAITLY_FOLLOWUP_SCHEDULER=cloudflare in Cloudflare and deploy. Confirm cloudflareFollowupsReady=true, then verify a real scheduled event in Observability and an advanced lastFollowupScan timestamp. A readiness flag alone does not prove execution. Do not enable automatic push until VAPID and per-origin subscriptions are tested.
5. If cutover fails, set Cloudflare mode disabled and deploy before restoring Vercel mode legacy (or removing its mode variable) and redeploying. No changes to the existing keys or database are needed.

Use the real scheduled event to verify, not a public unauthenticated endpoint. No secrets, response content, or recipient identifiers are emitted by the Worker scheduler.
