// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAction, brandRecord, cancelProblem, creatorRecord, dealTimer, formatDuration, leavingReasonsFor, maxTermsLength, hasDetails, newCampaignProblem, nextMoves, noDetails, overdueChanges, readHandle, readNewAccount, readPostLink, readProfile } from '../shared/campaignRules.ts';
import { contractFingerprint, inWords } from '../shared/contract.ts';
import type { Campaign, CampaignAction, Role, SignerDetails, UserRole } from '../shared/types.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const start = Date.parse('2027-01-01T10:00:00.000Z');
const work = {
  'ig-story-0': { link: 'https://www.instagram.com/stories/alex/1', screenshotId: `img-${'a'.repeat(32)}` },
  'ig-story-1': { link: 'https://www.instagram.com/stories/alex/2', screenshotId: `img-${'b'.repeat(32)}` },
};

const newDeal = (): Campaign => ({
  id: 'CMP-TEST', name: 'Launch', brandName: 'Acme', deadline: '2027-01-31', platforms: ['Instagram'],
  deliverables: { Instagram: { story: 2 } }, status: 'waiting', activityLog: [],
});

/** Does an action the way the backend does: catch up first, then act. */
function act(deal: Campaign, role: UserRole, action: CampaignAction, now: number): Campaign {
  const current = catchUp(deal, now);
  const result = applyAction(current, action, { username: role, role, name: 'Alex', handles: { Instagram: 'alex' } }, now);
  if (!result.ok) throw new Error(result.error);
  return { ...current, ...result.changes };
}
const catchUp = (deal: Campaign, now: number): Campaign => ({ ...deal, ...overdueChanges(deal, now)?.changes });

const details: Record<Role, SignerDetails> = {
  brand: { legalName: 'Acme Retail', signerName: 'Riya Mehta', position: 'Owner', address: '12 Sample Road, Mumbai 400069', email: 'riya@acme.example' },
  creator: { legalName: 'Alex Fernandes', address: '48 Sample Lane, Mumbai 400050', email: 'alex@creator.example' },
};
const sign = (deal: Campaign, side: Role, now: number) => act(deal, side, { type: 'sign', details: details[side], agrees: true }, now);

function pricedDeal(deal = newDeal()) {
  deal = act(deal, 'creator', { type: 'join', agreesToTerms: true }, start);
  deal = act(deal, 'creator', { type: 'propose', amount: 50000 }, start);
  deal = act(deal, 'brand', { type: 'propose', amount: 45000 }, start + HOUR);
  return act(deal, 'creator', { type: 'accept_proposal' }, start + 2 * HOUR);
}
const signedDeal = () => sign(sign(pricedDeal(), 'brand', start + 2 * HOUR), 'creator', start + 3 * HOUR);
const lockedDeal = (now = start + 3 * HOUR) => act(signedDeal(), 'brand', { type: 'lock_payment' }, now);
const submittedDeal = () => act(lockedDeal(), 'creator', { type: 'submit_work', work }, start);
const verifyAll = (deal: Campaign, now: number) =>
  Object.keys(work).reduce((current, itemId) => act(current, 'brand', { type: 'verify', itemId }, now), deal);

test('payment can only be locked after both sides have signed, in any order', () => {
  const priced = pricedDeal();
  assert.equal(priced.status, 'signing');
  assert.equal(priced.finalAmount, 45000);
  assert.deepEqual(nextMoves(priced), ['brand', 'creator']);
  assert.throws(() => act(priced, 'brand', { type: 'lock_payment' }, start), /right stage/);

  const half = sign(priced, 'creator', start + 3 * HOUR);
  assert.equal(half.agreement, undefined);
  assert.deepEqual(nextMoves(half), ['brand']);
  assert.throws(() => sign(half, 'creator', start + 3 * HOUR), /already signed/);

  const signed = sign(half, 'brand', start + 4 * HOUR);
  assert.equal(signed.status, 'payment_lock_pending');
  assert.equal(Date.parse(signed.agreement!.creatorSignedAt), start + 3 * HOUR);
  assert.equal(Date.parse(signed.agreement!.brandSignedAt), start + 4 * HOUR);
});

