// What every part of the server shares, and how it says no.
import type { Database, Db } from './database.ts';
import type { Mailer } from './email.ts';
import type { Keys } from './keys.ts';

export interface Context {
  db: Database;
  keys: Keys;
  /** The time. The tests move it forward. */
  now: () => number;
  /** Null while no email account is set up. */
  mailer: Mailer | null;
  /** Asks a host that sleeps between requests to stay awake until this is done. */
  keepAwake?: (work: Promise<unknown>) => void;
}

/** A request that is turned down. The message is shown to the person, so it never holds internal details. */
export class Refusal extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const waitText = (ms: number) => (ms > 90_000 ? `${Math.ceil(ms / MINUTE)} minutes` : 'a minute');

/** Counts one use, and refuses it when there were too many. It is counted before the work starts, so many requests at once can't slip past. */
export async function limit({ db, keys, now }: Context, what: string, max: number, every: number) {
  const time = new Date(now());
  const [{ hits, resets_at }] = await db.query<{ hits: number; resets_at: Date }>(
    `INSERT INTO rate_limits (key, hits, resets_at) VALUES ($1, 1, $2)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN rate_limits.resets_at <= $3 THEN 1 ELSE rate_limits.hits + 1 END,
       resets_at = CASE WHEN rate_limits.resets_at <= $3 THEN $2 ELSE rate_limits.resets_at END
     RETURNING hits, resets_at`,
    [keys.lookup(`limit:${what}`), new Date(time.getTime() + every), time],
  );
  if (hits > max) throw new Refusal(429, `Too many attempts. Try again in ${waitText(resets_at.getTime() - time.getTime())}.`);
}

export const clearLimit = ({ db, keys }: Context, what: string) => db.query('DELETE FROM rate_limits WHERE key = $1', [keys.lookup(`limit:${what}`)]);

/** Clears what has run out. */
export async function cleanUp(db: Db, now: number) {
  await db.query('DELETE FROM rate_limits WHERE resets_at <= $1', [new Date(now)]);
  await db.query('DELETE FROM sessions WHERE expires_at <= $1', [new Date(now)]);
}
