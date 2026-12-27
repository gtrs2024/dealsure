/**
 * Whether the app can send emails: from the account in .env, or from a real backend.
 * While it can't, everything about emails stays hidden. It returns by itself once emails are set up.
 */
export const emailsOn = Boolean(import.meta.env.VITE_API_URL) || __HAS_EMAIL_ACCOUNT__;
