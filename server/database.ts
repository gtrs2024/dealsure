// One PostgreSQL database, in two places: built into the app on this computer, or hosted when DATABASE_URL is set.
// Every value goes in as a parameter ($1), never as part of the SQL text.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { sha256 } from './keys.ts';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<T[]>;
}
export interface Database extends Db {
  /** Saves everything inside it, or nothing. Inside it, use only the `db` it gives you. */
  transaction<T>(work: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

interface Place {
  databaseUrl?: string;
  dataFolder?: string;
  /** Gets the connections to a hosted database, for a host that has to look after them. */
  onPool?: (pool: Pool) => void;
}

export async function openDatabase({ databaseUrl, dataFolder, onPool }: Place): Promise<Database> {
  return databaseUrl ? openHosted(databaseUrl, onPool) : openBuiltIn(dataFolder);
}

async function openHosted(databaseUrl: string, onPool?: (pool: Pool) => void): Promise<Database> {
  const { default: pg } = await import('pg');
  const url = new URL(databaseUrl);
  // Always encrypted, and only to a server that proves who it is, whatever the address asks for.
  url.searchParams.delete('sslmode');
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
  // No other settings are sent while connecting: a pooled address, such as Neon's, refuses them.
  const pool = new pg.Pool({ connectionString: url.href, ssl: isLocal ? false : { rejectUnauthorized: true }, max: 10, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 15_000, query_timeout: 20_000 });
  onPool?.(pool);
  // A hosted database closes idle connections. The next request opens a new one.
  pool.on('error', (error) => console.error('Database connection lost:', error.message));
  await makeTables(pool).catch(async (error) => {
    await pool.end();
    throw error;
  });
  return {
    query: async <T>(sql: string, values?: unknown[]) => (await pool.query(sql, values)).rows as T[],
    async transaction(work) {
      const client = await pool.connect();
      let failure: Error | undefined;
      try {
        // The database itself gives up too, so a stuck change can't hold a deal for long.
        await client.query("BEGIN; SET LOCAL statement_timeout = '15s'");
        const result = await work({ query: async <T>(sql: string, values?: unknown[]) => (await client.query(sql, values)).rows as T[] });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch((lost: Error) => { failure = lost; });
        throw error;
      } finally {
        client.release(failure);
      }
    },
    close: () => pool.end(),
  };
}

/** Makes the tables on the first start, and again when schema.sql has changed. Every other start only takes one quick look. */
async function makeTables(pool: Pool) {
  const version = sha256(schema).toString('hex');
  const { rows } = await pool.query("SELECT obj_description(to_regclass('audit_log'), 'pg_class') AS version");
  if (rows[0].version === version) return;
  // Several copies of the app can start at the same moment, so they take turns.
  await pool.query(`BEGIN; SELECT pg_advisory_xact_lock(hashtext('schema')); ${schema}; COMMENT ON TABLE audit_log IS '${version}'; COMMIT;`);
}

/** Without a folder, the data only lives in memory. The tests use that. */
async function openBuiltIn(folder?: string): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite');
  const unlock = folder ? lockFolder(folder) : () => {};
  try {
    const pglite = await PGlite.create(folder ? join(folder, 'postgres') : 'memory://');
    await pglite.exec(schema);
    return {
      query: async <T>(sql: string, values?: unknown[]) => (await pglite.query<T>(sql, values)).rows,
      transaction: (work) => pglite.transaction((tx) => work({ query: async <T>(sql: string, values?: unknown[]) => (await tx.query<T>(sql, values)).rows })),
      async close() {
        await pglite.close();
        unlock();
      },
    };
  } catch (error) {
    unlock();
    throw error;
  }
}

/** Two programs writing to the same files would damage them, so the second one is refused. */
function lockFolder(folder: string) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, 'in-use');
  try {
    writeFileSync(file, String(process.pid), { flag: 'wx' });
  } catch {
    const owner = Number(readFileSync(file, 'utf8'));
    if (owner !== process.pid && isRunning(owner)) throw new Error(`The data in "${folder}" is in use by another copy of the app. Stop that one first.`);
    writeFileSync(file, String(process.pid));
  }
  return () => rmSync(file, { force: true });
}

function isRunning(processId: number) {
  try {
    return processId > 0 && process.kill(processId, 0);
  } catch (error) {
    return (error as { code?: string }).code === 'EPERM';
  }
}
