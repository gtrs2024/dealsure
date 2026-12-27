// Checks the numbers, dates and events on the dashboard.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartLines, comingUp, eventText, monthsOf, newsSince, paidYears, recentEvents, yearFacts } from '../shared/overview.ts';
import type { Campaign } from '../shared/types.ts';

const DAY = 24 * 60 * 60 * 1000;
const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour).toISOString();
const now = Date.parse(at(2026, 12, 27));
const deal = (changes: Partial<Campaign>): Campaign => ({
  id: 'CMP-1', name: 'Launch', brandName: 'Acme', creatorName: 'Alex', deadline: '2027-01-31', platforms: ['Instagram'],
  deliverables: { Instagram: { reels: 1 } }, status: 'waiting', activityLog: [], ...changes,
});
const paid = (finalAmount: number, endedAt: string, submittedAt?: string) => deal({ status: 'completed', finalAmount, endedAt, submittedAt });

test('money lands in the month the payment was released', () => {
  const deals = [paid(300, at(2026, 12, 31, 23)), paid(100, at(2026, 1, 1, 0)), paid(200, at(2026, 12, 2)), paid(50, at(2025, 12, 31, 23))];
  const months = monthsOf(deals, 2026);
  assert.deepEqual(months.map(({ total }) => total), [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 500]);
  assert.deepEqual(months[11].deals.map(({ finalAmount }) => finalAmount), [200, 300], 'oldest first');
  assert.equal(monthsOf(deals, 2025)[11].total, 50);
});

test('only released payments count as money', () => {
  const others = (['in_progress', 'awaiting_verification', 'under_review', 'cancelled'] as const).map((status) => deal({ status, finalAmount: 900, endedAt: status === 'cancelled' ? at(2026, 5, 5) : undefined }));
  assert.equal(yearFacts(monthsOf(others, 2026)), null);
  assert.deepEqual(paidYears(others, now), []);
});

test('the years run from the first payment until now', () => {
  assert.deepEqual(paidYears([paid(1, at(2024, 6, 1))], now), [2024, 2025, 2026]);
  assert.deepEqual(paidYears([paid(1, at(2026, 6, 1))], Date.parse(at(2027, 1, 1))), [2026, 2027]);
});

test('the facts of a year', () => {
  const facts = yearFacts(monthsOf([paid(100, at(2026, 3, 4), at(2026, 3, 2)), paid(201, at(2026, 8, 5), at(2026, 8, 1)), paid(200, at(2026, 8, 9))], 2026))!;
  assert.deepEqual(facts, { count: 3, averagePrice: 167, bestMonth: 7, releaseTime: 3 * DAY });
});

test('the lines behind the chart are round and always reach the highest month', () => {
  assert.deepEqual(chartLines(85000), [0, 25000, 50000, 75000, 100000]);
  assert.deepEqual(chartLines(1), [0, 1, 2, 3, 4]);
  for (const highest of [3, 9, 45, 999, 1001, 123456, 98765432, Number.MAX_SAFE_INTEGER]) {
    const lines = chartLines(highest);
    assert.ok(lines[4] >= highest && lines[4] <= Math.max(4, highest * 2.5) && lines.every(Number.isInteger), String(highest));
  }
});

test('each open deal shows its next date, soonest first', () => {
  const locked = { finalAmount: 500, lockedAt: at(2026, 12, 20) };
  const titles = (role: 'brand' | 'creator', changes: Partial<Campaign>, time = now) => comingUp([deal(changes)], role, time).map(({ title, detail, isLate }) => [title, detail, isLate]);
  assert.deepEqual(titles('creator', { status: 'in_progress', ...locked }), [['Send in your work', 'Launch, ₹500 locked', false]]);
  assert.deepEqual(titles('brand', { status: 'in_progress', ...locked }), [['Alex must send in the work', 'Launch, ₹500 locked', false]]);
  assert.equal(titles('creator', { status: 'in_progress', ...locked, sentBackAt: at(2026, 12, 26) })[0][0], 'Send in the changes');
  assert.deepEqual(titles('creator', { status: 'in_progress', ...locked, sentBackAt: at(2026, 12, 10) })[0], ['Your work is late', 'Launch, ₹500 locked', true]);
  assert.equal(titles('brand', { status: 'awaiting_verification', ...locked, submittedAt: at(2026, 12, 26) })[0][0], 'Last day to check the work');
  assert.equal(titles('creator', { status: 'awaiting_verification', ...locked, submittedAt: at(2026, 12, 26) })[0][0], 'Acme must check your work');
  assert.equal(titles('creator', { status: 'awaiting_verification', ...locked, submittedAt: at(2026, 12, 20, 6) })[0][0], "DealSure steps in if Acme doesn't respond");
  assert.equal(titles('brand', { status: 'under_review', ...locked, reviewStartedAt: at(2026, 12, 27, 8) })[0][0], 'DealSure decides about the payment');
  assert.deepEqual(titles('brand', { status: 'waiting', creatorName: undefined }), [['Campaign deadline', 'Launch, no creator yet', false]]);
  assert.deepEqual(titles('creator', { status: 'accepted', deadline: '2026-12-01' }), [['The deadline has passed', 'Launch, price not agreed yet', true]]);
  assert.deepEqual(titles('creator', { status: 'completed' }), []);

  const dates = comingUp([deal({ id: 'late', deadline: '2027-03-01' }), deal({ id: 'soon', deadline: '2027-01-02' })], 'brand', now);
  assert.deepEqual(dates.map(({ campaign }) => campaign.id), ['soon', 'late']);
});

