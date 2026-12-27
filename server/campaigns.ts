// Deals and their screenshots. The rules themselves are in shared/campaignRules.ts.
import sharp from 'sharp';
import { applyAction, brandRecord, creatorRecord, isImageId, newCampaignProblem, overdueChanges, requiredDeliverables, timeLimits } from '../shared/campaignRules.ts';
import { contractFingerprint } from '../shared/contract.ts';
import { dealEmails } from '../shared/emails.ts';
import { isCleanImage, maxCleanBytes } from '../shared/images.ts';
import type { Campaign, CampaignAction, DealEmail, EmailMessage, NewCampaign, Role } from '../shared/types.ts';
import { keepDetails, readAccount, type Account } from './accounts.ts';
import { record } from './audit.ts';
import { DAY, HOUR, limit, MINUTE, Refusal, type Context } from './context.ts';
import type { Db } from './database.ts';
import { newInviteCode, randomHex, sha256, type Keys } from './keys.ts';

type StoredEmail = DealEmail & { role: Role };
/** A deal as it is saved. The owners are also inside the sealed part, so changing them in the database doesn't work. */
export type Deal = Omit<Campaign, 'emails' | 'brandRecord' | 'creatorRecord' | 'partnerAbout'> & { brandId: string; creatorId?: string; emails?: StoredEmail[] };
export type DealRow = { id: string; brand_id: string | null; creator_id: string | null; status: string; sealed: Uint8Array };

const columns = 'id, brand_id, creator_id, status, sealed';
const sealedAs = (id: string) => `campaign:${id}`;
const imageSealedAs = (id: string, campaignId: string) => `image:${id}:${campaignId}`;

export function readDeal(keys: Keys, row: DealRow): Deal {
  const deal = keys.openJson<Deal>(row.sealed, sealedAs(row.id));
  // An owner's column is empty once their account is deleted.
  const isSame = deal.status === row.status && (row.brand_id ?? deal.brandId) === deal.brandId && (row.creator_id ?? deal.creatorId) === deal.creatorId;
  if (!isSame) throw new Error(`Campaign ${row.id} was changed outside the app.`);
  return deal;
}

/** Reads many deals. A damaged one is left out and reported, so it can't block someone's other deals. */
const readDeals = (keys: Keys, rows: DealRow[]) => rows.flatMap((row) => {
  try {
    return [readDeal(keys, row)];
  } catch (error) {
    console.error('Left out a damaged deal. Run `npm run admin check`.', error);
    return [];
  }
});

const saveDeal = (db: Db, keys: Keys, deal: Deal) => db.query(
  'UPDATE campaigns SET creator_id = (SELECT id FROM users WHERE id = $2), status = $3, overdue_from = $4, was_reviewed = $5, sealed = $6 WHERE id = $1',
  [
    deal.id, deal.creatorId ?? null, deal.status,
    deal.status === 'awaiting_verification' ? new Date(Date.parse(deal.submittedAt!) + timeLimits.brandCheck * DAY) : null,
    deal.reviewStartedAt !== undefined, keys.sealJson(deal, sealedAs(deal.id)),
  ]);

const addToLog = (deal: Deal, entries: { message: string; timestamp: string }[]) => {
  deal.activityLog.push(...entries.map((entry) => ({ id: randomHex(8), ...entry })));
};

