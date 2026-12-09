# Waitly (working name)

Independent outcome management platform, built around shareable outcome links. GitHub encryptedzee/waitly; Neon cool-recipe-10038478. No SUREPESA or Solomakert dependencies.

## Private development preview
Node 22+. Run npm install, npm test, npm run build, npm run dev.
Apply db/001_outcomes.sql, db/002_group_followups.sql and db/003_creator_accounts.sql in order to the independent Waitly database only.

Environment values: see .env.example.
- DATABASE_URL: pooled Neon connection for Waitly.
- NEON_AUTH_BASE_URL: Waitly branch Managed Better Auth endpoint.
- NEON_AUTH_COOKIE_SECRET: independently generated random session signing secret (32+ characters).
- WAITLY_PREVIEW_ORIGIN: exact trusted HTTPS branch-preview origin (or localhost for local testing).
- WAITLY_PREVIEW_EMAILS: comma-separated invited, verified email addresses; missing allowlist fails closed. Neon registration alone grants no application access.
- WAITLY_LINK_KEY: stable independent random 32-byte key, unpadded base64url (43 characters). Generate securely in hosting; protect and back up the key; rotation requires ciphertext migration. AES-256-GCM encrypts share links and binds them to creator UID and outcome ID.
- CRON_SECRET: random secret at least 32 characters.

Never commit or share credentials. Configure secrets directly in hosting. Creator API verifies live Neon sessions (bypasses cookie cache), verified email and exact preview allowlist. Browser mutation requests require the trusted origin. Creator IDs are namespaced as neon:<id>; no automatic account migration from previous providers. Workspace is server-backed by UID, with latest 100 links displayed and aggregate counts. Account-owned outcomes cannot be managed using legacy bearer tokens. Existing unowned activities retain legacy access. Recipients require no account. Recipient links are bearer capabilities, not verified identities; do not use for confidential information.

Group requests support 2–20 uniquely named recipients; all must complete, any decline closes the group. Each member sees aggregate status and their own history plus creator events. Creator sees all responses. The follow-up endpoint GET /api/cron/follow-ups queues up to 100 events per invocation, deduplicates approaching/overdue events, cancels queued events on terminal status, and sends no notifications. No active schedule. No payment integration.

Before public launch: configure and test Neon Auth onboarding and account isolation, rate limits/quotas, link revocation, privacy/deletion controls, durable delivery, browser/mobile QA, commercial deployment and billing.

## Activity updates
Apply db/004_creator_notices.sql after the first three migrations. The authenticated /api/notices endpoint shows creator-owned in-app deadline and terminal-status updates; the database deduplicates events, records read status and catches up when the workspace is opened. Existing scheduled follow-up inserts also populate the in-app inbox. This does not send emails or push messages. No active scheduler or new paid services are enabled.

## Hosting portability and eventual billing
Current Vercel deployment is a non-commercial private preview only. Keep the Next.js application and Neon database independent of the hosting vendor. For commercial launch, use an appropriate plan or validate an alternative such as Cloudflare Workers, including runtime compatibility of Neon Auth SDK, Neon HTTP, encryption, request/CPU budgets and the scheduled route. Use a separate Cloudflare test deployment and preserve the Vercel preview until the full acceptance suite passes. A Pages static export alone does not run the existing API routes. Do not change public DNS or existing share-link hostnames without a verified migration/redirect strategy. Use a stable custom domain for public launch.

Billing is not active. Integrate the intended Twala provider only after obtaining its official API documentation, confirming supported recurring methods, merchant settlement, cancellation, webhook signatures and sandbox testing. Use hosted checkout; Waitly must not handle raw card details. Verify payment webhooks server-side, deduplicate provider event IDs and update subscription entitlements only after confirmed payment. Keep billing independent of deployment hosting; no assumed endpoints, prices, payment calls or live charges.

## Neon Auth and PWA preview
The application uses @neondatabase/auth Next.js integration with same-origin session cookies, email/password signup, verification via email OTP, resend, and password reset via OTP. Enable the OTP methods in Neon; a shared sender is for testing and email delivery must be verified. Only configured invitees can use creator APIs; recipient links remain unauthenticated. Do not promote to public production until account isolation, reset, session revocation, abuse protection and email delivery are tested. Firebase credentials are no longer required. The manifest and service worker provide a PWA foundation; no private response caching and no push subscriptions or delivery yet. Use the stable trusted branch-preview host to avoid splitting sessions and links between hosts. The health endpoint checks actual database connectivity and presence of the outcome table without exposing credentials.

## Device notifications and share channels
Apply db/005_push_devices.sql. Generate a single VAPID key pair using npx web-push generate-vapid-keys; configure WAITLY_VAPID_PUBLIC_KEY, WAITLY_VAPID_PRIVATE_KEY and WAITLY_VAPID_SUBJECT (a real mailto contact) in preview only. Keep private key secret and stable. Verified invited creators may opt in, disable and send a rate-limited test. Browser endpoints are restricted to known push provider hosts, payloads contain no titles, notes, identity or tokens. Device subscription endpoints are private. Logout unsubscribes the current browser. Test acceptance does not prove device display. Automatic outcome and deadline delivery still pending; no scheduler activated. Share options open WhatsApp, mail, Telegram, SMS or the device share sheet; the user selects recipients and sends. Do not share bearer links publicly. Preview protection still restricts external recipient access.

## Automatic creator alerts (gated preview)
Apply db/006_push_delivery.sql. /api/cron/follow-ups remains protected by CRON_SECRET (32+ characters). The route can claim up to eight new unread, still-relevant notices for successfully tested, explicitly opted-in creator devices. It records one attempt per notice/device and provider acceptance, not actual display. A failed or interrupted send is not retried automatically; the in-app notice remains. No recipient messaging, historical notification replay, titles, tokens or private notes in push payloads. VAPID key-pair and contact validation fail closed. Set WAITLY_AUTOMATIC_PUSH=true only after manual device testing and configuring a secure compatible scheduler; the scheduler is not installed or running. Do not schedule production while the app remains in private preview. The creator must separately enable automatic alerts on each tested device. Deadline reminders retain the existing 24-hour window.

## Protected main development and saved requests
Apply db/007_received_workspace.sql after 006. The stable development host is https://waitly-pi-six.vercel.app; configure exact trusted origin and Neon Auth for this host. Keep all deployments protected until public pilot security acceptance. Existing preview links remain valid while their deployment remains available. New creation accepts request mode only, legacy progress records retain their existing behavior. Saved recipient links are encrypted with the existing stable vault key, bound to the verified invited user and saved record ID, and revalidated on list/open. Remove only deletes the saved reference. A per-account soft limit of 100 saved links is enforced; concurrent insert quota hardening and link revocation are required before public use. Recipient sign-in and saving are optional; no claim of verified recipient identity. Templates with unsupported workflows are disabled. Device delivery and scheduler remain gated.

## Tracked projects
Apply db/008_tracked_projects.sql after 007 before deploying. New tracked projects support one recipient, equal-weight milestones, separate reported and accepted percentages, issue reports, correction requests, and explicit final acceptance. Existing requests remain compatible. Project state is server-backed, transitions are authorized and serialized by the outcome row, and the database rejects premature legacy completion. Dashboard action items include pending reviews, issues and final acceptance. Automated milestone delivery, evidence uploads, strict expiry, group tracked projects and deadline extensions are not enabled.
