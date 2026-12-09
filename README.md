# Waitly (working name)

Independent outcome-link application. GitHub encryptedzee/waitly; Neon cool-recipe-10038478. No SUREPESA or Solomakert dependencies.

## Private development preview
Node 22+. Run npm install, npm test, npm run build, npm run dev.
Set DATABASE_URL (pooled Neon URL), PREVIEW_KEY and CRON_SECRET (independent random secrets, each >=32 characters) in .env.local or the intended preview environment. Apply db/001_outcomes.sql and db/002_group_followups.sql in order to the Waitly database only. Never commit credentials.

Creation requires a private preview key; individual sign-in, quotas and revocation remain launch gates. Workspace is browser-local, and shows checked statuses for the latest 30 saved links. Keep management tokens private. Recipients do not need an account; token holders are not verified identities.

Request and progress links preserve existing single-recipient behavior. Group requests support 2–20 uniquely named recipients, with separate response tokens. All must complete; any decline closes the group as declined. Recipients see aggregate completion and only their own response history plus creator events. The creator can see all responses.

The authenticated GET /api/cron/follow-ups endpoint queues at most 100 due events per invocation, deduplicates approaching/overdue events, cancels queued events on terminal status, and sends no notifications. No cron schedule is activated in this commit. Configure an independent scheduler and FCM/email delivery before enabling notifications. No payments yet.

Before public launch: sign-in, access revocation, abuse controls, durable notification delivery, consent/preferences, privacy controls, commercial deployment, billing, full browser/mobile and end-to-end QA.
