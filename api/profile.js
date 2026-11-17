import { randomBytes } from 'node:crypto';
import { getBody, json, requireUser, sql } from './_lib.js';
function codeFor(user) { return `${user.role === 'creator' ? 'CR' : 'BR'}-${randomBytes(3).toString('hex').toUpperCase()}`; }
export default async function handler(req, res) {
  const user = await requireUser(req, res); if (!user) return;
  try {
    if (req.method === 'GET') {
      let rows = await sql`SELECT display_name,bio,description,profile_code FROM profiles WHERE user_id=${user.id}`;
      if (!rows[0]) { const code = codeFor(user); rows = await sql`INSERT INTO profiles(user_id,display_name,bio,description,profile_code) VALUES(${user.id},'', '', '', ${code}) RETURNING display_name,bio,description,profile_code`; }
      return json(res, 200, rows[0]);
    }
    if (req.method !== 'PUT') return json(res, 405, { error: 'Method not allowed' });
    const body = getBody(req); const name = String(body.name || '').trim().slice(0, 120); const bio = String(body.bio || '').trim().slice(0, 1000); const description = String(body.description || '').trim().slice(0, 1000);
    const rows = await sql`INSERT INTO profiles(user_id,display_name,bio,description,profile_code) VALUES(${user.id},${name},${user.role === 'creator' ? bio : ''},${user.role === 'brand' ? description : ''},${codeFor(user)}) ON CONFLICT(user_id) DO UPDATE SET display_name=${name},bio=${user.role === 'creator' ? bio : ''},description=${user.role === 'brand' ? description : ''},updated_at=NOW() RETURNING display_name,bio,description,profile_code`;
    return json(res, 200, rows[0]);
  } catch (error) { console.error('Profile failed', error); return json(res, 500, { error: 'Unable to save profile.' }); }
}