test('nobody can sign without the tick box, their details and a real signature', () => {
  const trySign = (side: Role, change: Partial<SignerDetails>, rest: object = {}) => () =>
    act(pricedDeal(), side, { type: 'sign', details: { ...details[side], ...change }, agrees: true, ...rest }, start);
  assert.throws(trySign('brand', {}, { agrees: false }), /Tick the box/);
  assert.throws(trySign('brand', { signerName: ' ' }), /your full name/);
  assert.throws(trySign('creator', { address: 'Mumbai' }), /full address/);
  assert.throws(trySign('creator', { email: 'alex' }), /valid email/);
  assert.throws(trySign('brand', { gstin: '123' }), /GSTIN/);
  assert.throws(trySign('creator', {}, { drawing: 'M1 1' }), /Draw your full signature/);
  assert.throws(trySign('creator', {}, { drawing: `M1 1${'L2 2'.repeat(20)}" onload="x` }), /Draw your full signature/);
  assert.doesNotThrow(trySign('creator', {}, { drawing: `M1 1${'L2 2'.repeat(20)}` }));
});

test("the brand's terms need a tick from both sides and go into the contract word for word", () => {
  const terms = 'Send the script first.\n\n  • No competing brands 🚫\n**कृपया** समय पर पोस्ट करें';
  const plan = { name: 'Launch', deadline: '2027-01-31', platforms: ['Instagram' as const], deliverables: { Instagram: { story: 2 } } };
  assert.equal(newCampaignProblem(plan), null);
  assert.match(newCampaignProblem({ ...plan, terms })!, /Tick the box/);
  assert.equal(newCampaignProblem({ ...plan, terms, agreesToTerms: true }), null);
  assert.match(newCampaignProblem({ ...plan, terms: 'a'.repeat(maxTermsLength + 1), agreesToTerms: true })!, /Shorten/);

  const deal: Campaign = { ...newDeal(), terms };
  assert.throws(() => act(deal, 'creator', { type: 'join' }, start), /Tick the box/);
  const priced = pricedDeal(deal);
  assert.equal(Date.parse(priced.termsAgreedAt!.creator!), start);
  assert.equal(priced.contract!.brandTerms, terms);
  assert.match(priced.contract!.clauses.at(-1)!.items.at(-1)!.text, /conflict with clauses 2 to 6/);
  assert.equal(pricedDeal().contract!.brandTerms, '');
});

test('the fingerprint changes when anything agreed changes', async () => {
  const deal = signedDeal();
  const original = await contractFingerprint(deal);
  assert.match(original, /^[0-9a-f]{64}$/);
  assert.equal(await contractFingerprint(structuredClone(deal)), original);
  const changed = (change: (copy: Campaign) => void) => {
    const copy = structuredClone(deal);
    change(copy);
    return contractFingerprint(copy);
  };
  assert.notEqual(await changed((copy) => { copy.contract!.price = '₹45,001'; }), original);
  assert.notEqual(await changed((copy) => { copy.contract!.brandTerms = 'New term'; }), original);
  assert.notEqual(await changed((copy) => { copy.contract!.clauses[5].items[0].table!.rows[1].cells[0] = '₹0'; }), original);
  assert.notEqual(await changed((copy) => { copy.signatures!.creator!.details.legalName = 'Someone Else'; }), original);
});

test('before both have signed, either side can cancel and owes nothing', () => {
  const half = sign(pricedDeal(), 'creator', start + 3 * HOUR);
  for (const side of ['brand', 'creator'] as const) {
    const ended = act(half, side, { type: 'cancel' }, start + 4 * HOUR);
    assert.equal(ended.status, 'cancelled');
    assert.equal(ended.leaving, undefined);
  }
});

test('a side that leaves a signed deal owes 10%, unless it gives a reason the contract allows', () => {
  const leave = (side: Role, reason?: 'illness') => act(lockedDeal(), side, { type: 'cancel', reason }, start + DAY).leaving;
  assert.deepEqual(leave('creator'), { by: 'creator', compensation: 4500 });
  assert.deepEqual(leave('brand'), { by: 'brand', compensation: 4500 });
  assert.deepEqual(leave('creator', 'illness'), { by: 'creator', reason: 'illness', compensation: 0 });
  assert.throws(() => act(lockedDeal(), 'creator', { type: 'cancel', reason: 'bored' as never }, start + DAY), /from the list/);
});