/** Reads one deal and holds it until the change is saved, so two people acting at once take turns. */
async function holdDeal(db: Db, keys: Keys, id: string) {
  const [row] = await db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE id = $1 FOR UPDATE`, [id]);
  return row && readDeal(keys, row);
}

// ---------- Who may open a deal ----------

function isMine(deal: Deal, { id, role }: Account) {
  // A reviewer only sees deals that needed a manual review.
  if (role === 'reviewer') return deal.reviewStartedAt !== undefined;
  return (role === 'brand' ? deal.brandId : deal.creatorId) === id;
}
/** The code is the invitation: any creator who has it may view, join or decline an open campaign. */
const isInvited = (deal: Deal, { role }: Account) => role === 'creator' && deal.status === 'waiting';

/** Someone else's deal looks exactly like one that doesn't exist. Too many misses means someone is guessing codes. */
async function notFound(context: Context, { id }: Account): Promise<never> {
  await limit(context, `missed-code:${id}`, 20, 15 * MINUTE);
  throw new Refusal(404, 'Campaign not found.');
}

// ---------- Reading ----------

/** Shows a deal the way this person may see it, with the other side's record and what it wrote about itself. */
async function present({ db, keys, now }: Context, account: Account, deals: Deal[]): Promise<Campaign[]> {
  const { role } = account;
  const partnerOf = ({ brandId, creatorId }: Deal) => (role === 'creator' ? brandId : role === 'brand' ? creatorId : undefined);
  const partners = [...new Set(deals.flatMap((deal) => partnerOf(deal) ?? []))];
  const [partnerRows, partnerDealRows] = partners.length === 0 ? [[], []] : await Promise.all([
    db.query<Parameters<typeof readAccount>[1]>('SELECT id, role, sealed FROM users WHERE id = ANY($1::uuid[])', [partners]),
    db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE ${role === 'creator' ? 'brand_id' : 'creator_id'} = ANY($1::uuid[])`, [partners]),
  ]);
  const partnerAccounts = partnerRows.map((row) => readAccount(keys, row));
  const partnerDeals = readDeals(keys, partnerDealRows);

  return deals.map((deal) => {
    const { brandId, creatorId, emails, ...campaign } = deal;
    const about = partnerAccounts.find(({ id }) => id === partnerOf(deal))?.profile;
    return {
      ...campaign,
      // Who else was invited is only the brand's business. Someone who hasn't joined sees no history at all.
      activityLog: !isMine(deal, account) ? [] : role === 'creator' ? campaign.activityLog.filter(({ message }) => !message.endsWith(' declined the invitation')) : campaign.activityLog,
      emails: emails?.filter((email) => email.role === role).map(({ role: _role, ...email }) => email),
      brandRecord: role === 'creator' ? brandRecord(partnerDeals.filter((other) => other.brandId === brandId), now()) : undefined,
      creatorRecord: role === 'brand' && creatorId ? creatorRecord(partnerDeals.filter((other) => other.creatorId === creatorId), now()) : undefined,
      partnerAbout: role === 'creator' ? about?.description : role === 'brand' ? about?.bio : undefined,
    };
  });
}

/** Which deals belong in someone's list, and their order. */
const listOf = { brand: 'brand_id = $1', creator: 'creator_id = $1', reviewer: 'was_reviewed AND $1::uuid IS NOT NULL' };
const listOrder = 'ORDER BY created_at DESC, id';

/** A short code for a list of deals. Every saved step changes it, and nobody can learn anything about the deals from it. */
const versionOf = (marks: string[]) => sha256(marks.join()).toString('base64url');

export async function listDeals(context: Context, account: Account) {
  const { db, keys } = context;
  const rows = await db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE ${listOf[account.role]} ${listOrder}`, [account.id]);
  return {
    campaigns: await present(context, account, readDeals(keys, rows)),
    version: versionOf(rows.map(({ sealed }) => sha256(sealed).toString('hex'))),
  };
}

/** The version of someone's list without reading the deals. Open pages ask for it every few seconds, so it has to stay this light. */
export async function listVersion({ db }: Context, { id, role }: Account) {
  const rows = await db.query<{ mark: string }>(`SELECT encode(sha256(sealed), 'hex') AS mark FROM campaigns WHERE ${listOf[role]} ${listOrder}`, [id]);
  return versionOf(rows.map(({ mark }) => mark));
}

export async function getDeal(context: Context, account: Account, id: string) {
  const [row] = await context.db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE id = $1`, [id]);
  const deal = row && readDeal(context.keys, row);
  if (!deal || !(isMine(deal, account) || isInvited(deal, account))) return notFound(context, account);
  return (await present(context, account, [deal]))[0];
}

