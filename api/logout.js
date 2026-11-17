import { clearSessionCookie, getCookie, hashToken, json, sql } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  const token = getCookie(req, 'dealsure_session');
  if (token) await sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
  clearSessionCookie(res);
  return json(res, 200, { ok: true });
}
