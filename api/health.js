import { json, sql } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  await sql`SELECT 1`;
  return json(res, 200, { ok: true, service: 'dealsure-api' });
}
