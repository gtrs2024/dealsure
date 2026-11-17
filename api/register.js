import { randomUUID } from 'node:crypto';
import { hashPassword, json, getBody, publicUser, setSessionCookie, sql, hashToken } from './_lib.js';
import { randomBytes } from 'node:crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  const { username, password, role } = getBody(req);
  const normalizedUsername = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(normalizedUsername)) {
    return json(res, 400, { error: 'Username must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return json(res, 400, { error: 'Password must be at least 8 characters.' });
  }
  if (role !== 'creator' && role !== 'brand') return json(res, 400, { error: 'Choose a valid account type.' });
  try {
    const passwordHash = await hashPassword(password);
    const id = randomUUID();
    const rows = await sql`
      INSERT INTO users (id, username, password_hash, role)
      VALUES (${id}, ${normalizedUsername}, ${passwordHash}, ${role})
      RETURNING id, username, role
    `;
    const token = randomBytes(32).toString('hex');
    await sql`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${hashToken(token)}, ${id}, NOW() + INTERVAL '30 days')`;
    setSessionCookie(res, token);
    return json(res, 201, { user: publicUser(rows[0]) });
  } catch (error) {
    if (error?.code === '23505') return json(res, 409, { error: 'That username is already registered.' });
    console.error('Registration failed', error);
    return json(res, 500, { error: 'Unable to create the account right now.' });
  }
}
