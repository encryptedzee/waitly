// Keep provider execution disabled until cost reservation, hard caps and settlement are wired.
export const assistantModelExecutionReleased=false;
export function aiConfigured(env=process.env){return env.WAITLY_AI_ENABLED==='true'&&env.WAITLY_AI_MODEL==='google/gemini-3.5-flash-lite'&&Boolean(env.VERCEL_OIDC_TOKEN?.trim())}