test('payment that was locked late gives the creator 7 days, not the old deadline', () => {
  const [next] = comingUp([deal({ status: 'in_progress', deadline: '2026-12-20', lockedAt: at(2026, 12, 26), finalAmount: 1 })], 'creator', now);
  assert.equal(next.date, Date.parse(at(2026, 12, 26)) + 7 * DAY);
  assert.equal(next.isLate, false);
});

test('events are written for the person reading them', () => {
  const read = (message: string) => [eventText(message, deal({}), 'creator'), eventText(message, deal({}), 'brand')];
  assert.deepEqual(read('Campaign created'), ['Acme created the campaign', 'You created the campaign']);
  assert.deepEqual(read("Creator Alex joined and accepted the campaign and the brand's terms and conditions"), ["You joined and accepted the campaign and the brand's terms and conditions", "Alex joined and accepted the campaign and the brand's terms and conditions"]);
  assert.deepEqual(read('Creator proposed ₹45,000'), ['You offered ₹45,000 to Acme', 'Alex offered ₹45,000']);
  assert.deepEqual(read('Brand locked ₹45,000 in escrow'), ['Acme locked ₹45,000', 'You locked ₹45,000']);
  assert.deepEqual(read('Creator submitted deliverables for verification'), ['You sent in the work', 'Alex sent in the work']);
  assert.deepEqual(read('Brand approved deliverables and released ₹45,000'), ['Acme released ₹45,000 to you', 'You released ₹45,000 to Alex']);
  assert.deepEqual(read('The brand did not respond, so DealSure started a manual review'), ['Acme did not respond, so DealSure started a manual review', 'You did not respond, so DealSure started a manual review']);
  assert.deepEqual(read('The creator owes ₹4,500 in compensation under clause 6 of the contract')[0], 'You owe ₹4,500 in compensation under clause 6 of the contract');
  assert.deepEqual(read('DealSure checked the work and sent it back to the creator for changes')[0], 'DealSure checked the work and sent it back to the creator for changes');
  // A name can look like one of our own words, or like code.
  assert.equal(eventText('Brand approved deliverables and released ₹5', deal({ creatorName: '$&' }), 'brand'), 'You released ₹5 to $&');
  assert.equal(eventText('Brand new declined the invitation', deal({}), 'brand'), 'Brand new declined the invitation');
  assert.equal(eventText('Creator $& joined and accepted the campaign', deal({ creatorName: '$&' }), 'brand'), '$& joined and accepted the campaign');
});

test('recent activity is newest first, without repeats or other people\'s replies', () => {
  const log = (entries: [string, number][]) => entries.map(([message, day], index) => ({ id: String(index), message, timestamp: at(2026, 12, day) }));
  const deals = [
    deal({ id: 'a', activityLog: log([['Campaign created', 1], ['Sam declined the invitation', 2], ['Brand approved deliverables and released ₹5', 9], ['Campaign completed successfully', 9]]) }),
    deal({ id: 'b', activityLog: log([['Creator proposed ₹7', 5]]) }),
  ];
  assert.deepEqual(recentEvents(deals, 'creator').map(({ text }) => text), ['Acme released ₹5 to you', 'You offered ₹7 to Acme', 'Acme created the campaign']);
  assert.equal(recentEvents(deals, 'brand').length, 4);
});

test('news is what the other side did since the last look', () => {
  const messages = ['Campaign created', 'Creator Alex joined and accepted the campaign', 'Creator proposed ₹500', 'Brand countered with ₹400', 'Creator accepted the proposal of ₹400'];
  const after = (count: number, changes: Partial<Campaign> = {}) => [deal({
    activityLog: messages.slice(0, count).map((message, index) => ({ id: String(index), message, timestamp: at(2026, 12, 1 + index) })), ...changes,
  })];
  const news = (from: number, to: number, role: 'brand' | 'creator') => newsSince(after(from), after(to), role)?.text;
  assert.equal(news(2, 3, 'brand'), 'Alex offered ₹500');
  assert.equal(news(2, 3, 'creator'), undefined, 'not what you did yourself');
  assert.equal(news(3, 3, 'brand'), undefined, 'and not twice');
  assert.equal(news(1, 3, 'brand'), 'Alex offered ₹500', 'only the latest, after a longer pause');
  assert.equal(news(3, 5, 'creator'), 'Acme countered with ₹400', 'also when your own step came later');
  assert.equal(newsSince([], after(5), 'creator'), undefined, 'a deal you have just joined is not news');

  const review = { id: 'r', message: 'The brand did not respond, so DealSure started a manual review', timestamp: at(2026, 12, 20) };
  assert.equal(newsSince(after(0), [deal({ activityLog: [review] })], 'brand')?.text, 'You did not respond, so DealSure started a manual review');
  const declined = [deal({ activityLog: [{ id: 'd', message: 'Brand new declined the invitation', timestamp: at(2026, 12, 20) }] })];
  assert.equal(newsSince(after(0), declined, 'brand')?.text, 'Brand new declined the invitation', 'a name can look like one of our own words');
});
