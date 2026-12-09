# Waitly (working name)

Outcome links: request something, share progress, and receive a recorded outcome.

Independent product: encryptedzee/waitly and Neon cool-recipe-10038478. No SUREPESA or Solomakert dependencies.

## Development preview
Node 22+. Run npm install, npm test, npm run build, npm run dev.
Configure DATABASE_URL (pooled Neon URL) and PREVIEW_KEY (random secret, at least 32 characters) in .env.local or the independent Vercel preview environment. Apply db/001_outcomes.sql only to the intended Waitly database. Never commit credentials.
Creation requires a preview key until individual creator authentication and quotas are available. Links are bearer capabilities, not verified identities. Management links should remain private. Do not use for confidential information. Local workspace history is browser-local, not an account dashboard.

Implemented: request/progress creation, separate hashed management and recipient tokens, transactional status history, deadline indicator and recorded completion. No email, FCM, payments, background follow-ups or multi-participant rules yet. Deadlines are evaluated when read. Before public launch: authentication, revocation, quotas, durable scheduler, delivery and security tests, privacy controls, subscription billing, accessibility and mobile QA.
