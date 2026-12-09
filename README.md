# Waitly (working name)

Independent outcome-link application. GitHub encryptedzee/waitly; Neon cool-recipe-10038478. No SUREPESA or Solomakert dependencies.

## Private development preview
Node 22+. Run npm install, npm test, npm run build, npm run dev.
Apply db/001_outcomes.sql, db/002_group_followups.sql and db/003_creator_accounts.sql in order to the independent Waitly database only.

Environment values: see .env.example.
- DATABASE_URL: pooled Neon connection for Waitly.
- NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_APP_ID: independent Firebase web app client config. Enable Email/Password authentication and authorized domains.
- FIREBASE_PROJECT_ID and FIREBASE_SERVICE_ACCOUNT_JSON: same independent Firebase project and its server-only service-account credential configured directly in hosting.
- WAITLY_PREVIEW_EMAILS: comma-separated invited, verified email addresses; missing allowlist fails closed. Firebase registration alone grants no application access.
- WAITLY_LINK_KEY: stable independent random 32-byte key, unpadded base64url (43 characters). Generate securely in hosting; protect and back up the key; rotation requires ciphertext migration. AES-256-GCM encrypts share links and binds them to creator UID and outcome ID.
- CRON_SECRET: random secret at least 32 characters.

Never commit or share credentials. Configure secrets directly in hosting. Creator API verifies Firebase tokens, revocation, verified email and preview allowlist. Workspace is server-backed by UID, with latest 100 links displayed and aggregate counts. Account-owned outcomes cannot be managed using legacy bearer tokens. Existing unowned activities retain legacy access. Recipients require no account. Recipient links are bearer capabilities, not verified identities; do not use for confidential information.

Group requests support 2–20 uniquely named recipients; all must complete, any decline closes the group. Each member sees aggregate status and their own history plus creator events. Creator sees all responses. The follow-up endpoint GET /api/cron/follow-ups queues up to 100 events per invocation, deduplicates approaching/overdue events, cancels queued events on terminal status, and sends no notifications. No active schedule. No payment integration.

Before public launch: configure and test Firebase onboarding and account isolation, rate limits/quotas, link revocation, privacy/deletion controls, durable delivery, browser/mobile QA, commercial deployment and billing.

## Activity updates
Apply db/004_creator_notices.sql after the first three migrations. The authenticated /api/notices endpoint shows creator-owned in-app deadline and terminal-status updates; the database deduplicates events, records read status and catches up when the workspace is opened. Existing scheduled follow-up inserts also populate the in-app inbox. This does not send emails or push messages. No active scheduler or new paid services are enabled.

## Hosting portability and eventual billing
Current Vercel deployment is a non-commercial private preview only. Keep the Next.js application and Neon database independent of the hosting vendor. For commercial launch, use an appropriate plan or validate an alternative such as Cloudflare Workers, including runtime compatibility of Firebase Admin, Neon HTTP, encryption, request/CPU budgets and the scheduled route. Use a separate Cloudflare test deployment and preserve the Vercel preview until the full acceptance suite passes. A Pages static export alone does not run the existing API routes. Do not change public DNS or existing share-link hostnames without a verified migration/redirect strategy. Use a stable custom domain for public launch.

Billing is not active. Integrate the intended Twala provider only after obtaining its official API documentation, confirming supported recurring methods, merchant settlement, cancellation, webhook signatures and sandbox testing. Use hosted checkout; Waitly must not handle raw card details. Verify payment webhooks server-side, deduplicate provider event IDs and update subscription entitlements only after confirmed payment. Keep billing independent of deployment hosting; no assumed endpoints, prices, payment calls or live charges.
