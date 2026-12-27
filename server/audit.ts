// The record of who did what. It holds ids and events, never passwords, names or addresses.
import type { UserRole } from '../shared/types.ts';
import type { Db } from './database.ts';
import type { Keys } from './keys.ts';

export interface AuditEntry {
  at: Date;
  actor?: string;
  /** `visitor` is someone who isn't signed in, and `system` is the app itself. */
  role: UserRole | 'visitor' | 'system';
  event: string;
  target?: string;
  detail?: string;
}
type AuditRow = { seq: string | number; at: Date; actor: string | null; role: string; event: string; target: string | null; detail: string | null; mac: Uint8Array };

const macOf = (keys: Keys, previous: Uint8Array | undefined, seq: number, { at, actor, role, event, target, detail }: Omit<AuditRow, 'seq' | 'mac'>) =>
  keys.auditMac(Buffer.concat([previous ?? Buffer.alloc(32), Buffer.from(JSON.stringify([seq, at.toISOString(), actor, role, event, target, detail]))]));

/** Call it inside the transaction of the change itself, so neither can be saved without the other. */
export async function record(db: Db, keys: Keys, { at, actor, role, event, target, detail }: AuditEntry) {
  // One entry at a time, so every entry follows the one before it.
  await db.query("SELECT pg_advisory_xact_lock(hashtext('audit_log'))");
  const [last] = await db.query<AuditRow>('SELECT seq, mac FROM audit_log ORDER BY seq DESC LIMIT 1');
  const seq = Number(last?.seq ?? 0) + 1;
  const entry = { at, actor: actor ?? null, role, event, target: target ?? null, detail: detail ?? null };
  await db.query('INSERT INTO audit_log (seq, at, actor, role, event, target, detail, mac) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [seq, entry.at, entry.actor, entry.role, entry.event, entry.target, entry.detail, macOf(keys, last?.mac, seq, entry)]);
}

/** Checks the whole log. Returns the first entry that was changed, or that follows a removed one. */
export async function findAuditProblem(db: Db, keys: Keys): Promise<{ entries: number; brokenAt?: number }> {
  const rows = await db.query<AuditRow>('SELECT * FROM audit_log ORDER BY seq');
  let previous: Uint8Array | undefined;
  for (const [index, row] of rows.entries()) {
    const seq = index + 1;
    if (Number(row.seq) !== seq || !macOf(keys, previous, seq, row).equals(Buffer.from(row.mac))) return { entries: rows.length, brokenAt: seq };
    previous = row.mac;
  }
  return { entries: rows.length };
}
