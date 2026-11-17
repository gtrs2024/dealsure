import { randomBytes } from 'node:crypto';
import { getBody, hashToken, json, publicUser, setSessionCookie, sql, verifyPassword } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  const { username, password } = getBody(req);
  const normalizedUsername = String(username || '').trim().toLowerCase();
  if (!normalizedUsername || typeof password !== 'string') return json(res, 400, { error: 'Username and password are required.' });
  const rows = await sql`SELECT id, username, password_hash, role FROM users WHERE username = ${normalizedUsername} LIMIT 1`;
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) return json(res, 401, { error: 'Invalid username or password.' });
  const token = randomBytes(32).toString('hex');
  await sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${hashToken(token)}, ${user.id}, NOW() + INTERVAL '30 days')`;
  setSessionCookie(res, token);
  return json(res, 200, { user: publicUser(user) });
}
