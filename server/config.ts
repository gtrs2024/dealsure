// Reads the settings from .env, and refuses to start with unsafe ones.
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { emailAccount } from './email.ts';

export type Config = ReturnType<typeof readConfig>;

const isLocal = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);

export function readConfig(env: Record<string, string | undefined>) {
  const port = Number(env.PORT) || 3000;
  // Vercel tells the app its own address, so APP_URL is only needed there for a different one.
  const givenByVercel = env.VERCEL && env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  const appUrl = new URL(env.APP_URL || givenByVercel || `http://localhost:${port}`);
  const isPublic = Boolean(env.VERCEL) || !isLocal(appUrl.hostname);
  // Without HTTPS, anyone on the same network could read passwords and take over a login.
  if (isPublic && appUrl.protocol !== 'https:') throw new Error('APP_URL must start with https:// when it is a public address.');
  // A free host without a hosted database deletes its files at every restart.
  if (isPublic && !env.DATABASE_URL) throw new Error('Set DATABASE_URL to a hosted PostgreSQL database before going live.');
  const secret = env.APP_SECRET || (isPublic ? '' : createSecret());
  if (secret.length < 40) throw new Error('APP_SECRET must be at least 40 random characters. Make one with: openssl rand -base64 48');
  return {
    port,
    appUrl: appUrl.origin,
    isPublic,
    /** On this computer, only this computer can connect. A host has to let the internet in. */
    host: isPublic ? '0.0.0.0' : 'localhost',
    secret,
    databaseUrl: env.DATABASE_URL || undefined,
    dataFolder: env.DATA_FOLDER || 'data',
    /** How many proxies the host puts in front of the app. Only their word is taken for who is calling. */
    proxies: Number(env.PROXIES) || (env.VERCEL ? 1 : 0),
    email: emailAccount(env),
  };
}

/** The first start on this computer makes a secret and keeps it in .env, which git ignores. */
function createSecret() {
  const secret = randomBytes(48).toString('base64url');
  const line = `APP_SECRET=${secret}`;
  const current = readFileSync(existsSync('.env') ? '.env' : '.env.example', 'utf8');
  const emptyLine = /^APP_SECRET=\s*$/m;
  writeFileSync('.env', emptyLine.test(current) ? current.replace(emptyLine, `${line}\n`) : `${current}\n${line}\n`);
  // Only this computer's own user may read it.
  chmodSync('.env', 0o600);
  return secret;
}