export async function getOwnRecord({ db, keys, now }: Context, brandId: string) {
  const rows = await db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE brand_id = $1`, [brandId]);
  return brandRecord(readDeals(keys, rows), now());
}

// ---------- Changing ----------

export async function createDeal(context: Context, account: Account, given: NewCampaign) {
  const { db, keys, now } = context;
  const problem = newCampaignProblem(given);
  if (problem) throw new Refusal(400, problem);
  const at = new Date(now());
  const terms = given.terms?.trim();
  const deal: Deal = {
    id: newInviteCode(),
    brandId: account.id,
    name: given.name.trim(),
    brandName: account.profile.name,
    deadline: given.deadline,
    platforms: given.platforms,
    deliverables: given.deliverables,
    ...(terms && { terms, termsAgreedAt: { brand: at.toISOString() } }),
    status: 'waiting',
    activityLog: [],
  };
  addToLog(deal, [{ message: 'Campaign created', timestamp: at.toISOString() }]);
  await db.transaction(async (tx) => {
    await tx.query('INSERT INTO campaigns (id, brand_id, status, sealed, created_at) VALUES ($1, $2, $3, $4, $5)', [deal.id, account.id, deal.status, keys.sealJson(deal, sealedAs(deal.id)), at]);
    await record(tx, keys, { at, actor: account.id, role: account.role, event: 'campaign.created', target: deal.id });
  });
  return (await present(context, account, [deal]))[0];
}

/** Does one step of a deal. Everything it changes is saved together, or not at all. */
export async function act(context: Context, account: Account, id: string, action: CampaignAction) {
  const { db, keys, now } = context;
  const result = await db.transaction(async (tx) => {
    const time = now();
    const deal = await holdDeal(tx, keys, id);
    // Someone who only has the code can join or decline, and nothing else.
    if (!deal || !(isMine(deal, account) || (isInvited(deal, account) && ['join', 'decline'].includes(action.type)))) return null;
    await catchUpDeal(tx, keys, deal, time);

    if (action.type === 'submit_work') await checkScreenshots(tx, id, action);
    const { email, role, profile: { name, handles } } = account;
    const outcome = applyAction(deal, action, { username: email, role, name, handles }, time);
    if (!outcome.ok) throw new Refusal(outcome.status, outcome.error);

    const statusBefore = deal.status;
    const at = new Date(time);
    Object.assign(deal, outcome.changes);
    addToLog(deal, outcome.log.map((message) => ({ message, timestamp: at.toISOString() })));
    if (action.type === 'join') deal.creatorId = account.id;
    if (action.type === 'sign') await keepDetails(tx, keys, account.id, deal.signatures![role as Role]!.details);
    if (outcome.changes.agreement) deal.agreement = { ...outcome.changes.agreement, fingerprint: await contractFingerprint(deal) };
    if (action.type === 'submit_work') await deleteUnusedImages(tx, deal);

    const messages = context.mailer && dealEmails(statusBefore, deal, role);
    const emails = messages ? await addressEmails(tx, keys, deal, messages, at) : [];
    await saveDeal(tx, keys, deal);
    await record(tx, keys, { at, actor: account.id, role, event: `campaign.${action.type}`, target: id, detail: outcome.changes.agreement ? `contract ${deal.agreement!.fingerprint}` : `${statusBefore} to ${deal.status}` });
    return { deal, emails };
  });
  if (!result) return notFound(context, account);
  // The step is already saved, so an email that fails never undoes it, and nobody waits for one.
  if (result.emails.length > 0) inBackground(context, sendEmails(context, id, result.emails));
  return (await present(context, account, [result.deal]))[0];
}

/** Adds what happened because the brand didn't respond in time, such as reminders. */
async function catchUpDeal(db: Db, keys: Keys, deal: Deal, now: number) {
  const overdue = overdueChanges(deal, now);
  if (!overdue) return;
  const statusBefore = deal.status;
  Object.assign(deal, overdue.changes);
  addToLog(deal, overdue.log);
  await saveDeal(db, keys, deal);
  if (deal.status !== statusBefore) await record(db, keys, { at: new Date(now), role: 'system', event: 'campaign.review_started', target: deal.id });
}

/** Runs every minute, and before anyone reads their deals. */
export async function catchUp({ db, keys, now }: Context) {
  const time = now();
  const due = await db.query<{ id: string }>('SELECT id FROM campaigns WHERE overdue_from <= $1', [new Date(time)]);
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      const deal = await holdDeal(tx, keys, id);
      if (deal) await catchUpDeal(tx, keys, deal, time);
    }).catch((error) => console.error(`The countdown of ${id} could not be checked:`, error));
  }
}

// ---------- Screenshots ----------

// Pictures are opened one at a time, and nothing about them is remembered.
sharp.concurrency(1);
sharp.cache(false);

/** Redraws the picture, so nothing hidden in the file someone sent is ever kept. */
async function redraw(image: string) {
  const sent = Buffer.from(image.slice(image.indexOf(',') + 1), 'base64');
  // The copy has to fit into one answer too, or nobody could open it.
  for (const quality of [88, 75, 60]) {
    const picture = await sharp(sent, { limitInputPixels: 50_000_000, failOn: 'warning' }).timeout({ seconds: 10 }).jpeg({ quality }).toBuffer().catch(() => {
      throw new Refusal(400, 'This image is damaged and could not be opened. Try another one.');
    });
    if (picture.length <= maxCleanBytes) return picture;
  }
  throw new Refusal(400, 'This image is too detailed to keep. Try a smaller part of the screen.');
}

export async function addImage(context: Context, account: Account, campaignId: string, image: unknown) {
  const { db, keys, now } = context;
  const mayAdd = (deal?: Deal) => {
    if (deal!.status !== 'in_progress') throw new Refusal(409, 'Screenshots can only be added while the work is being done.');
  };
  // Checked before the picture is opened, and again when it is saved.
  const [row] = await db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE id = $1`, [campaignId]);
  const found = row && readDeal(keys, row);
  if (!found || !isMine(found, account)) return notFound(context, account);
  mayAdd(found);
  if (!isCleanImage(image)) throw new Refusal(400, 'This image did not pass the safety check. Try another one.');
  const picture = await redraw(image);

  const id = `img-${randomHex(16)}`;
  await db.transaction(async (tx) => {
    const deal = await holdDeal(tx, keys, campaignId);
    mayAdd(deal);
    const [{ kept }] = await tx.query<{ kept: number }>('SELECT count(*)::int AS kept FROM images WHERE campaign_id = $1', [campaignId]);
    if (kept >= requiredDeliverables(deal!).length * 2 + 10) throw new Refusal(409, 'This campaign has too many screenshots. Submit the work with the ones you have.');
    await tx.query('INSERT INTO images (id, campaign_id, sealed) VALUES ($1, $2, $3)', [id, campaignId, keys.seal(picture, imageSealedAs(id, campaignId))]);
    await record(tx, keys, { at: new Date(now()), actor: account.id, role: account.role, event: 'image.added', target: campaignId, detail: id });
  });
  return { id };
}

