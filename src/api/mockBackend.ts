// The backend that runs inside the browser. It answers the same requests a server would.
//
// Accounts and campaigns are kept in localStorage.
// Who is signed in is kept per tab, so a brand and a creator can be open side by side.
import { applyAction, brandRecord, creatorRecord, finishedStatuses, hasDetails, isImageId, newCampaignProblem, noDetails, overdueChanges, readNewAccount, readProfile } from '../../shared/campaignRules';
import { contractFingerprint } from '../../shared/contract';
import { dealEmails } from '../../shared/emails';
import { isCleanImage } from '../../shared/images';
import type { Activity, Campaign, CampaignAction, DealEmail, EmailMessage, Profile, Role, Settings, User } from '../../shared/types';
import { deleteUnused, findImage, saveImage } from './mockImages';

type StoredUser = Omit<User, 'hasDetails'> & { password: string; profile: Profile; settings: Settings };
type StoredEmail = DealEmail & { role: Role };
type StoredCampaign = Omit<Campaign, 'emails'> & { brandId: string; creatorId?: string; emails?: StoredEmail[] };
interface Data {
  users: StoredUser[];
  campaigns: StoredCampaign[];
}

const DATA_KEY = 'dealsure-data';
const SESSION_KEY = 'dealsure-user';

// The demo account for DealSure's own reviewer. Nobody can register as one.
const demoReviewer: StoredUser = {
  id: 'demo-reviewer',
  username: 'dealsure-review',
  password: 'review-demo-only',
  role: 'reviewer',
  profile: { name: 'DealSure Review', handles: {}, details: noDetails, bio: '', description: '', code: '' },
  settings: { emailNotifications: false },
};

/** Accounts made before profiles held these details get them from their latest deals. */
function fillOldProfile({ id, role, profile }: StoredUser, campaigns: StoredCampaign[]) {
  if (profile.details) return;
  const deals = campaigns.filter((campaign) => (role === 'brand' ? campaign.brandId : campaign.creatorId) === id).reverse();
  const side: Role = role === 'brand' ? 'brand' : 'creator';
  profile.name ||= deals[0]?.[`${side}Name`] ?? '';
  profile.details = deals.find(({ signatures }) => signatures?.[side])?.signatures?.[side]?.details ?? noDetails;
  profile.handles = {};
}

const store = (data: Data) => localStorage.setItem(DATA_KEY, JSON.stringify(data));

/** Reads the saved data and first catches up on anything that has come due, such as reminders to a silent brand. */
function load(): Data {
  const data: Data = JSON.parse(localStorage.getItem(DATA_KEY) ?? '{"users":[],"campaigns":[]}');
  if (!data.users.some(({ id }) => id === demoReviewer.id)) data.users.push(demoReviewer);
  data.users.forEach((user) => fillOldProfile(user, data.campaigns));
  let isChanged = false;
  for (const campaign of data.campaigns) {
    const overdue = overdueChanges(campaign, Date.now());
    if (!overdue) continue;
    Object.assign(campaign, overdue.changes);
    campaign.activityLog.push(...overdue.log.map((entry) => ({ id: randomHex(8), ...entry })));
    isChanged = true;
  }
  if (isChanged) store(data);
  return data;
}

const reply = (status: number, data: unknown) => ({ status, data });
const fail = (status: number, error: string) => reply(status, { error });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const isReady = ({ role, profile }: StoredUser) => role === 'reviewer' || hasDetails(profile, role);
const publicUser = (user: StoredUser): User => ({ id: user.id, username: user.username, role: user.role, hasDetails: isReady(user) });
const publicCampaign = ({ brandId, creatorId, emails, ...campaign }: StoredCampaign): Campaign => campaign;
const logEntry = (message: string): Activity => ({ id: randomHex(8), message, timestamp: new Date().toISOString() });

/** Asks the local server to send one email. It only can when an account has been set up: see the README. */
async function sendEmail({ to, subject, heading, lines, facts, campaignId }: DealEmail): Promise<DealEmail['status']> {
  try {
    const { ok, status } = await fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, heading, lines, facts, campaignId }),
      signal: AbortSignal.timeout(20_000),
    });
    if (ok) return 'sent';
    return status === 503 || status === 404 ? 'off' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Emails both sides, except anyone who turned emails off, and keeps a copy with the campaign. */
async function emailBothSides(campaignId: string, messages: Record<Role, EmailMessage>) {
  const data = load();
  const campaign = data.campaigns.find(({ id }) => id === campaignId)!;
  const emails: StoredEmail[] = (['brand', 'creator'] as const).flatMap((role) => {
    const user = data.users.find(({ id }) => id === campaign[`${role}Id`]);
    if (!user?.settings.emailNotifications || !user.profile.details.email) return [];
    return [{ ...messages[role], id: randomHex(8), role, to: user.profile.details.email, createdAt: new Date().toISOString(), status: 'sending' as const }];
  });
  if (emails.length === 0) return;
  campaign.emails = [...(campaign.emails ?? []), ...emails];
  store(data);

  const results = await Promise.all(emails.map(sendEmail));
  // Read again, because the other side may have saved something in the meantime.
  const latest = load();
  for (const saved of latest.campaigns.find(({ id }) => id === campaignId)?.emails ?? []) {
    const index = emails.findIndex(({ id }) => id === saved.id);
    if (index !== -1) saved.status = results[index];
  }
  store(latest);
}

