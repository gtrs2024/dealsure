// All campaign rules live here. The screens and the backend both use this file, so they can't disagree.
// Keep it free of browser and server code.
import { buildContract } from './contract.ts';
import type { Activity, Actor, BrandRecord, Campaign, CampaignAction, CampaignStatus, CreatorRecord, Handles, Leaving, LeavingReason, NewAccount, NewCampaign, Platform, Profile, ProfileChanges, Role, SignerDetails, Submission, UserRole } from './types';

// ---------- Deliverables ----------

export const platforms: Platform[] = ['YouTube', 'Instagram', 'Snapchat'];

interface DeliverableType {
  key: string;
  idPrefix: string;
  label: string;
  one: string;
  many: string;
}

export const deliverableTypes: Record<Platform, DeliverableType[]> = {
  YouTube: [
    { key: 'shorts', idPrefix: 'yt-short', label: 'Shorts', one: 'Short', many: 'Shorts' },
    { key: 'longVideo', idPrefix: 'yt-long', label: 'Long Video', one: 'Long Video', many: 'Long Videos' },
  ],
  Instagram: [
    { key: 'reels', idPrefix: 'ig-reel', label: 'Reels', one: 'Reel', many: 'Reels' },
    { key: 'story', idPrefix: 'ig-story', label: 'Story', one: 'Story', many: 'Stories' },
    { key: 'post', idPrefix: 'ig-post', label: 'Post', one: 'Post', many: 'Posts' },
    { key: 'communityPost', idPrefix: 'ig-community', label: 'Community Post', one: 'Community Post', many: 'Community Posts' },
  ],
  Snapchat: [
    { key: 'story', idPrefix: 'snap-story', label: 'Story', one: 'Story', many: 'Stories' },
    { key: 'highlights', idPrefix: 'snap-highlight', label: 'Highlights', one: 'Highlight', many: 'Highlights' },
  ],
};

type DeliverablePlan = Pick<NewCampaign, 'platforms' | 'deliverables'>;

function plannedTypes({ platforms: chosen, deliverables }: DeliverablePlan) {
  return platforms
    .filter((platform) => chosen.includes(platform))
    .flatMap((platform) => deliverableTypes[platform].map((type) => ({
      ...type,
      platform,
      count: Math.max(0, Math.trunc(Number(deliverables?.[platform]?.[type.key])) || 0),
    })))
    .filter((type) => type.count > 0);
}

export function hasDeliverables(plan: DeliverablePlan) {
  return plannedTypes(plan).length > 0;
}

/** The platforms the work is published on. A platform that was chosen without any work doesn't count. */
export function workPlatforms(plan: DeliverablePlan) {
  return [...new Set(plannedTypes(plan).map(({ platform }) => platform))];
}

/** One entry for each piece of work the creator owes, e.g. { id: 'ig-story-1', title: 'Instagram Story 2' }. */
export function requiredDeliverables(plan: DeliverablePlan) {
  return plannedTypes(plan).flatMap(({ platform, idPrefix, one, count }) =>
    Array.from({ length: count }, (_, i) => ({ id: `${idPrefix}-${i}`, title: `${platform} ${one} ${i + 1}`, platform })));
}

/** e.g. "YouTube: 1 Short | Instagram: 2 Stories" */
export function deliverableSummary(plan: DeliverablePlan) {
  const planned = plannedTypes(plan);
  return platforms
    .map((platform) => ({ platform, types: planned.filter((type) => type.platform === platform) }))
    .filter(({ types }) => types.length > 0)
    .map(({ platform, types }) => `${platform}: ${types.map(({ count, one, many }) => `${count} ${count > 1 ? many : one}`).join(', ')}`)
    .join(' | ');
}

// ---------- Creating a campaign ----------

export const maxTermsLength = 20_000;
/** The most of one kind of work, such as Shorts, that a campaign can ask for. */
export const maxEach = 20;

