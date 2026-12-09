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
