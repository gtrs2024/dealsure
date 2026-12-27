// Works out what a dashboard shows. Everything comes from the person's own deals, so nothing has to be stored for it.
import { average, dealTimer, deadlinePassed, deliveryDue, finishedStatuses, paymentIsLocked, releaseTimes, rupees } from './campaignRules.ts';
import type { Campaign, Role } from './types.ts';

export const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The name of whoever is on the other side of a deal. */
export const partnerName = ({ brandName, creatorName }: Campaign, role: Role) => (role === 'brand' ? creatorName ?? 'The creator' : brandName);

export const totalPrice = (campaigns: Campaign[]) => campaigns.reduce((total, { finalAmount }) => total + (finalAmount ?? 0), 0);

// ---------- Money by month ----------

export interface Month {
  /** The deals whose payment was released in this month, oldest first. */
  deals: Campaign[];
  total: number;
}

const isPaid = ({ status, endedAt }: Campaign) => status === 'completed' && endedAt !== undefined;
const yearOf = ({ endedAt }: Campaign) => new Date(endedAt!).getFullYear();

/** The twelve months of a year, in the time zone of whoever is looking. */
export function monthsOf(campaigns: Campaign[], year: number): Month[] {
  const paid = campaigns.filter((campaign) => isPaid(campaign) && yearOf(campaign) === year).sort((a, b) => Date.parse(a.endedAt!) - Date.parse(b.endedAt!));
  return monthNames.map((_, month) => {
    const deals = paid.filter(({ endedAt }) => new Date(endedAt!).getMonth() === month);
    return { deals, total: totalPrice(deals) };
  });
}

/** Every year from the first payment until now. Empty before the first payment. */
export function paidYears(campaigns: Campaign[], now: number): number[] {
  const paid = campaigns.filter(isPaid).map(yearOf);
  if (paid.length === 0) return [];
  const first = Math.min(...paid);
  return Array.from({ length: Math.max(new Date(now).getFullYear(), ...paid) - first + 1 }, (_, index) => first + index);
}

/** What stands out in a year, or null when nothing was paid in it. */
export function yearFacts(months: Month[]) {
  const deals = months.flatMap((month) => month.deals);
  if (deals.length === 0) return null;
  const times = releaseTimes(deals);
  return {
    count: deals.length,
    averagePrice: Math.round(totalPrice(deals) / deals.length),
    bestMonth: months.reduce((best, { total }, index) => (total > months[best].total ? index : best), 0),
    releaseTime: times.length > 0 ? average(times) : undefined,
  };
}

/** Round amounts for the lines behind a chart, from zero to just above the highest month. */
export function chartLines(highest: number): number[] {
  const gaps = 4;
  for (let size = 1; ; size *= 10) {
    const step = [1, 2, 2.5, 5].map((times) => times * size).find((candidate) => Number.isInteger(candidate) && candidate * gaps >= highest);
    if (step) return Array.from({ length: gaps + 1 }, (_, index) => index * step);
  }
}

// ---------- What comes next ----------

export interface NextDate {
  campaign: Campaign;
  date: number;
  isLate: boolean;
  title: string;
  detail: string;
}

function nextDate(campaign: Campaign, role: Role, now: number): Omit<NextDate, 'campaign' | 'detail'> {
  const isCreator = role === 'creator';
  const partner = partnerName(campaign, role);

  if (campaign.status === 'in_progress') {
    const due = deliveryDue(campaign, now);
    if (due.isLate) return { ...due, title: isCreator ? 'Your work is late' : `${partner} is late with the work` };
    if (campaign.sentBackAt) return { ...due, title: isCreator ? 'Send in the changes' : `${partner} must send in the changes` };
    return { ...due, title: isCreator ? 'Send in your work' : `${partner} must send in the work` };
  }

  const timer = dealTimer(campaign, now);
  if (timer) {
    const title = timer.waitingFor === 'reviewer' ? 'DealSure decides about the payment'
      : timer.isReminderDay ? (isCreator ? `DealSure steps in if ${partner} doesn't respond` : 'DealSure steps in if you don\'t respond')
      : isCreator ? `${partner} must check your work` : 'Last day to check the work';
    return { date: timer.endsAt, isLate: now >= timer.endsAt, title };
  }

  const isLate = deadlinePassed(campaign.deadline, now);
  return { date: Date.parse(campaign.deadline), isLate, title: isLate ? 'The deadline has passed' : 'Campaign deadline' };
}

