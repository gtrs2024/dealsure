// Jobs that only the owner can do, from the terminal. There is deliberately no web page for them.
//   npm run admin add-reviewer name@example.com    makes an account for a DealSure reviewer
//   npm run admin check                            looks for anything changed outside the app
//   npm run admin backup                           saves everything to an encrypted file
//   npm run admin restore backups/<file>           puts a backup into an empty database
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { contractFingerprint } from '../shared/contract.ts';
import { createAccount } from './accounts.ts';
import { findAuditProblem, record } from './audit.ts';
import { readDeal, type DealRow } from './campaigns.ts';
import { readConfig } from './config.ts';
import type { Context } from './context.ts';
import { openDatabase } from './database.ts';
import { createKeys, newToken } from './keys.ts';

/** Checks the audit log, that every deal still opens, and that signed contracts still match their fingerprint. */
export async function findProblems({ db, keys }: Context): Promise<string[]> {
  const problems: string[] = [];
  const { brokenAt } = await findAuditProblem(db, keys);
  if (brokenAt) problems.push(`The audit log was changed at entry ${brokenAt}.`);
  for (const row of await db.query<DealRow>('SELECT id, brand_id, creator_id, status, sealed FROM campaigns ORDER BY id')) {
    try {
      const deal = readDeal(keys, row);
      if (deal.agreement && await contractFingerprint(deal) !== deal.agreement.fingerprint) problems.push(`The contract of ${row.id} no longer matches its fingerprint.`);
    } catch {
      problems.push(`Campaign ${row.id} was changed outside the app.`);
    }
  }
  return problems;
}

// In this order, every row finds the rows it points to. Logins and limits are left out: people sign in again.
const tables = ['users', 'campaigns', 'images', 'audit_log'];
type Saved = Record<string, Record<string, unknown>[]>;
const isBytes = (value: unknown): value is Uint8Array => value instanceof Uint8Array;

export async function backUp({ db, keys, now }: Context): Promise<Buffer> {
  // One transaction, so the copy shows a single moment.
  const saved = await db.transaction(async (tx) => {
    await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    const all: Saved = {};
    for (const table of tables) {
      const rows = await tx.query(`SELECT * FROM ${table}`);
      all[table] = rows.map((row) => Object.fromEntries(Object.entries(row).map(([name, value]) => [name, isBytes(value) ? { bytes: Buffer.from(value).toString('base64') } : value])));
    }
    return all;
  });
  return keys.sealJson({ savedAt: new Date(now()), tables: saved }, 'backup');
}

export async function restore({ db, keys, now }: Context, file: Uint8Array) {
  let saved: Saved;
  try {
    saved = keys.openJson<{ tables: Saved }>(file, 'backup').tables;
  } catch {
    throw new Error("This backup doesn't open. Either it is damaged, or it was made with a different APP_SECRET.");
  }
  await db.transaction(async (tx) => {
    for (const table of tables) {
      if ((await tx.query(`SELECT 1 FROM ${table} LIMIT 1`)).length > 0) throw new Error('This database already has data. A backup only goes into an empty one, so nothing is overwritten.');
    }
    for (const table of tables) {
      const columns = await tx.query<{ column_name: string }>('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1', [table]);
      const known = new Set(columns.map((column) => column.column_name));
      for (const row of saved[table]) {
        const names = Object.keys(row);
        if (!names.every((name) => known.has(name))) throw new Error(`This backup doesn't fit this version of the app (${table}).`);
        const values = Object.values(row).map((value) => (value !== null && typeof value === 'object' && 'bytes' in value ? Buffer.from(String(value.bytes), 'base64') : value));
        const places = names.map((_name, index) => `$${index + 1}`);
        await tx.query(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${places.join(', ')})`, values);
      }
    }
    await record(tx, keys, { at: new Date(now()), role: 'system', event: 'backup.restored' });
  });
}

async function run([job, value]: string[]) {
  const config = readConfig(process.env);
  const context: Context = { db: await openDatabase(config), keys: createKeys(config.secret), now: Date.now, mailer: null };
  try {
    if (job === 'add-reviewer' && value?.includes('@')) {
      const password = newToken().slice(0, 20);
      await createAccount(context, { role: 'reviewer', email: value.trim().toLowerCase(), name: 'DealSure Review', password });
      console.log(`\n  Reviewer added: ${value}\n  Password: ${password}\n\n  This is the only time it is shown, so keep it in a password manager.\n`);
    } else if (job === 'check') {
      const problems = await findProblems(context);
      console.log(problems.length === 0 ? '\n  Everything is as the app saved it.\n' : `\n  ${problems.join('\n  ')}\n`);
      if (problems.length > 0) process.exitCode = 1;
    } else if (job === 'backup') {
      mkdirSync('backups', { recursive: true, mode: 0o700 });
      const file = `backups/${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.dealsure`;
      writeFileSync(file, await backUp(context), { mode: 0o600, flag: 'wx' });
      console.log(`\n  Saved to ${file}\n  It only opens with the APP_SECRET in .env, so keep a copy of that somewhere else.\n`);
    } else if (job === 'restore' && value) {
      await restore(context, readFileSync(value));
      console.log('\n  The backup is back in place.\n');
    } else {
      console.log('\n  Use one of these:\n  npm run admin add-reviewer name@example.com\n  npm run admin check\n  npm run admin backup\n  npm run admin restore backups/<file>\n');
    }
  } finally {
    await context.db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(`\n  ${error instanceof Error ? error.message : error}\n`);
    process.exitCode = 1;
  });
}