test('once work is submitted the brand cannot leave, and clause 3 settles disagreements', () => {
  assert.match(cancelProblem(submittedDeal(), 'brand', start + DAY)!, /Review the submitted work/);
  assert.ok(!leavingReasonsFor(submittedDeal()).includes('breach'));
  assert.deepEqual(act(submittedDeal(), 'creator', { type: 'cancel' }, start + DAY).leaving, { by: 'creator', compensation: 4500 });
});

test('missing the deadline counts as the creator leaving, but only after a fair time to deliver', () => {
  const deadlineOver = Date.parse('2027-02-01T00:00:00.000Z');
  const brandCancels = (deal: Campaign, now: number) => act(deal, 'brand', { type: 'cancel' }, now).leaving;
  assert.equal(brandCancels(lockedDeal(), deadlineOver - 1)!.by, 'brand');
  assert.deepEqual(brandCancels(lockedDeal(), deadlineOver), { by: 'creator', isNotDelivered: true, compensation: 4500 });
  // Payment locked only after the deadline: the creator still gets 7 days.
  const lateLock = lockedDeal(deadlineOver + DAY);
  assert.equal(brandCancels(lateLock, deadlineOver + 8 * DAY - 1)!.by, 'brand');
  assert.equal(brandCancels(lateLock, deadlineOver + 8 * DAY)!.by, 'creator');
});

test("the creator's record shows deals left midway", () => {
  const deals = [
    act(lockedDeal(), 'creator', { type: 'cancel' }, start + DAY),
    act(lockedDeal(), 'creator', { type: 'cancel', reason: 'illness' }, start + DAY),
    act(lockedDeal(), 'brand', { type: 'cancel' }, start + DAY),
    act(pricedDeal(), 'creator', { type: 'cancel' }, start + DAY),
    act(submittedDeal(), 'reviewer', { type: 'review_approve' }, start + 8 * DAY),
  ];
  assert.deepEqual(creatorRecord(deals, start + 10 * DAY), { completed: 1, left: 2, leftWithReason: 1 });
  assert.equal(brandRecord(deals, start + 10 * DAY).cancelled, 1);
});

test('prices are written in Indian words', () => {
  assert.equal(inWords(125000), 'One Lakh Twenty-Five Thousand');
  assert.equal(inWords(45001), 'Forty-Five Thousand One');
  assert.equal(inWords(12345678), 'One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight');
  assert.throws(() => act(act(newDeal(), 'creator', { type: 'join' }, start), 'creator', { type: 'propose', amount: 99.5 }, start), /whole rupees/);
});

test('nothing happens on its own during the first 7 days', () => {
  assert.equal(overdueChanges(submittedDeal(), start + 7 * DAY - 1), null);
  assert.equal(dealTimer(submittedDeal(), start + DAY)!.endsAt, start + 7 * DAY);
});

test('the reminder day sends 3 emails and 1 call, at their own times', () => {
  const sentAfter = (hours: number) => catchUp(submittedDeal(), start + 7 * DAY + hours * HOUR).reminders!.map(({ title }) => title);
  assert.deepEqual(sentAfter(0), ['Email 1 of 3']);
  assert.deepEqual(sentAfter(8), ['Email 1 of 3', 'Email 2 of 3']);
  assert.deepEqual(sentAfter(12), ['Email 1 of 3', 'Email 2 of 3', 'Phone call']);
  assert.deepEqual(sentAfter(23), ['Email 1 of 3', 'Email 2 of 3', 'Phone call', 'Email 3 of 3']);
});

test('reminders are not sent twice', () => {
  const deal = catchUp(submittedDeal(), start + 7 * DAY + 9 * HOUR);
  assert.equal(overdueChanges(deal, start + 7 * DAY + 9 * HOUR), null);
  assert.equal(catchUp(deal, start + 7 * DAY + 23 * HOUR).reminders!.length, 4);
});

test('the brand can still respond on the reminder day', () => {
  const now = start + 7 * DAY + 20 * HOUR;
  const deal = act(verifyAll(submittedDeal(), now), 'brand', { type: 'release_payment' }, now);
  assert.equal(deal.status, 'completed');
  assert.equal(deal.reviewStartedAt, undefined);
});

test('after 8 days a manual review starts, even if nobody opened the app until later', () => {
  const deal = catchUp(submittedDeal(), start + 30 * DAY);
  assert.equal(deal.status, 'under_review');
  assert.equal(Date.parse(deal.reviewStartedAt!), start + 8 * DAY);
  assert.equal(deal.reminders!.length, 4);
});

