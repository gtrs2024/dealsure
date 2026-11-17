import { randomBytes, randomUUID } from 'node:crypto';
import { getBody, json, mapCampaign, requireRole, requireUser, sql } from '../_lib.js';

const makeCode = () => `CMP-${randomBytes(3).toString('hex').toUpperCase()}`;
const makeHash = () => `0x${randomBytes(20).toString('hex')}`;
export default async function handler(req, res) {
  const user = await requireUser(req, res); if (!user) return;
  try {
    if (req.method === 'GET') {
      const rows = user.role === 'brand'
        ? await sql`SELECT * FROM campaigns WHERE brand_owner_id=${user.id} ORDER BY created_at DESC`
        : await sql`SELECT * FROM campaigns WHERE creator_owner_id=${user.id} OR status='waiting' ORDER BY created_at DESC`;
      return json(res, 200, rows.map(mapCampaign));
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
    if (!requireRole(user, 'brand')) return json(res, 403, { error: 'Only brands can create campaigns.' });
    const body = getBody(req);
    if (!body.name || !body.brandName || !body.deadline || !Array.isArray(body.platforms) || body.platforms.length === 0) return json(res, 400, { error: 'Campaign name, brand name, deadline, and at least one platform are required.' });
    const id = String(body.id || makeCode()).slice(0, 80);
    const activity = [{ id: randomUUID(), message: 'Campaign created', timestamp: new Date().toISOString() }];
    const rows = await sql`INSERT INTO campaigns (id,brand_owner_id,name,brand_name,deadline,platforms,deliverables,status,activity_log,contract_hash,fraud_risk) VALUES (${id},${user.id},${String(body.name).trim()},${String(body.brandName).trim()},${body.deadline},${JSON.stringify(body.platforms)},${JSON.stringify(body.deliverables || {})},'waiting',${JSON.stringify(activity)},${makeHash()},'Low') RETURNING *`;
    return json(res, 201, mapCampaign(rows[0]));
  } catch (error) { console.error('Campaign list/create failed', error); return json(res, 500, { error: 'Unable to load or create campaigns.' }); }
}