export async function handleRequest(method: string, path: string, body: any = {}): Promise<{ status: number; data: any }> {
  // Locking and releasing take longer, as a payment provider would. No real money moves.
  await wait(['lock_payment', 'release_payment', 'review_approve'].includes(body.type) ? 2000 : 80);

  const data = load();
  const user = data.users.find(({ id }) => id === sessionStorage.getItem(SESSION_KEY));
  const route = `${method} ${path}`;

  switch (route) {
    case 'GET /api/me':
      return reply(200, { user: user ? publicUser(user) : null });
    case 'POST /api/register':
      return register(data, body);
    case 'POST /api/login': {
      // Accounts made before people signed in by email still use their username here.
      const email = String(body.email ?? '').trim().toLowerCase();
      const match = data.users.find((candidate) => candidate.username === email && candidate.password === body.password);
      if (!match) return fail(401, 'Invalid email or password.');
      sessionStorage.setItem(SESSION_KEY, match.id);
      return reply(200, { user: publicUser(match) });
    }
    case 'POST /api/logout':
      sessionStorage.removeItem(SESSION_KEY);
      return reply(200, { ok: true });
  }

  if (!user) return fail(401, 'Authentication required.');
  if (path.startsWith('/api/campaigns') && !isReady(user)) return fail(403, 'Fill in your details first.');
  const isMine = (campaign: StoredCampaign) => {
    // A reviewer only sees deals that needed a manual review.
    if (user.role === 'reviewer') return campaign.reviewStartedAt !== undefined;
    return (user.role === 'brand' ? campaign.brandId : campaign.creatorId) === user.id;
  };
  const recordOf = (brandId: string) => brandRecord(data.campaigns.filter((campaign) => campaign.brandId === brandId), Date.now());

  const profileOf = (userId?: string) => data.users.find(({ id }) => id === userId)?.profile;

  /** Adds the other side's record and what it wrote about itself, so each can judge who they are dealing with. */
  const withRecord = (campaign: StoredCampaign): Campaign => ({
    ...publicCampaign(campaign),
    emails: campaign.emails?.filter(({ role }) => role === user.role).map(({ role, ...email }) => email),
    brandRecord: user.role === 'creator' ? recordOf(campaign.brandId) : undefined,
    creatorRecord: user.role === 'brand' && campaign.creatorId
      ? creatorRecord(data.campaigns.filter(({ creatorId }) => creatorId === campaign.creatorId), Date.now())
      : undefined,
    partnerAbout: user.role === 'creator' ? profileOf(campaign.brandId)?.description : user.role === 'brand' ? profileOf(campaign.creatorId)?.bio : undefined,
  });

  switch (route) {
    case 'GET /api/campaigns':
      return reply(200, data.campaigns.filter(isMine).map(withRecord).reverse());

    case 'POST /api/campaigns': {
      if (user.role !== 'brand') return fail(403, 'Only brands can create campaigns.');
      const problem = newCampaignProblem(body);
      if (problem) return fail(400, problem);
      const terms = String(body.terms ?? '').trim();
      const campaign: StoredCampaign = {
        id: `CMP-${randomHex(4).toUpperCase()}`,
        brandId: user.id,
        name: body.name.trim(),
        brandName: user.profile.name,
        deadline: body.deadline,
        platforms: body.platforms,
        deliverables: body.deliverables,
        ...(terms && { terms, termsAgreedAt: { brand: new Date().toISOString() } }),
        status: 'waiting',
        activityLog: [logEntry('Campaign created')],
      };
      store({ ...data, campaigns: [...data.campaigns, campaign] });
      return reply(201, publicCampaign(campaign));
    }

    case 'GET /api/profile':
      return reply(200, { ...user.profile, record: user.role === 'brand' ? recordOf(user.id) : undefined });
    case 'PUT /api/profile': {
      const result = readProfile(body, user.role === 'brand' ? 'brand' : 'creator');
      if (!result.ok) return fail(400, result.error);
      Object.assign(user.profile, result.changes);
      store(data);
      return reply(200, user.profile);
    }

    case 'GET /api/settings':
      return reply(200, user.settings);
    case 'PUT /api/settings':
      user.settings = { emailNotifications: Boolean(body.emailNotifications) };
      store(data);
      return reply(200, user.settings);

    case 'POST /api/password':
      if (String(body.newPassword ?? '').length < 8) return fail(400, 'New password must be at least 8 characters.');
      if (body.currentPassword !== user.password) return fail(400, 'Current password is incorrect.');
      user.password = body.newPassword;
      store(data);
      return reply(200, { ok: true });

    // Leaving mid-deal would strand the other side.
    case 'DELETE /api/account':
      if (data.campaigns.some((campaign) => isMine(campaign) && !finishedStatuses.includes(campaign.status))) {
        return fail(409, 'Finish or cancel your open campaigns before deleting your account.');
      }
      store({ ...data, users: data.users.filter(({ id }) => id !== user.id) });
      sessionStorage.removeItem(SESSION_KEY);
      return reply(200, { ok: true });
  }

  const [, campaignId, part, imageId] = path.match(/^\/api\/campaigns\/([^/]+)(?:\/(actions|images)(?:\/([^/]+))?)?$/) ?? [];
  if (!campaignId) return fail(404, 'Not found.');
  const campaign = data.campaigns.find(({ id }) => id === decodeURIComponent(campaignId));
  if (!campaign) return fail(404, 'Campaign not found.');
  // The code is the invitation: any creator who has it may view, join or decline an open campaign.
  const isInvited = user.role === 'creator' && campaign.status === 'waiting';
  if (!isMine(campaign) && !isInvited) return fail(403, 'You do not have permission to use this campaign.');
  if (method === 'GET' && !part) return reply(200, withRecord(campaign));

  // Screenshots. Only the two sides of the deal, and a reviewer, can open them.
  if (part === 'images') {
    if (!isMine(campaign)) return fail(403, 'You do not have permission to use this campaign.');
    if (method === 'GET' && imageId) {
      const image = await findImage(imageId, campaign.id);
      return image ? reply(200, { image }) : fail(404, 'This screenshot could not be found.');
    }
    if (method !== 'POST' || imageId) return fail(404, 'Not found.');
    if (user.role !== 'creator' || campaign.status !== 'in_progress') return fail(409, 'Screenshots can only be added while the work is being done.');
    if (!isCleanImage(body.image)) return fail(400, 'This image did not pass the safety check. Try another one.');
    const id = `img-${randomHex(16)}`;
    await saveImage(id, { campaignId: campaign.id, image: body.image });
    return reply(201, { id });
  }
  if (method !== 'POST' || part !== 'actions' || imageId) return fail(404, 'Not found.');

  // Each screenshot must have been uploaded to this same campaign.
  if (body.type === 'submit_work') {
    for (const { screenshotId } of Object.values<{ screenshotId?: unknown }>(body.work ?? {})) {
      if (isImageId(screenshotId) && !(await findImage(screenshotId, campaign.id))) return fail(400, 'A screenshot could not be found. Upload it again.');
    }
  }

  const result = applyAction(campaign, body as CampaignAction, { username: user.username, role: user.role, name: user.profile.name, handles: user.profile.handles }, Date.now());
  if (!result.ok) return fail(result.status, result.error);
  const statusBefore = campaign.status;
  Object.assign(campaign, result.changes);
  campaign.activityLog.push(...result.log.map(logEntry));
  if (body.type === 'join') campaign.creatorId = user.id;
  // Signing with new details updates the profile, so the next contract starts from them.
  if (body.type === 'sign' && user.role !== 'reviewer') user.profile.details = campaign.signatures![user.role]!.details;
  if (result.changes.agreement) campaign.agreement = { ...result.changes.agreement, fingerprint: await contractFingerprint(campaign) };
  store(data);
  if (body.type === 'submit_work') await deleteUnused(campaign.id, Object.values(campaign.submissions ?? {}).flatMap(({ screenshotId }) => screenshotId ?? []));
  // The action is already saved, so an email that fails never undoes it.
  const messages = dealEmails(statusBefore, campaign, user.role);
  if (messages) await emailBothSides(campaign.id, messages);
  return reply(200, publicCampaign(campaign));
}

function register(data: Data, body: any) {
  const role: Role = body.role;
  const account = readNewAccount(body);
  if (!account.ok) return fail(400, account.error);
  const username = account.changes.details!.email;
  const password = String(body.password ?? '');
  if (password.length < 8) return fail(400, 'Password must be at least 8 characters.');
  if (data.users.some((user) => user.username === username)) return fail(409, 'That email already has an account. Sign in instead.');
  const user: StoredUser = {
    id: randomHex(16),
    username,
    password,
    role,
    profile: { name: '', handles: {}, details: noDetails, bio: '', description: '', ...account.changes, code: `${role === 'creator' ? 'CR' : 'BR'}-${randomHex(3).toUpperCase()}` },
    settings: { emailNotifications: true },
  };
  store({ ...data, users: [...data.users, user] });
  sessionStorage.setItem(SESSION_KEY, user.id);
  return reply(201, { user: publicUser(user) });
}