test('during a manual review only the reviewer decides', () => {
  const now = start + 8 * DAY;
  assert.throws(() => act(submittedDeal(), 'brand', { type: 'verify', itemId: 'ig-story-0' }, now));
  assert.throws(() => act(submittedDeal(), 'brand', { type: 'cancel' }, now), /no longer cancel/);
  assert.throws(() => act(submittedDeal(), 'creator', { type: 'review_approve' }, now), /Only the reviewer/);
  const deal = act(submittedDeal(), 'reviewer', { type: 'review_approve' }, now);
  assert.equal(deal.status, 'completed');
  assert.equal(deal.endedBy, 'reviewer');
  assert.ok(Object.values(deal.submissions!).every(({ status }) => status === 'Verified'));
});

test('a reviewer cannot step in before the review starts', () => {
  assert.throws(() => act(submittedDeal(), 'reviewer', { type: 'review_approve' }, start + 7 * DAY));
});

test('a reviewer can send work back, keeping what the brand verified', () => {
  const partly = act(submittedDeal(), 'brand', { type: 'verify', itemId: 'ig-story-0' }, start + DAY);
  assert.throws(() => act(partly, 'reviewer', { type: 'review_send_back', issue: ' ' }, start + 8 * DAY), /Explain/);
  const deal = act(partly, 'reviewer', { type: 'review_send_back', issue: 'Second story is missing' }, start + 8 * DAY);
  assert.equal(deal.status, 'in_progress');
  assert.equal(deal.submissions!['ig-story-0'].status, 'Verified');
  assert.equal(deal.submissions!['ig-story-1'].issue, 'Second story is missing');
});

function sentBackDeal() {
  const flagged = act(submittedDeal(), 'brand', { type: 'raise_issue', itemId: 'ig-story-1', issue: 'Private link' }, start + 2 * DAY);
  return act(flagged, 'brand', { type: 'send_back' }, start + 2 * DAY);
}

test('sending work back stops the brand countdown, and resubmitting restarts it', () => {
  const back = sentBackDeal();
  assert.equal(overdueChanges(back, start + 60 * DAY), null);
  const again = act(back, 'creator', { type: 'submit_work', work }, start + 4 * DAY);
  assert.equal(dealTimer(again, start + 4 * DAY)!.endsAt, start + 11 * DAY);
  assert.equal(catchUp(again, start + 10 * DAY).status, 'awaiting_verification');
  assert.deepEqual(again.reminders, []);
});

test('the brand gets its money back only if the creator does not fix the work in 7 days', () => {
  const back = sentBackDeal();
  assert.match(cancelProblem(back, 'brand', start + 9 * DAY - 1)!, /You can cancel after that/);
  assert.equal(cancelProblem(back, 'brand', start + 9 * DAY), null);
  assert.equal(act(back, 'brand', { type: 'cancel' }, start + 9 * DAY).status, 'cancelled');
  assert.equal(act(back, 'creator', { type: 'submit_work', work }, start + 9 * DAY).status, 'awaiting_verification');
});

test('the brand record counts only what the brand is responsible for', () => {
  const release = (days: number) => act(verifyAll(submittedDeal(), start + days * DAY), 'brand', { type: 'release_payment' }, start + days * DAY);
  const joined = act(newDeal(), 'creator', { type: 'join', creatorName: 'Alex' }, start);
  const deals = [
    release(1),
    release(3),
    act(submittedDeal(), 'reviewer', { type: 'review_approve' }, start + 8 * DAY),
    act(joined, 'brand', { type: 'cancel' }, start),
    act(joined, 'creator', { type: 'cancel' }, start),
    act(newDeal(), 'brand', { type: 'cancel' }, start),
    act(sentBackDeal(), 'brand', { type: 'cancel' }, start + 9 * DAY),
  ];
  const record = brandRecord(deals, start + 10 * DAY);
  assert.deepEqual(record, { completed: 3, cancelled: 1, missedReviews: 1, releaseTime: { average: 4 * DAY, fastest: DAY, slowest: 8 * DAY } });
  assert.deepEqual(brandRecord(deals, start + 400 * DAY), { completed: 0, cancelled: 0, missedReviews: 0, releaseTime: undefined });
});

test('durations read naturally', () => {
  assert.equal(formatDuration(6 * DAY + 4 * HOUR), '6 days 4 hours');
  assert.equal(formatDuration(DAY), '1 day');
  assert.equal(formatDuration(HOUR), '1 hour');
  assert.equal(formatDuration(1000), 'less than 1 hour');
});