/** Returns the reason a new campaign can't be created, or null when it is fine. */
export function newCampaignProblem(campaign: Partial<NewCampaign>): string | null {
  const { name, deadline, platforms: chosen, deliverables = {}, terms = '', agreesToTerms } = campaign;
  if (!name?.trim() || !deadline || !Array.isArray(chosen) || chosen.length === 0) {
    return 'Campaign name, deadline, and at least one platform are required.';
  }
  if (Number.isNaN(Date.parse(deadline))) return 'Enter a valid deadline.';
  const plan = { platforms: chosen, deliverables };
  if (!hasDeliverables(plan)) return 'Add at least one deliverable.';
  if (plannedTypes(plan).some(({ count }) => count > maxEach)) return `Ask for up to ${maxEach} of each kind of work.`;
  // Too long is refused, never cut: missing words would change what both sides sign.
  if (terms.trim().length > maxTermsLength) return `Shorten your terms and conditions to ${maxTermsLength.toLocaleString('en-IN')} characters.`;
  if (terms.trim() && !agreesToTerms) return 'Tick the box to agree to your terms and conditions.';
  return null;
}

// ---------- Time limits ----------

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** How many days each side has before the deal can move on without them. */
export const timeLimits = {
  brandCheck: 7,
  reminders: 1,
  manualReview: 1,
  creatorFix: 7,
  /** If payment is locked close to the deadline, or after it, the creator still gets this long to deliver. */
  afterLateLock: 7,
};

/** What the brand is sent on the reminder day, counted from the start of that day. */
const reminderPlan = [
  { title: 'Email 1 of 3', after: 0 },
  { title: 'Email 2 of 3', after: 8 * HOUR },
  { title: 'Phone call', after: 12 * HOUR },
  { title: 'Email 3 of 3', after: 16 * HOUR },
];

export interface DealTimer {
  waitingFor: UserRole;
  startsAt: number;
  endsAt: number;
  /** The brand's 7 days are over and the reminders are going out. */
  isReminderDay?: boolean;
}

/** The countdown running on this campaign, or null when there is none. */
export function dealTimer(campaign: Campaign, now: number): DealTimer | null {
  const { status, submittedAt, sentBackAt, reviewStartedAt } = campaign;
  if (status === 'awaiting_verification' && submittedAt) {
    const startsAt = Date.parse(submittedAt);
    const dueAt = startsAt + timeLimits.brandCheck * DAY;
    if (now < dueAt) return { waitingFor: 'brand', startsAt, endsAt: dueAt };
    return { waitingFor: 'brand', startsAt: dueAt, endsAt: dueAt + timeLimits.reminders * DAY, isReminderDay: true };
  }
  if (status === 'under_review' && reviewStartedAt) {
    const startsAt = Date.parse(reviewStartedAt);
    return { waitingFor: 'reviewer', startsAt, endsAt: startsAt + timeLimits.manualReview * DAY };
  }
  if (status === 'in_progress' && sentBackAt) {
    const startsAt = Date.parse(sentBackAt);
    return { waitingFor: 'creator', startsAt, endsAt: startsAt + timeLimits.creatorFix * DAY };
  }
  return null;
}

/**
 * What has happened on its own because the brand didn't respond: reminders, then a manual review.
 * Returns null when nothing is due. The backend must save this before it reads or changes a campaign.
 */
export function overdueChanges(campaign: Campaign, now: number): { changes: Partial<Campaign>; log: Omit<Activity, 'id'>[] } | null {
  if (campaign.status !== 'awaiting_verification' || !campaign.submittedAt) return null;
  const dueAt = Date.parse(campaign.submittedAt) + timeLimits.brandCheck * DAY;
  const sent = campaign.reminders ?? [];
  const newlySent = reminderPlan
    .slice(sent.length)
    .filter(({ after }) => now >= dueAt + after)
    .map(({ title, after }) => ({ title, sentAt: new Date(dueAt + after).toISOString() }));
  const reviewAt = dueAt + timeLimits.reminders * DAY;
  if (newlySent.length === 0 && now < reviewAt) return null;

  const changes: Partial<Campaign> = { reminders: [...sent, ...newlySent] };
  const log = newlySent.map(({ title, sentAt }) => ({ message: `Reminder to the brand: ${title} (simulated)`, timestamp: sentAt }));
  if (now >= reviewAt) {
    const reviewStartedAt = new Date(reviewAt).toISOString();
    Object.assign(changes, { status: 'under_review', reviewStartedAt });
    log.push({ message: 'The brand did not respond, so DealSure started a manual review', timestamp: reviewStartedAt });
  }
  return { changes, log };
}