/** Only the two sides of the deal, and a reviewer, can open a screenshot. */
export async function getImage(context: Context, account: Account, campaignId: string, id: string) {
  const { db, keys } = context;
  const [row] = await db.query<DealRow>(`SELECT ${columns} FROM campaigns WHERE id = $1`, [campaignId]);
  const deal = row && readDeal(keys, row);
  if (!deal || !isMine(deal, account)) return notFound(context, account);
  const [image] = await db.query<{ sealed: Uint8Array }>('SELECT sealed FROM images WHERE id = $1 AND campaign_id = $2', [id, campaignId]);
  if (!image) throw new Refusal(404, 'This screenshot could not be found.');
  return { image: `data:image/jpeg;base64,${keys.open(image.sealed, imageSealedAs(id, campaignId)).toString('base64')}` };
}

/** Each screenshot must have been uploaded to this same campaign. */
async function checkScreenshots(db: Db, campaignId: string, { work }: CampaignAction & { type: 'submit_work' }) {
  const ids = [...new Set(Object.values(work).map(({ screenshotId }) => screenshotId).filter(isImageId))];
  const found = await db.query('SELECT id FROM images WHERE campaign_id = $1 AND id = ANY($2::text[])', [campaignId, ids]);
  if (found.length < ids.length) throw new Refusal(400, 'A screenshot could not be found. Upload it again.');
}

/** Deletes images that were replaced before the work was submitted. */
const deleteUnusedImages = (db: Db, { id, submissions = {} }: Deal) =>
  db.query('DELETE FROM images WHERE campaign_id = $1 AND NOT (id = ANY($2::text[]))', [id, Object.values(submissions).flatMap(({ screenshotId }) => screenshotId ?? [])]);

// ---------- Emails ----------

/** So nobody can use the app to flood an inbox. */
const maxEmailsPerHour = 60;

/** Adds an email for each side to the deal, except for anyone who turned emails off. */
async function addressEmails(db: Db, keys: Keys, deal: Deal, messages: Record<Role, EmailMessage>, at: Date): Promise<StoredEmail[]> {
  const rows = await db.query<Parameters<typeof readAccount>[1]>('SELECT id, role, sealed FROM users WHERE id = ANY($1::uuid[])', [[deal.brandId, deal.creatorId]]);
  const emails = rows.map((row) => readAccount(keys, row)).flatMap(({ role, profile, settings }) => {
    if (role === 'reviewer' || !settings.emailNotifications || !profile.details.email) return [];
    return [{ ...messages[role], id: randomHex(8), role, to: profile.details.email, createdAt: at.toISOString(), status: 'sending' as const }];
  });
  deal.emails = [...(deal.emails ?? []), ...emails];
  return emails;
}

/** Counted in the database, so it holds however many copies of the app are running. */
async function sendOne(context: Context, email: StoredEmail) {
  const isWithinLimit = await limit(context, 'emails', maxEmailsPerHour, HOUR).then(() => true, () => false);
  return isWithinLimit ? context.mailer!.send(email) : 'failed';
}

async function sendEmails(context: Context, campaignId: string, emails: StoredEmail[]) {
  const { db, keys } = context;
  const results = new Map(await Promise.all(emails.map(async (email) => [email.id, await sendOne(context, email)] as const)));
  await db.transaction(async (tx) => {
    const deal = (await holdDeal(tx, keys, campaignId))!;
    for (const email of deal.emails ?? []) email.status = results.get(email.id) ?? email.status;
    await saveDeal(tx, keys, deal);
  });
}

const background = new Set<Promise<void>>();
function inBackground({ keepAwake }: Context, work: Promise<void>) {
  const task = work.catch((error) => console.error('Emails could not be saved:', error)).finally(() => background.delete(task));
  background.add(task);
  keepAwake?.(task);
}
/** Lets the last emails finish before the server stops. */
export const finishBackground = () => Promise.all(background);
