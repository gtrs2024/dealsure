// Accounts, sign-in and profiles.
import { randomUUID } from 'node:crypto';
import { finishedStatuses, hasDetails, noDetails, readNewAccount, readProfile } from '../shared/campaignRules.ts';
import type { NewAccount, Profile, ProfileChanges, Settings, User, UserRole } from '../shared/types.ts';
import { record } from './audit.ts';
import { clearLimit, DAY, HOUR, limit, MINUTE, Refusal, type Context } from './context.ts';
import type { Db } from './database.ts';
import { newToken, randomHex, sha256, type Keys } from './keys.ts';

export interface Account {
  id: string;
  role: UserRole;
  email: string;
  profile: Profile;
  settings: Settings;
}
type Private = Pick<Account, 'email' | 'profile' | 'settings'>;
type UserRow = { id: string; role: UserRole; sealed: Uint8Array };

/** A login ends after a week without use, and after a month in any case. */
export const sessionTime = { unused: 7 * DAY, total: 30 * DAY };

const sealedAs = (id: string) => `user:${id}`;
export const readAccount = (keys: Keys, { id, role, sealed }: UserRow): Account => ({ id, role, ...keys.openJson<Private>(sealed, sealedAs(id)) });
export const saveAccount = (db: Db, keys: Keys, { id, email, profile, settings }: Account) =>
  db.query('UPDATE users SET sealed = $2 WHERE id = $1', [id, keys.sealJson({ email, profile, settings }, sealedAs(id))]);

/** Reads the latest version and holds it, so two changes at once can't undo each other. */
async function holdAccount(db: Db, keys: Keys, id: string) {
  const [row] = await db.query<UserRow>('SELECT id, role, sealed FROM users WHERE id = $1 FOR UPDATE', [id]);
  if (!row) throw new Refusal(401, 'Sign in again.');
  return readAccount(keys, row);
}

export const isReady = ({ role, profile }: Account) => role === 'reviewer' || hasDetails(profile, role);
export const publicUser = (account: Account): User => ({ id: account.id, username: account.email, role: account.role, hasDetails: isReady(account) });

// ---------- Passwords ----------

// The most used passwords of 8 characters or more. Attackers try these first.
const commonPasswords = new Set(`password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword 12345678 123456789 1234567890 0123456789
  87654321 987654321 11111111 00000000 88888888 qwertyui qwertyuiop qwerty123 qwerty1234 1q2w3e4r 1q2w3e4r5t 1qaz2wsx q1w2e3r4 zaq12wsx asdfghjkl asdf1234 abcd1234
  abc12345 abcdefgh a1b2c3d4 iloveyou iloveyou1 sunshine princess football baseball superman batman123 welcome1 welcome123 admin123 admin1234 administrator letmein1 letmein123
  trustno1 whatever michelle jennifer computer internet samsung1 changeme changeme123 india123 india1234 krishna123 dealsure dealsure1 dealsure123`.split(/\s+/));

function checkNewPassword(password: string, email: string) {
  if (password.length < 8) throw new Refusal(400, 'Password must be at least 8 characters.');
  const plain = password.toLowerCase();
  if (commonPasswords.has(plain) || new Set(plain).size < 4 || plain === email || plain === email.split('@')[0]) {
    throw new Refusal(400, 'This password is too easy to guess. Choose another one.');
  }
}

// ---------- Signing up and in ----------

async function startSession(db: Db, userId: string, now: number) {
  const token = newToken();
  await db.query('INSERT INTO sessions (token_hash, user_id, used_at, expires_at) VALUES ($1, $2, $3, $4)', [sha256(token), userId, new Date(now), new Date(now + sessionTime.total)]);
  return token;
}

export async function createAccount({ db, keys, now }: Context, { role, email, name, password }: { role: UserRole; email: string; name: string; password: string }) {
  checkNewPassword(password, email);
  const passwordHash = await keys.hashPassword(password);
  const account: Account = {
    id: randomUUID(),
    role,
    email,
    profile: { name, handles: {}, details: { ...noDetails, email }, bio: '', description: '', code: `${role === 'creator' ? 'CR' : 'BR'}-${randomHex(3).toUpperCase()}` },
    settings: { emailNotifications: true },
  };
  const at = new Date(now());
  const { id, profile, settings } = account;
  return db.transaction(async (tx) => {
    // The database decides, so two sign-ups at the same moment can't both get the address.
    const created = await tx.query('INSERT INTO users (id, email_key, role, password_hash, sealed, created_at) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (email_key) DO NOTHING RETURNING id',
      [id, keys.lookup(email), role, passwordHash, keys.sealJson({ email, profile, settings }, sealedAs(id)), at]);
    if (created.length === 0) throw new Refusal(409, 'That email already has an account. Sign in instead.');
    await record(tx, keys, { at, actor: id, role, event: 'account.created' });
    return { account, token: await startSession(tx, id, at.getTime()) };
  });
}

export async function register(context: Context, given: NewAccount & { password: string }, ip: string) {
  // Nobody can choose the reviewer role here: readNewAccount only accepts the two sides of a deal.
  const checked = readNewAccount(given);
  if (!checked.ok) throw new Refusal(400, checked.error);
  await limit(context, `register:${ip}`, 20, HOUR);
  return createAccount(context, { role: given.role, email: checked.changes.details!.email, name: checked.changes.name!, password: given.password });
}