/** The next date in each open deal, soonest first. */
export function comingUp(campaigns: Campaign[], role: Role, now: number): NextDate[] {
  return campaigns
    .filter(({ status }) => !finishedStatuses.includes(status))
    .map((campaign) => {
      const { status, name, finalAmount } = campaign;
      const stage = paymentIsLocked(campaign) ? `${rupees(finalAmount ?? 0)} locked`
        : status === 'waiting' ? 'no creator yet'
        : status === 'signing' ? 'contract not signed by both yet'
        : status === 'payment_lock_pending' ? 'payment not locked yet'
        : 'price not agreed yet';
      return { campaign, ...nextDate(campaign, role, now), detail: `${name}, ${stage}` };
    })
    .sort((a, b) => a.date - b.date);
}

// ---------- What happened ----------

export interface Event {
  id: string;
  campaign: Campaign;
  text: string;
  timestamp: string;
  /** Whether the person reading it did this. */
  isOwn: boolean;
}

/** These always follow a line that already says it. */
const repeats = ['The contract is ready for both sides to sign', 'Agreement signed by both sides', 'Campaign completed successfully'];

/** Rewrites a line of the activity log for the person reading it, e.g. "Creator proposed ₹500" becomes "You offered ₹500 to Acme". */
export function eventText(message: string, campaign: Campaign, role: Role): string {
  // Starts with the creator's own name, which could be anything.
  if (message.endsWith(' declined the invitation')) return message;
  const who = (side: Role) => (side === role ? 'You' : partnerName(campaign, role));
  if (message === 'Campaign created') return `${who('brand')} created the campaign`;
  const joined = `Creator ${campaign.creatorName} joined`;
  if (message.startsWith(joined)) return `${who('creator')} joined${message.slice(joined.length)}`;

  const [, party, rest] = message.match(/^(?:The )?(brand|creator) (.*)$/i) ?? [];
  if (!party) return message;
  const side = party.toLowerCase() as Role;
  const isMine = side === role;
  const plain = rest
    .replace(/^proposed (\S+)$/, (_, amount) => `offered ${amount}${isMine ? ` to ${partnerName(campaign, role)}` : ''}`)
    .replace(/^accepted the proposal of /, 'accepted ')
    .replace(/^locked (\S+) in escrow$/, 'locked $1')
    .replace(/^submitted deliverables for verification$/, 'sent in the work')
    .replace(/^requested changes /, 'asked for changes ')
    .replace(/^approved deliverables and released (\S+)$/, (_, amount) => `released ${amount} to ${isMine ? partnerName(campaign, role) : 'you'}`);
  return `${who(side)} ${isMine ? plain.replace(/^owes /, 'owe ') : plain}`;
}

function isOwnStep(message: string, role: Role) {
  // Starts with a creator's name, which could be anything.
  if (message.endsWith(' declined the invitation')) return false;
  // Not responding isn't a step: DealSure took that one.
  return message === 'Campaign created' ? role === 'brand' : new RegExp(`^(the )?${role} (?!did not respond)`, 'i').test(message);
}

/** Everything that happened in all deals, newest first. */
export function recentEvents(campaigns: Campaign[], role: Role): Event[] {
  return campaigns
    .flatMap((campaign) => campaign.activityLog
      // Who else said no is for the brand.
      .filter(({ message }) => !repeats.includes(message) && (role === 'brand' || !message.endsWith(' declined the invitation')))
      .map(({ id, message, timestamp }) => ({ id: `${campaign.id}-${id}`, campaign, text: eventText(message, campaign, role), timestamp, isOwn: isOwnStep(message, role) })))
    .reverse()
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
}

/** The latest thing the other side, or DealSure, did between two looks at the same deals. */
export function newsSince(before: Campaign[], after: Campaign[], role: Role): Event | undefined {
  const known = new Set(recentEvents(before, role).map(({ id }) => id));
  // A deal that is new in the list isn't news: this person has just made or joined it.
  const isKnownDeal = ({ id }: Campaign) => before.some((campaign) => campaign.id === id);
  return recentEvents(after.filter(isKnownDeal), role).find(({ id, isOwn }) => !isOwn && !known.has(id));
}
