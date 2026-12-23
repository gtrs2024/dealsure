import { randomUUID } from 'node:crypto';
import { getBody, json, mapCampaign, requireUser, sql } from '../_lib.js';

const creatorJoinStates = new Set(['accepted', 'declined']);
// Who may move a campaign to each status, and from where. Joining (accepted/declined) is handled separately.
const transitions = {
  payment_proposal: { from: ['accepted', 'payment_proposal'], roles: ['creator', 'brand'] },
  payment_lock_pending: { from: ['payment_proposal'], roles: ['creator', 'brand'] },
  payment_locked: { from: ['payment_lock_pending'], roles: ['brand'] },
  in_progress: { from: ['payment_lock_pending', 'payment_locked'], roles: ['brand'] },
  awaiting_verification: { from: ['in_progress'], roles: ['creator'] },
  payment_released: { from: ['awaiting_verification'], roles: ['brand'] },
  completed: { from: ['payment_released'], roles: ['brand'] },
};

// Keep these ids in step with getRequiredDeliverables in src/components/DeliverablesManager.tsx.
const deliverableIds = { YouTube: { shorts: 'yt-short', longVideo: 'yt-long' }, Instagram: { reels: 'ig-reel', story: 'ig-story', post: 'ig-post', communityPost: 'ig-community' }, Snapchat: { story: 'snap-story', highlights: 'snap-highlight' } };
function requiredIds(campaign) {
  return (campaign.platforms || []).flatMap((platform) => Object.entries(deliverableIds[platform] || {}).flatMap(([key, prefix]) =>
    Array.from({ length: Number(campaign.deliverables?.[platform]?.[key]) || 0 }, (_, i) => `${prefix}-${i}`)));
}

// Returns { updates } or { error, status } for a request from the campaign's own creator or brand.
function planUpdate(existing, body, role) {
  const updates = {};
  const refuse = (error, status = 409) => ({ error, status });
  const target = body.status;
  if (target !== undefined) {
    const rule = Object.hasOwn(transitions, target) ? transitions[target] : null;
    if (!rule) return refuse('That status change is not allowed.', 400);
    if (!rule.roles.includes(role)) return refuse(`Only the ${rule.roles[0]} can do this.`, 403);
    if (!rule.from.includes(existing.status)) return refuse('The campaign is not at the right stage for this step. Refresh and try again.');
    updates.status = target;
  }
  if (body.submissions !== undefined) {
    if (!body.submissions || typeof body.submissions !== 'object') return refuse('Invalid submissions.', 400);
    const ids = requiredIds(existing);
    const current = existing.submissions || {};
    if (role === 'creator' && existing.status === 'in_progress') {
      // Creators supply the work; only the brand can mark it verified.
      updates.submissions = Object.fromEntries(ids.filter((id) => body.submissions[id]).map((id) => {
        const item = body.submissions[id];
        return [id, { link: String(item.link || ''), screenshotUrl: String(item.screenshotUrl || ''), timestamp: new Date().toISOString(), status: 'Submitted' }];
      }));
    } else if (role === 'brand' && existing.status === 'awaiting_verification') {
      // Brands can only verify work; they cannot change what was submitted.
      updates.submissions = Object.fromEntries(Object.entries(current).map(([id, item]) => [id, body.submissions[id]?.status === 'Verified' ? { ...item, status: 'Verified' } : item]));
    } else return refuse('Deliverables cannot be changed at this stage.');
  }
  if (target === 'payment_proposal') {
    const amount = Number(body.currentProposal?.amount);
    if (!Number.isFinite(amount) || amount <= 0) return refuse('Enter a valid amount.', 400);
    if (existing.status === 'accepted' && role !== 'creator') return refuse('The creator proposes payment terms first.', 403);
    if (existing.status === 'payment_proposal' && existing.current_proposal?.proposedBy === role) return refuse('Waiting for the other party to respond.');
    updates.current_proposal = { amount, note: String(body.currentProposal.note || '').slice(0, 1000), proposedBy: role };
  }
  if (target === 'payment_lock_pending') {
    if (!existing.current_proposal || existing.current_proposal.proposedBy === role) return refuse('Only the other party can accept this proposal.', 403);
    // The agreed amount is the stored proposal, never a number sent by the client.
    updates.final_amount = existing.current_proposal.amount;
  }
  const submissions = updates.submissions || existing.submissions || {};
  const every = (check) => { const ids = requiredIds(existing); return ids.length > 0 && ids.every((id) => submissions[id] && check(submissions[id])); };
  if (target === 'awaiting_verification' && !every((item) => item.link && item.screenshotUrl)) return refuse('Submit every deliverable first.');
  if (target === 'payment_released' && !every((item) => item.status === 'Verified')) return refuse('Verify every deliverable before releasing payment.');
  return { updates };
}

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
      let updates;
      if (isJoin) updates = { status: body.status, creator_owner_id: user.id, creator_name: String(body.creatorName || user.username).trim().slice(0, 120) };
      else {
        const plan = planUpdate(existing, body, user.role);
        if (plan.error) return json(res, plan.status, { error: plan.error });
        updates = plan.updates;
      }
      if (Object.keys(updates).length === 0) return json(res, 400, { error: 'No permitted updates supplied.' });
      const message = String(body.logMessage || `Campaign updated to ${updates.status || 'a new state'}`).slice(0, 300);
      const log = [...(existing.activity_log || []), { id: randomUUID(), message, timestamp: new Date().toISOString() }];
      const rows = await sql`UPDATE campaigns SET status=COALESCE(${updates.status || null},status), creator_owner_id=COALESCE(${updates.creator_owner_id || null},creator_owner_id), creator_name=COALESCE(${updates.creator_name || null},creator_name), current_proposal=CASE WHEN ${updates.current_proposal !== undefined} THEN ${JSON.stringify(updates.current_proposal)}::jsonb ELSE current_proposal END, final_amount=COALESCE(${updates.final_amount ?? null},final_amount), submissions=CASE WHEN ${updates.submissions !== undefined} THEN ${JSON.stringify(updates.submissions)}::jsonb ELSE submissions END, activity_log=${JSON.stringify(log)}::jsonb, updated_at=NOW() WHERE id=${id} AND status=${existing.status} RETURNING *`;
      if (!rows[0]) return json(res, 409, { error: 'The campaign was just updated by someone else. Refresh and try again.' });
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
