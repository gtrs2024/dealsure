// The exact shape of everything the server accepts. Anything extra, missing, too long or of the wrong kind is refused before it is used.
import { z } from 'zod';
import { maxEach } from '../shared/campaignRules.ts';

const text = (max: number) => z.string().max(max);
const id = z.string().max(60);
const count = z.int().min(0).max(maxEach);
const reason = z.enum(['illness', 'outside_control', 'breach', 'law']);

const details = z.strictObject({
  legalName: text(300), signerName: text(300).optional(), position: text(300).optional(), address: text(1000), email: text(300), gstin: text(40).optional(),
});

export const newAccount = z.strictObject({ role: z.enum(['creator', 'brand']), name: text(300), email: text(300), password: text(200) });
export const login = z.strictObject({ email: text(300), password: text(200) });
export const passwordChange = z.strictObject({ currentPassword: text(200), newPassword: text(200) });
export const passwordOnly = z.strictObject({ password: text(200) });
export const settings = z.strictObject({ emailNotifications: z.boolean() });

export const profileChanges = z.strictObject({
  name: text(300),
  handles: z.strictObject({ YouTube: text(300), Instagram: text(300), Snapchat: text(300) }).partial(),
  details,
  bio: text(5000),
  description: text(5000),
}).partial();

export const newCampaign = z.strictObject({
  name: text(200),
  deadline: z.iso.date(),
  platforms: z.array(z.enum(['YouTube', 'Instagram', 'Snapchat'])).max(3),
  deliverables: z.strictObject({
    YouTube: z.strictObject({ shorts: count, longVideo: count }).partial(),
    Instagram: z.strictObject({ reels: count, story: count, post: count, communityPost: count }).partial(),
    Snapchat: z.strictObject({ story: count, highlights: count }).partial(),
  }).partial(),
  // The rules explain what is wrong when these are a little too long.
  terms: text(30_000).optional(),
  agreesToTerms: z.boolean().optional(),
});

const step = <T extends string, S extends z.ZodRawShape>(type: T, shape?: S) => z.strictObject({ type: z.literal(type), ...(shape as S) });

export const action = z.discriminatedUnion('type', [
  step('join', { agreesToTerms: z.boolean().optional() }),
  step('decline'),
  step('propose', { amount: z.number().max(1e12), note: text(5000).optional() }),
  step('accept_proposal'),
  step('sign', { details, drawing: text(30_000).optional(), agrees: z.boolean() }),
  step('lock_payment'),
  step('submit_work', { work: z.record(z.string().regex(/^[a-z]+-[a-z]+-\d{1,3}$/), z.strictObject({ link: text(3000), screenshotId: text(60) })) }),
  step('verify', { itemId: id }),
  step('raise_issue', { itemId: id, issue: text(2000) }),
  step('send_back'),
  step('release_payment'),
  step('review_approve'),
  step('review_send_back', { issue: text(2000) }),
  step('cancel', { reason: reason.optional() }),
]);

export const newImage = z.strictObject({ image: z.string() });