test('joining uses the name and handles from the profile, for the platforms that have work', () => {
  const join = (actor: object, deal = newDeal()) => applyAction(deal, { type: 'join' }, { username: 'alex', role: 'creator', ...actor }, start);
  assert.deepEqual(join({ name: 'Alex' }), { ok: false, status: 400, error: 'Add your Instagram handle to your profile first.' });
  assert.match((join({ handles: { Instagram: 'alex' } }) as { error: string }).error, /creator name/);
  // YouTube was chosen without any work, so no YouTube handle is needed and none is shared.
  const joined = join({ name: 'Alex', handles: { Instagram: 'alex', Snapchat: 'private' } }, { ...newDeal(), platforms: ['YouTube', 'Instagram'] });
  assert.ok(joined.ok);
  assert.equal(joined.changes.creatorName, 'Alex');
  assert.deepEqual(joined.changes.creatorHandles, { Instagram: 'alex' });
});

test('the contract names the account, and the fingerprint covers it', async () => {
  const deal = signedDeal();
  assert.deepEqual(deal.contract!.work, [{ platform: 'Instagram', title: 'Story', quantity: 2, account: '@alex' }]);
  assert.match(deal.contract!.clauses[0].items[0].text, /on the accounts and by the date shown there\. The Creator confirms/);
  const changed = structuredClone(deal);
  changed.contract!.work[0].account = '@someone';
  assert.notEqual(await contractFingerprint(changed), await contractFingerprint(deal));
  // A creator who joined before handles existed still gets a contract that reads properly.
  const { creatorHandles, ...older } = act(act(newDeal(), 'creator', { type: 'join' }, start), 'creator', { type: 'propose', amount: 100 }, start);
  assert.ok(creatorHandles);
  const { contract } = act(older, 'brand', { type: 'accept_proposal' }, start);
  assert.equal(contract!.work[0].account, undefined);
  assert.match(contract!.clauses[0].items[0].text, /“The deal” by the date shown there\.$/);
});

test('a handle can be typed or pasted as a link', () => {
  assert.equal(readHandle('Instagram', ' @alex.creates '), 'alex.creates');
  assert.equal(readHandle('Instagram', 'https://www.instagram.com/alex_1/?hl=en'), 'alex_1');
  assert.equal(readHandle('YouTube', 'youtube.com/@alex/videos'), 'alex');
  assert.equal(readHandle('YouTube', '@हिंदीचैनल'), 'हिंदीचैनल');
  assert.equal(readHandle('Snapchat', 'https://www.snapchat.com/add/alex'), 'alex');
  assert.equal(readHandle('Instagram', ''), '');
  for (const [platform, wrong] of [
    ['Instagram', 'https://www.instagram.com/p/abc123/'], ['Instagram', 'https://youtube.com/@alex'], ['Instagram', 'two words'], ['Instagram', 'https://instagram.com/'],
    ['YouTube', 'https://www.youtube.com/watch?v=abc'], ['YouTube', 'https://www.youtube.com/channel/UC123'], ['Instagram', '"><script>'],
  ] as const) assert.equal(readHandle(platform, wrong), null, wrong);
});

test('sign-up asks only for a role, a name and an email', () => {
  const error = (given: object) => {
    const result = readNewAccount(given);
    return result.ok ? '' : result.error;
  };
  assert.match(error({ role: 'reviewer', name: 'Me', email: 'a@b.example' }), /account type/);
  assert.match(error({ role: 'brand', email: 'a@b.example' }), /brand name/);
  assert.match(error({ role: 'creator', name: 'Alex', email: 'alex' }), /valid email/);
  assert.deepEqual(readNewAccount({ role: 'creator', name: ' Alex ', email: ' Alex@B.example ' }), { ok: true, changes: { name: 'Alex', details: { ...noDetails, email: 'alex@b.example' } } });
});

const creatorDetails = { legalName: 'Alex Fernandes', address: '48 Sample Lane, Mumbai 400050', email: 'a@b.example', gstin: '' };
const brandDetails = { legalName: 'Acme Ltd', signerName: 'Riya', position: 'Owner', address: '12 Sample Road, Mumbai 400069', email: 'r@b.example', gstin: '' };