// ---------- Brand payment record ----------

/** How long each finished deal took from the work being sent in to the payment being released, in milliseconds. */
export function releaseTimes(completed: Campaign[]) {
  return completed.flatMap(({ submittedAt, endedAt }) => (submittedAt && endedAt ? [Date.parse(endedAt) - Date.parse(submittedAt)] : []));
}

export const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Works out a brand's record from all of its campaigns. */
export function brandRecord(campaigns: Campaign[], now: number): BrandRecord {
  const isRecent = (date?: string) => date !== undefined && Date.parse(date) > now - 365 * DAY;
  const ended = campaigns.filter(({ endedAt }) => isRecent(endedAt));
  const completed = ended.filter(({ status }) => status === 'completed');
  const times = releaseTimes(completed);
  return {
    completed: completed.length,
    // Ending a deal because the creator didn't deliver isn't held against the brand.
    cancelled: ended.filter((c) => c.status === 'cancelled' && c.endedBy === 'brand' && c.creatorName && (c.leaving ? c.leaving.by === 'brand' : !c.lockedAt)).length,
    missedReviews: campaigns.filter(({ reviewStartedAt }) => isRecent(reviewStartedAt)).length,
    releaseTime: times.length === 0 ? undefined : {
      average: average(times),
      fastest: Math.min(...times),
      slowest: Math.max(...times),
    },
  };
}

/** Works out a creator's record from all of its campaigns. */
export function creatorRecord(campaigns: Campaign[], now: number): CreatorRecord {
  const ended = campaigns.filter(({ endedAt }) => endedAt && Date.parse(endedAt) > now - 365 * DAY);
  const left = ended.filter(({ leaving }) => leaving?.by === 'creator');
  return {
    completed: ended.filter(({ status }) => status === 'completed').length,
    left: left.length,
    leftWithReason: left.filter(({ leaving }) => leaving?.reason).length,
  };
}

// ---------- Wording ----------

