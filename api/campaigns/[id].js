import { randomUUID } from 'node:crypto';
import { getBody, json, mapCampaign, requireUser, sql } from '../_lib.js';

const creatorJoinStates = new Set(['accepted', 'declined']);
const allowedStatuses = new Set(['accepted','declined','payment_proposal','payment_lock_pending','payment_locked','in_progress','awaiting_verification','payment_released','completed']);
export default async function handler(req, res) {
  const user = await requireUser(req, res); if (!user) return;
  const id = String(req.query?.id || '').slice(0, 80);
  try {
    if (req.method !== 'GET') {
      const existingRows = await sql`SELECT * FROM campaigns WHERE id=${id} LIMIT 1`;
      const existing = existingRows[0]; if (!existing) return json(res, 404, { error: 'Campaign not found.' });
      const body = getBody(req);
      const isBrandOwner = user.role === 'brand' && existing.brand_owner_id === user.id;
      const isCreatorOwner = user.role === 'creator' && existing.creator_owner_id === user.id;
      const isJoin = user.role === 'creator' && existing.status === 'waiting' && creatorJoinStates.has(body.status);
      if (!isBrandOwner && !isCreatorOwner && !isJoin) return json(res, 403, { error: 'You do not have permission to update this campaign.' });
      if (req.method !== 'PUT') return json(res, 405, { error: 'Method not allowed' });
      const updates = {};
      if (body.status && allowedStatuses.has(body.status)) updates.status = body.status;
      if (isJoin) { updates.creator_owner_id = user.id; updates.creator_name = String(body.creatorName || user.username).trim().slice(0, 120); }
      if (isBrandOwner || isCreatorOwner) {
        if (body.currentProposal !== undefined) updates.current_proposal = body.currentProposal;
        if (body.finalAmount !== undefined) updates.final_amount = body.finalAmount;
        if (body.submissions !== undefined) updates.submissions = body.submissions;
        if (body.creatorName && user.role === 'creator') updates.creator_name = String(body.creatorName).trim().slice(0, 120);
      }
      if (Object.keys(updates).length === 0) return json(res, 400, { error: 'No permitted updates supplied.' });
      const message = String(body.logMessage || `Campaign updated to ${updates.status || 'a new state'}`).slice(0, 300);
      const log = [...(existing.activity_log || []), { id: randomUUID(), message, timestamp: new Date().toISOString() }];
      const rows = await sql`UPDATE campaigns SET status=COALESCE(${updates.status || null},status), creator_owner_id=COALESCE(${updates.creator_owner_id || null},creator_owner_id), creator_name=COALESCE(${updates.creator_name || null},creator_name), current_proposal=CASE WHEN ${updates.current_proposal !== undefined} THEN ${JSON.stringify(updates.current_proposal)}::jsonb ELSE current_proposal END, final_amount=COALESCE(${updates.final_amount ?? null},final_amount), submissions=CASE WHEN ${updates.submissions !== undefined} THEN ${JSON.stringify(updates.submissions)}::jsonb ELSE submissions END, activity_log=${JSON.stringify(log)}::jsonb, updated_at=NOW() WHERE id=${id} RETURNING *`;
      return json(res, 200, mapCampaign(rows[0]));
    }
    const rows = await sql`SELECT * FROM campaigns WHERE id=${id} LIMIT 1`;
    if (!rows[0]) return json(res, 404, { error: 'Campaign not found.' });
    const row = rows[0];
    const isBrandOwner = user.role === 'brand' && row.brand_owner_id === user.id;
    const isCreatorOwner = user.role === 'creator' && row.creator_owner_id === user.id;
    const isCreatorWaiting = user.role === 'creator' && row.status === 'waiting';
    if (!isBrandOwner && !isCreatorOwner && !isCreatorWaiting) return json(res, 403, { error: 'You do not have permission to view this campaign.' });
    return json(res, 200, mapCampaign(row));
  } catch (error) { console.error('Campaign update failed', error); return json(res, 500, { error: 'Unable to update campaign.' }); }
}