export async function signIn(context: Context, given: { email: string; password: string }, ip: string) {
  const { db, keys, now } = context;
  const email = given.email.trim().toLowerCase();
  // Three limits: guesses from one place, guesses at one account from one place, and guesses at one account from everywhere.
  const mine = `sign-in:${ip}:${email}`;
  await limit(context, `sign-in:${ip}`, 40, 15 * MINUTE);
  await limit(context, mine, 8, 15 * MINUTE);
  await limit(context, `sign-in:${email}`, 50, HOUR);

  const [row] = await db.query<UserRow & { password_hash: string }>('SELECT id, role, sealed, password_hash FROM users WHERE email_key = $1', [keys.lookup(email)]);
  const isRight = await keys.isPassword(given.password, row?.password_hash);
  const at = new Date(now());
  const place = keys.auditMac(ip).toString('hex').slice(0, 16);
  if (!isRight) {
    await db.transaction((tx) => record(tx, keys, { at, role: 'visitor', event: 'sign_in.failed', target: row?.id, detail: `from ${place}` }));
    // The same words for both, so nobody can find out here who has an account.
    throw new Refusal(401, 'Invalid email or password.');
  }
  await clearLimit(context, mine);
  return db.transaction(async (tx) => {
    await record(tx, keys, { at, actor: row.id, role: row.role, event: 'sign_in', detail: `from ${place}` });
    return { account: readAccount(keys, row), token: await startSession(tx, row.id, at.getTime()) };
  });
}

/** Finds who a login belongs to. */
export async function findAccount({ db, keys, now }: Context, token: string | undefined): Promise<Account | null> {
  if (!token) return null;
  const time = now();
  const [row] = await db.query<UserRow & { used_at: Date }>(
    'SELECT users.id, users.role, users.sealed, sessions.used_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = $1 AND expires_at > $2 AND used_at > $3',
    [sha256(token), new Date(time), new Date(time - sessionTime.unused)]);
  if (!row) return null;
  if (row.used_at.getTime() < time - 10 * MINUTE) await db.query('UPDATE sessions SET used_at = $2 WHERE token_hash = $1', [sha256(token), new Date(time)]);
  return readAccount(keys, row);
}

export async function signOut({ db, keys, now }: Context, token: string | undefined) {
  if (!token) return;
  await db.transaction(async (tx) => {
    const [ended] = await tx.query<{ user_id: string; role: UserRole }>('DELETE FROM sessions USING users WHERE users.id = sessions.user_id AND token_hash = $1 RETURNING sessions.user_id, users.role', [sha256(token)]);
    if (ended) await record(tx, keys, { at: new Date(now()), actor: ended.user_id, role: ended.role, event: 'sign_out' });
  });
}

/** Asks for the password again before something that can't be undone, in case someone else is at the keyboard. */
async function confirmPassword(context: Context, { id }: Account, password: string, error: string) {
  await limit(context, `confirm:${id}`, 8, 15 * MINUTE);
  const [row] = await context.db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [id]);
  if (!(await context.keys.isPassword(password, row?.password_hash))) throw new Refusal(400, error);
  await clearLimit(context, `confirm:${id}`);
}

export async function changePassword(context: Context, account: Account, token: string, { currentPassword, newPassword }: { currentPassword: string; newPassword: string }) {
  const { db, keys, now } = context;
  await confirmPassword(context, account, currentPassword, 'Current password is incorrect.');
  checkNewPassword(newPassword, account.email);
  const passwordHash = await keys.hashPassword(newPassword);
  await db.transaction(async (tx) => {
    await tx.query('UPDATE users SET password_hash = $2 WHERE id = $1', [account.id, passwordHash]);
    // Whoever else is signed in has to leave. That is often why someone changes a password.
    await tx.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [account.id, sha256(token)]);
    await record(tx, keys, { at: new Date(now()), actor: account.id, role: account.role, event: 'password.changed' });
  });
}

export async function deleteAccount(context: Context, account: Account, password: string) {
  const { db, keys, now } = context;
  await confirmPassword(context, account, password, 'Your password is incorrect.');
  await db.transaction(async (tx) => {
    await holdAccount(tx, keys, account.id);
    // Leaving mid-deal would strand the other side.
    const open = await tx.query('SELECT id FROM campaigns WHERE (brand_id = $1 OR creator_id = $1) AND NOT (status = ANY($2::text[])) LIMIT 1', [account.id, finishedStatuses]);
    if (open.length > 0) throw new Refusal(409, 'Finish or cancel your open campaigns before deleting your account.');
    await tx.query('DELETE FROM users WHERE id = $1', [account.id]);
    await record(tx, keys, { at: new Date(now()), actor: account.id, role: account.role, event: 'account.deleted' });
  });
}

// ---------- Profile and settings ----------

export async function saveProfile({ db, keys, now }: Context, { id, role }: Account, given: ProfileChanges) {
  const result = readProfile(given, role === 'brand' ? 'brand' : 'creator');
  if (!result.ok) throw new Refusal(400, result.error);
  return db.transaction(async (tx) => {
    const account = await holdAccount(tx, keys, id);
    Object.assign(account.profile, result.changes);
    await saveAccount(tx, keys, account);
    await record(tx, keys, { at: new Date(now()), actor: id, role, event: 'profile.changed', detail: Object.keys(result.changes).join(', ') });
    return account.profile;
  });
}

export async function saveSettings({ db, keys }: Context, { id }: Account, settings: Settings) {
  return db.transaction(async (tx) => {
    const account = await holdAccount(tx, keys, id);
    await saveAccount(tx, keys, { ...account, settings });
    return settings;
  });
}

/** Signing with new details updates the profile, so the next contract starts from them. */
export async function keepDetails(db: Db, keys: Keys, id: string, details: Profile['details']) {
  const account = await holdAccount(db, keys, id);
  account.profile.details = details;
  await saveAccount(db, keys, account);
}