export function rupees(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatDate(date: string | number) {
  return new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** e.g. "6 days 4 hours" */
export function formatDuration(milliseconds: number) {
  const hours = Math.floor(Math.max(0, milliseconds) / HOUR);
  if (hours < 1) return 'less than 1 hour';
  if (hours < 24) return plural(hours, 'hour');
  const rest = hours % 24;
  return plural(Math.floor(hours / 24), 'day') + (rest ? ` ${plural(rest, 'hour')}` : '');
}

// ---------- Moving a campaign forward ----------

// Who may take each action, and at which stage.
const steps: Record<CampaignAction['type'], { by: UserRole[]; from: CampaignStatus[] }> = {
  join: { by: ['creator'], from: ['waiting'] },
  decline: { by: ['creator'], from: ['waiting'] },
  propose: { by: ['creator', 'brand'], from: ['accepted', 'payment_proposal'] },
  accept_proposal: { by: ['creator', 'brand'], from: ['payment_proposal'] },
  sign: { by: ['creator', 'brand'], from: ['signing'] },
  lock_payment: { by: ['brand'], from: ['payment_lock_pending'] },
  submit_work: { by: ['creator'], from: ['in_progress'] },
  verify: { by: ['brand'], from: ['awaiting_verification'] },
  raise_issue: { by: ['brand'], from: ['awaiting_verification'] },
  send_back: { by: ['brand'], from: ['awaiting_verification'] },
  release_payment: { by: ['brand'], from: ['awaiting_verification'] },
  review_approve: { by: ['reviewer'], from: ['under_review'] },
  review_send_back: { by: ['reviewer'], from: ['under_review'] },
  cancel: { by: ['creator', 'brand'], from: ['waiting', 'accepted', 'payment_proposal', 'signing', 'payment_lock_pending', 'in_progress', 'awaiting_verification', 'under_review'] },
};

export const finishedStatuses: CampaignStatus[] = ['completed', 'cancelled'];

/** Who can act next. Both sides may sign in any order. Empty when the deal is finished. */
export function nextMoves({ status, currentProposal, signatures }: Campaign): UserRole[] {
  switch (status) {
    case 'waiting':
    case 'accepted':
    case 'in_progress':
      return ['creator'];
    case 'payment_proposal':
      return [currentProposal?.proposedBy === 'creator' ? 'brand' : 'creator'];
    case 'signing':
      return (['brand', 'creator'] as const).filter((side) => !signatures?.[side]);
    case 'payment_lock_pending':
    case 'awaiting_verification':
      return ['brand'];
    case 'under_review':
      return ['reviewer'];
    default:
      return [];
  }
}

/** The five steps every deal goes through, as shown on screen. */
export const dealSteps = ['Agree', 'Lock', 'Deliver', 'Check', 'Release'];

/** How many of the five steps are done. */
export function stepsDone({ status, agreement, lockedAt }: Campaign) {
  if (status === 'completed') return 5;
  if (status === 'awaiting_verification' || status === 'under_review') return 3;
  if (lockedAt) return 2;
  return agreement ? 1 : 0;
}

export function paymentIsLocked({ status }: Pick<Campaign, 'status'>) {
  return status === 'in_progress' || status === 'awaiting_verification' || status === 'under_review';
}

/** The deadline day itself still counts as in time. */
export function deadlinePassed(deadline: string, now = Date.now()) {
  return now >= Date.parse(deadline) + 24 * 60 * 60 * 1000;
}

/** Returns the reason this side can't cancel right now, or null when it can. */
export function cancelProblem(campaign: Campaign, role: Role, now = Date.now()): string | null {
  if (finishedStatuses.includes(campaign.status)) return 'This campaign can no longer be cancelled.';
  if (campaign.status === 'waiting' && role === 'creator') return 'Only the brand can do this.';
  // Once payment is locked, cancelling returns it to the brand. The creator may always agree to that.
  if (!paymentIsLocked(campaign) || role === 'creator') return null;
  if (campaign.status === 'awaiting_verification') return 'Review the submitted work first: verify it or raise an issue.';
  if (campaign.status === 'under_review') return 'DealSure is reviewing the work, so the brand can no longer cancel.';
  if (Object.keys(campaign.submissions ?? {}).length > 0) {
    const timer = dealTimer(campaign, now);
    if (!timer) return 'The creator has already submitted work, so only they can cancel now.';
    if (now < timer.endsAt) return `The creator has until ${formatDate(timer.endsAt)} to fix the work. You can cancel after that if they haven't resubmitted.`;
    return null;
  }
  // Deals agreed before there was a contract have no terms for leaving early.
  if (!campaign.contract && !deadlinePassed(campaign.deadline, now)) return 'Payment is locked. You can cancel after the deadline if no work has been submitted.';
  return null;
}

// ---------- Leaving a signed deal ----------

/** The share of the price a side owes for leaving midway. */
const compensationShare = 0.1;

/** The reasons in clause 5 of the contract that one side can give by itself. */
export const leavingReasons: Record<LeavingReason, string> = {
  illness: 'A serious illness, an accident or a death in the immediate family',
  outside_control: 'Something outside my control stopped the work for more than 15 days',
  breach: 'The other side seriously broke the agreement and did not put it right in 7 days',
  law: 'Continuing would break the law',
};

/** Once work is submitted, clause 3 settles a disagreement, so "the other side broke it" no longer applies. */
export function leavingReasonsFor({ submissions }: Campaign) {
  return (Object.keys(leavingReasons) as LeavingReason[]).filter((reason) => reason !== 'breach' || !submissions);
}

/** The day the work is due, and whether that day is over. Only for deals the creator is working on. */
export function deliveryDue(campaign: Campaign, now: number) {
  const timer = dealTimer(campaign, now);
  if (timer) return { date: timer.endsAt, isLate: now >= timer.endsAt };
  const afterLock = Date.parse(campaign.lockedAt ?? '') + timeLimits.afterLateLock * DAY;
  // Payment that was locked late gives the creator longer than the deadline.
  if (afterLock > Date.parse(campaign.deadline) + DAY) return { date: afterLock, isLate: now >= afterLock };
  return { date: Date.parse(campaign.deadline), isLate: deadlinePassed(campaign.deadline, now) };
}

/** True when the creator's time to submit or resubmit the work is over. */
function isDeliveryLate(campaign: Campaign, now: number) {
  return campaign.status === 'in_progress' && campaign.lockedAt !== undefined && deliveryDue(campaign, now).isLate;
}

/** What cancelling means under the signed contract, or undefined when nothing has been signed by both sides. */
export function leavingOutcome(campaign: Campaign, role: Role, reason?: LeavingReason, now = Date.now()): Leaving | undefined {
  if (!campaign.agreement || !campaign.contract) return undefined;
  const compensation = Math.round((campaign.finalAmount ?? 0) * compensationShare);
  if (role === 'brand' && isDeliveryLate(campaign, now)) return { by: 'creator', isNotDelivered: true, compensation };
  return reason ? { by: role, reason, compensation: 0 } : { by: role, compensation };
}

// ---------- Profiles ----------

const text = (value: unknown, maxLength: number) => String(value ?? '').trim().slice(0, maxLength);
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isGstin = (value: string) => /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(value);

const emailProblem = 'Enter a valid email address.';
const gstinProblem = 'Enter a valid 15-character GSTIN, or leave it empty.';

export const noDetails: SignerDetails = { legalName: '', signerName: '', position: '', address: '', email: '', gstin: '' };

/** Takes a handle or a link to the profile, and returns the handle without its @. Returns null when it is neither. */
export function readHandle(platform: Platform, value: unknown): string | null {
  const typed = text(value, 300);
  const link = typed.match(new RegExp(`^(?:https?://)?(?:www\\.|m\\.)?${platform}\\.com/(?:add/)?([^?#]*)`, 'i'));
  // A YouTube link without an @ is a video or an old kind of address, not a handle.
  if (link && platform === 'YouTube' && !link[1].startsWith('@')) return null;
  const handle = link ? link[1].replace(/^@([^/]*).*$/, '$1').replace(/\/$/, '') : typed.replace(/^@/, '');
  return handle === '' && !link ? '' : /^[\p{L}\p{M}\p{N}._-]{1,30}$/u.test(handle) ? handle : null;
}

function readDetails(given: Partial<SignerDetails> | undefined, role: Role): SignerDetails {
  return {
    legalName: text(given?.legalName, 200),
    ...(role === 'brand' && { signerName: text(given?.signerName, 120), position: text(given?.position, 120) }),
    address: text(given?.address, 400),
    email: text(given?.email, 200),
    gstin: text(given?.gstin, 20).toUpperCase(),
  };
}

/** How long a bio or a company description can be. */
export const maxAboutLength = 1000;

type ProfileResult = { ok: true; changes: ProfileChanges } | { ok: false; error: string };

/** Cleans up and checks changes to a profile. Each part that is given has to be complete. */
export function readProfile(given: ProfileChanges, role: Role): ProfileResult {
  const changes: ProfileChanges = {};
  if (given.name !== undefined) {
    changes.name = text(given.name, 120);
    if (!changes.name) return { ok: false, error: role === 'brand' ? 'Enter your brand name.' : 'Enter your creator name.' };
  }
  if (given.handles !== undefined) {
    changes.handles = {};
    for (const platform of platforms) {
      const handle = readHandle(platform, given.handles?.[platform]);
      if (handle === null) return { ok: false, error: `Enter your ${platform} handle, such as @yourname.` };
      if (handle) changes.handles[platform] = handle;
    }
    if (role === 'creator' && Object.keys(changes.handles).length === 0) return { ok: false, error: 'Add at least one social handle.' };
  }
  if (given.details !== undefined) {
    changes.details = readDetails(given.details, role);
    const problem = signerProblem(changes.details, role);
    if (problem) return { ok: false, error: problem };
  }
  if (given.bio !== undefined) changes.bio = text(given.bio, maxAboutLength);
  if (given.description !== undefined) changes.description = text(given.description, maxAboutLength);
  return { ok: true, changes };
}

/** Checks the name and email someone signs up with. */
export function readNewAccount({ role, name = '', email = '' }: Partial<NewAccount>): ProfileResult {
  if (role !== 'creator' && role !== 'brand') return { ok: false, error: 'Choose a valid account type.' };
  const result = readProfile({ name }, role);
  if (!result.ok) return result;
  const contractEmail = text(email, 200).toLowerCase();
  if (!isEmail(contractEmail)) return { ok: false, error: emailProblem };
  return { ok: true, changes: { ...result.changes, details: { ...noDetails, email: contractEmail } } };
}

/** True when a profile has everything that deals and contracts are filled in from. Nobody can use a campaign before that. */
export function hasDetails({ name, handles, details }: Pick<Profile, 'name' | 'handles' | 'details'>, role: Role) {
  return Boolean(name) && !signerProblem(details, role) && (role === 'brand' || Object.keys(handles).length > 0);
}

// ---------- Signing ----------

/** Returns what is missing or wrong in the details a side signs with, or null when they are fine. */
export function signerProblem({ legalName, signerName, position, address, email, gstin }: SignerDetails, role: Role): string | null {
  if (!legalName) return role === 'brand' ? 'Enter the legal name of your business.' : 'Enter your full legal name.';
  if (role === 'brand' && !signerName) return 'Enter your full name.';
  if (role === 'brand' && !position) return 'Enter your position, such as Owner or Director.';
  if (address.length < 10) return 'Enter your full address, with the city and PIN code.';
  if (!isEmail(email)) return emailProblem;
  if (gstin && !isGstin(gstin)) return gstinProblem;
  return null;
}

const postSites: Record<Platform, { hosts: string[]; example: string }> = {
  YouTube: { hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'], example: 'https://youtu.be/...' },
  Instagram: { hosts: ['instagram.com', 'www.instagram.com'], example: 'https://www.instagram.com/reel/...' },
  Snapchat: { hosts: ['snapchat.com', 'www.snapchat.com', 'story.snapchat.com', 't.snapchat.com'], example: 'https://www.snapchat.com/...' },
};

/**
 * Tidies a link to a post, and returns null unless it leads to the platform itself. The other side opens this link,
 * so it must not be able to lead to a fake or harmful page.
 */
export function readPostLink(platform: Platform, value: unknown): string | null {
  const typed = text(value, 2000);
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return null;
  // YouTube's /redirect page sends people on to any other site.
  if (!postSites[platform].hosts.includes(url.hostname) || url.pathname.length < 2 || /^\/redirect\b/i.test(url.pathname)) return null;
  url.protocol = 'https:';
  return url.href;
}

/** What the backend names an uploaded image. */
export const isImageId = (value: unknown): value is string => typeof value === 'string' && /^img-[0-9a-f]{32}$/.test(value);

export type ActionResult =
  | { ok: true; changes: Partial<Campaign>; log: string[] }
  | { ok: false; error: string; status: number };

const done = (changes: Partial<Campaign>, ...log: string[]): ActionResult => ({ ok: true, changes, log });
const refuse = (error: string, status = 409): ActionResult => ({ ok: false, error, status });

/**
 * Decides what an action does to a campaign. It changes nothing itself: the backend saves `changes` and adds `log`.
 * The backend must first check that the user is this campaign's brand or creator (or, to join or decline, any creator),
 * or a reviewer.
 */
export function applyAction(campaign: Campaign, action: CampaignAction, user: Actor, now = Date.now()): ActionResult {
  const { role } = user;
  const timestamp = new Date(now).toISOString();
  const step = Object.hasOwn(steps, action.type) ? steps[action.type] : undefined;
  if (!step) return refuse('Unknown action.', 400);
  if (!step.by.includes(role)) return refuse(`Only the ${step.by[0]} can do this.`, 403);
  if (!step.from.includes(campaign.status)) return refuse('The campaign is not at the right stage for this step. Refresh and try again.');

  // Only used by steps that belong to the two sides of the deal.
  const side: Role = role === 'creator' ? 'creator' : 'brand';
  const party = role === 'creator' ? 'Creator' : 'Brand';
  const items = requiredDeliverables(campaign);
  const submissions = campaign.submissions ?? {};

  switch (action.type) {
    case 'join': {
      const { name: creatorName, handles = {} } = user;
      if (!creatorName) return refuse('Add your creator name to your profile first.', 400);
      const creatorHandles: Handles = {};
      for (const platform of workPlatforms(campaign)) {
        if (!handles[platform]) return refuse(`Add your ${platform} handle to your profile first.`, 400);
        creatorHandles[platform] = handles[platform];
      }
      if (campaign.terms && !action.agreesToTerms) return refuse("Tick the box to agree to the brand's terms and conditions.", 400);
      return done(
        { status: 'accepted', creatorName, creatorHandles, ...(campaign.terms && { termsAgreedAt: { ...campaign.termsAgreedAt, creator: timestamp } }) },
        `Creator ${creatorName} joined and accepted the campaign${campaign.terms ? " and the brand's terms and conditions" : ''}`,
      );
    }

    // The campaign stays open for other invited creators.
    case 'decline': {
      const message = `${user.name || user.username} declined the invitation`;
      return campaign.activityLog.some((entry) => entry.message === message) ? done({}) : done({}, message);
    }

    case 'propose': {
      const amount = Number(action.amount);
      if (!Number.isSafeInteger(amount) || amount <= 0) return refuse('Enter the price in whole rupees.', 400);
      if (campaign.status === 'accepted' && side !== 'creator') return refuse('The creator proposes payment terms first.', 403);
      if (campaign.currentProposal?.proposedBy === side) return refuse('Waiting for the other party to respond.');
      return done(
        { status: 'payment_proposal', currentProposal: { amount, note: text(action.note, 1000), proposedBy: side, proposedAt: timestamp } },
        `${party} proposed ${rupees(amount)}`,
      );
    }

    case 'accept_proposal': {
      const proposal = campaign.currentProposal;
      if (!proposal || proposal.proposedBy === side) return refuse('Only the other party can accept this proposal.', 403);
      const contract = buildContract({
        campaign,
        work: plannedTypes(campaign).map(({ platform, one, count }) => {
          const handle = campaign.creatorHandles?.[platform];
          return { platform, title: one, quantity: count, ...(handle && { account: `@${handle}` }) };
        }),
        price: proposal.amount,
        compensation: rupees(Math.round(proposal.amount * compensationShare)),
        compensationPercent: compensationShare * 100,
        days: timeLimits,
        rupees,
      });
      return done(
        { status: 'signing', finalAmount: proposal.amount, contract },
        `${party} accepted the proposal of ${rupees(proposal.amount)}`,
        'The contract is ready for both sides to sign',
      );
    }

    case 'sign': {
      if (campaign.signatures?.[side]) return refuse('You have already signed.');
      if (action.agrees !== true) return refuse('Tick the box to agree to the contract.', 400);
      const details = readDetails(action.details, side);
      const problem = signerProblem(details, side);
      if (problem) return refuse(problem, 400);
      const { drawing } = action;
      if (drawing !== undefined && (!/^[ML\d ]{60,30000}$/.test(drawing))) return refuse('Draw your full signature, or type it instead.', 400);

      const signature = { details, drawing, account: user.username, signedAt: timestamp };
      const signatures = { ...campaign.signatures, [side]: signature };
      const { brand, creator } = signatures;
      if (!brand || !creator) return done({ signatures }, `${party} signed the contract`);
      return done(
        { status: 'payment_lock_pending', signatures, agreement: { brandSignedAt: brand.signedAt, creatorSignedAt: creator.signedAt } },
        `${party} signed the contract`,
        'Agreement signed by both sides',
      );
    }

    case 'lock_payment':
      return done({ status: 'in_progress', lockedAt: timestamp }, `Brand locked ${rupees(campaign.finalAmount ?? 0)} in escrow`);

    case 'submit_work': {
      const next: Record<string, Submission> = {};
      for (const { id, title, platform } of items) {
        // Work that is already verified stays as it is.
        if (submissions[id]?.status === 'Verified') {
          next[id] = submissions[id];
          continue;
        }
        const given = action.work?.[id];
        if (!text(given?.link, 2000)) return refuse(`${title}: add the link to the post.`, 400);
        const link = readPostLink(platform, given?.link);
        if (!link) return refuse(`${title}: this link doesn't lead to ${platform}. It should look like ${postSites[platform].example}`, 400);
        if (!isImageId(given?.screenshotId)) return refuse(`${title}: upload a screenshot.`, 400);
        next[id] = { link, screenshotId: given.screenshotId, timestamp, status: 'Submitted' };
      }
      return done(
        { status: 'awaiting_verification', submissions: next, submittedAt: timestamp, sentBackAt: undefined, reminders: [] },
        'Creator submitted deliverables for verification',
      );
    }

    case 'verify':
    case 'raise_issue': {
      const item = items.find(({ id }) => id === action.itemId);
      if (!item || !submissions[item.id]) return refuse('Deliverable not found.', 404);
      const { issue: _oldIssue, ...submitted } = submissions[item.id];
      const review = (result: Pick<Submission, 'status' | 'issue'>) => ({ submissions: { ...submissions, [item.id]: { ...submitted, ...result } } });
      if (action.type === 'verify') return done(review({ status: 'Verified' }), `Brand verified ${item.title}`);
      const issue = text(action.issue, 500);
      if (!issue) return refuse('Explain what needs to change.', 400);
      return done(review({ status: 'Rejected', issue }), `Brand raised an issue with ${item.title}`);
    }

    case 'send_back': {
      const rejected = items.filter(({ id }) => submissions[id]?.status === 'Rejected').length;
      if (rejected === 0) return refuse('Raise an issue on at least one deliverable first.');
      return done({ status: 'in_progress', sentBackAt: timestamp, submittedAt: undefined }, `Brand requested changes on ${rejected} deliverable${rejected > 1 ? 's' : ''}`);
    }

    case 'release_payment':
      if (!items.every(({ id }) => submissions[id]?.status === 'Verified')) return refuse('Verify every deliverable before releasing payment.');
      return done(
        { status: 'completed', endedAt: timestamp, endedBy: role },
        `Brand approved deliverables and released ${rupees(campaign.finalAmount ?? 0)}`,
        'Campaign completed successfully',
      );

    case 'review_approve': {
      const verified = Object.entries(submissions).map(([id, { issue: _issue, ...submission }]) => [id, { ...submission, status: 'Verified' }]);
      return done(
        { status: 'completed', submissions: Object.fromEntries(verified), endedAt: timestamp, endedBy: role },
        `DealSure checked the work against the signed agreement and released ${rupees(campaign.finalAmount ?? 0)}`,
        'Campaign completed successfully',
      );
    }

    // Work the brand already verified stays verified.
    case 'review_send_back': {
      const issue = text(action.issue, 500);
      if (!issue) return refuse('Explain what needs to change.', 400);
      const unverified = Object.entries(submissions).filter(([, { status }]) => status !== 'Verified');
      if (unverified.length === 0) return refuse('The brand already verified all of the work, so the payment should be released.');
      const rejected = unverified.map(([id, submission]) => [id, { ...submission, status: 'Rejected', issue }]);
      return done(
        { status: 'in_progress', submissions: { ...submissions, ...Object.fromEntries(rejected) }, sentBackAt: timestamp, submittedAt: undefined },
        'DealSure checked the work and sent it back to the creator for changes',
      );
    }

    case 'cancel': {
      const problem = cancelProblem(campaign, side, now);
      if (problem) return refuse(problem);
      const { reason } = action;
      if (reason !== undefined && !leavingReasonsFor(campaign).includes(reason)) return refuse('Choose a reason from the list.', 400);
      const leaving = leavingOutcome(campaign, side, reason, now);
      const refund = paymentIsLocked(campaign) ? `. ${rupees(campaign.finalAmount ?? 0)} returned to the brand` : '';
      const ended = { status: 'cancelled', endedAt: timestamp, endedBy: role } as const;
      if (!leaving) return done(ended, `${party} cancelled the campaign${refund}`);
      const how = leaving.isNotDelivered ? 'ended the signed deal because the work was not delivered in time'
        : reason ? `left the signed deal and gave this reason: ${leavingReasons[reason]}` : 'left the signed deal midway';
      const owed = leaving.compensation ? [`The ${leaving.by} owes ${rupees(leaving.compensation)} in compensation under clause 6 of the contract`] : [];
      return done({ ...ended, leaving }, `${party} ${how}${refund}`, ...owed);
    }
  }
}