test('an account is ready only once every detail that deals need is there', () => {
  const creator = { name: 'Alex', handles: { YouTube: 'alex' }, details: creatorDetails };
  assert.ok(hasDetails(creator, 'creator'));
  assert.ok(!hasDetails({ ...creator, handles: {} }, 'creator'));
  assert.ok(!hasDetails({ ...creator, name: '' }, 'creator'));
  assert.ok(!hasDetails({ ...creator, details: { ...creatorDetails, address: '' } }, 'creator'));
  assert.ok(hasDetails({ name: 'Acme', handles: {}, details: brandDetails }, 'brand'));
  assert.ok(!hasDetails({ name: 'Acme', handles: {}, details: { ...brandDetails, position: '' } }, 'brand'));
});

test('saving a profile changes only what was given, and what is given has to be complete', () => {
  const error = (given: object, role: 'brand' | 'creator' = 'creator') => {
    const result = readProfile(given, role);
    return result.ok ? '' : result.error;
  };
  assert.deepEqual(readProfile({ handles: { Instagram: '@alex', YouTube: '' } }, 'creator'), { ok: true, changes: { handles: { Instagram: 'alex' } } });
  assert.match(error({ handles: { Instagram: '' } }), /at least one social handle/);
  assert.equal(error({ details: creatorDetails }), '');
  assert.match(error({ details: { ...creatorDetails, address: 'Mumbai' } }), /full address/);
  assert.match(error({ details: { ...creatorDetails, gstin: '12' } }), /GSTIN/);
  assert.match(error({ name: '  ' }, 'brand'), /brand name/);
});

test('a brand sees who declined by name, never by the email they sign in with', () => {
  const result = applyAction(newDeal(), { type: 'decline' }, { username: 'alex@b.example', role: 'creator', name: 'Alex' }, start);
  assert.deepEqual(result.ok && result.log, ['Alex declined the invitation']);
});

test('a link to a post has to lead to the agreed platform', () => {
  assert.equal(readPostLink('Instagram', ' https://www.instagram.com/reel/abc/?igsh=1 '), 'https://www.instagram.com/reel/abc/?igsh=1');
  assert.equal(readPostLink('Instagram', 'instagram.com/p/abc'), 'https://instagram.com/p/abc');
  assert.equal(readPostLink('YouTube', 'http://youtu.be/abc'), 'https://youtu.be/abc');
  assert.equal(readPostLink('YouTube', 'https://m.youtube.com/shorts/abc'), 'https://m.youtube.com/shorts/abc');
  assert.equal(readPostLink('Snapchat', 'https://www.snapchat.com/spotlight/abc'), 'https://www.snapchat.com/spotlight/abc');
  for (const [platform, harmful] of [
    ['Instagram', 'javascript:alert(1)'], ['Instagram', 'data:text/html,<script>1</script>'], ['Instagram', 'file:///etc/passwd'],
    ['Instagram', 'https://instagram.com.evil.example/p/abc'], ['Instagram', 'https://evil.example/instagram.com/p/abc'], ['Instagram', 'https://instagram.com@evil.example/p/abc'],
    ['Instagram', 'https://l.instagram.com/?u=https%3A%2F%2Fevil.example'], ['Instagram', 'https://instagram.com:8080/p/abc'], ['Instagram', 'https://xn--nstagram-skb.com/p/abc'],
    ['YouTube', 'https://www.youtube.com/redirect?q=https://evil.example'], ['YouTube', 'https://www.instagram.com/p/abc'], ['Instagram', 'https://www.instagram.com/'], ['Instagram', ''],
  ] as const) assert.equal(readPostLink(platform, harmful), null, harmful);
});

test('work needs a link and an uploaded screenshot for every item', () => {
  const submit = (item: object) => act(lockedDeal(), 'creator', { type: 'submit_work', work: { ...work, 'ig-story-1': { ...work['ig-story-1'], ...item } } }, start);
  assert.throws(() => submit({ link: '' }), /Story 2: add the link/);
  assert.throws(() => submit({ link: 'https://example.com/2' }), /Story 2: this link doesn't lead to Instagram/);
  assert.throws(() => submit({ screenshotId: '' }), /Story 2: upload a screenshot/);
  assert.throws(() => submit({ screenshotId: '../../secret' }), /upload a screenshot/);
  assert.equal(submit({}).submissions!['ig-story-1'].screenshotId, work['ig-story-1'].screenshotId);
});
