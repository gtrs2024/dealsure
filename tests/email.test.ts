// Checks the wording of the emails, and the local server that sends them, against a pretend mail server.
import assert from 'node:assert/strict';
import { createServer, type RequestListener } from 'node:http';
import { createServer as createMailServer, type AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { accountProblem, emailAccount, emailHandler } from '../server/email.ts';
import { dealEmails, emailHtml, emailText } from '../shared/emails.ts';
import type { Campaign, CampaignStatus, UserRole } from '../shared/types.ts';

const deal = (status: CampaignStatus): Campaign => ({
  id: 'CMP-1', name: 'Launch', brandName: 'Acme', creatorName: 'Alex', deadline: '2027-01-31', platforms: ['Instagram'],
  deliverables: { Instagram: { reels: 1 } }, status, activityLog: [], finalAmount: 45000,
});
const app = 'http://localhost:3000';
const headings = (before: CampaignStatus, status: CampaignStatus, by: UserRole) => {
  const emails = dealEmails(before, deal(status), by);
  return emails && [emails.brand.heading, emails.creator.heading];
};

test('both sides get an email at the four main moments, and at no others', () => {
  assert.deepEqual(headings('signing', 'payment_lock_pending', 'creator'), ['You have both signed the contract.', 'You have both signed the contract.']);
  assert.deepEqual(headings('payment_lock_pending', 'in_progress', 'brand'), ['You locked ₹45,000.', 'Acme locked ₹45,000.']);
  assert.deepEqual(headings('in_progress', 'awaiting_verification', 'creator'), ['Alex sent in the work.', 'Your work was sent in.']);
  assert.deepEqual(headings('awaiting_verification', 'completed', 'brand'), ['You released ₹45,000 to Alex.', 'Acme released ₹45,000 to you.']);
  assert.deepEqual(headings('under_review', 'completed', 'reviewer'), ['DealSure released ₹45,000 to Alex.', '₹45,000 has been released to you.']);
  for (const [before, status] of [['waiting', 'accepted'], ['accepted', 'payment_proposal'], ['payment_proposal', 'signing'], ['signing', 'signing'], ['awaiting_verification', 'in_progress'], ['in_progress', 'cancelled']] as const) {
    assert.equal(headings(before, status, 'brand'), null, `${before} to ${status}`);
  }
});

test('a name can not put its own code into an email', () => {
  const code = '<img src=x onerror=alert(1)>';
  const emails = dealEmails('payment_lock_pending', { ...deal('in_progress'), brandName: code, name: code }, 'brand')!;
  assert.doesNotMatch(emailHtml(emails.creator, app), /<img/);
});

test('an email shows the deal in short, with a button that opens it', () => {
  const { creator } = dealEmails('awaiting_verification', { ...deal('completed'), endedAt: new Date(2026, 11, 19, 14, 5).toISOString() }, 'brand')!;
  assert.deepEqual(creator.facts, [['Campaign', 'Launch'], ['Amount', '₹45,000'], ['Work', 'Instagram: 1 Reel'], ['Released on', '19 Dec 2026, 2:05 pm']]);
  assert.match(emailHtml(creator, app), /<a href="http:\/\/localhost:3000\/deal\/CMP-1"/);
  assert.match(emailText(creator, app), /Amount: ₹45,000[\s\S]*http:\/\/localhost:3000\/deal\/CMP-1/);
});

test('the dates in the emails are the ones that count', () => {
  const day = 24 * 60 * 60 * 1000;
  const inDays = (days: number) => new Date(Date.now() + days * day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const now = new Date().toISOString();
  const lockedLate = dealEmails('payment_lock_pending', { ...deal('in_progress'), deadline: '2020-01-01', lockedAt: now }, 'brand')!;
  assert.deepEqual(lockedLate.creator.facts!.at(-1), ['Work due', inDays(7)], 'the old deadline no longer counts');
  const sentIn = dealEmails('in_progress', { ...deal('awaiting_verification'), submittedAt: now }, 'creator')!;
  assert.deepEqual(sentIn.brand.facts!.at(-1), ['Check by', inDays(7)]);
});

test('emails saved before they had a summary still open', () => {
  assert.doesNotMatch(emailHtml({ subject: 'Old', heading: 'Old', lines: ['Old'] }, app), /Open Campaign|undefined/);
});

test('the account is read from the settings, and is off without them', () => {
  assert.equal(emailAccount({}), null);
  assert.equal(emailAccount({ EMAIL_USER: 'me@mail.example', EMAIL_PASSWORD: '' }), null);
  assert.deepEqual(emailAccount({ EMAIL_USER: 'me@mail.example', EMAIL_PASSWORD: 'abcd efgh' }), { host: 'smtp.gmail.com', port: 465, user: 'me@mail.example', pass: 'abcdefgh' });
});

const inbox: string[] = [];
const mail = createMailServer((socket) => {
  let letter: string | null = null;
  socket.write('220 test\r\n');
  socket.on('error', () => {});
  socket.on('data', (data) => {
    if (letter !== null) {
      letter += data;
      if (!letter.endsWith('\r\n.\r\n')) return;
      inbox.push(letter);
      letter = null;
      return void socket.write('250 kept\r\n');
    }
    for (const line of String(data).split('\r\n').filter(Boolean)) {
      if (line.startsWith('EHLO')) socket.write('250-test\r\n250 AUTH PLAIN\r\n');
      else if (line.startsWith('AUTH')) socket.write(line.includes(Buffer.from('\0sender@mail.example\0wrong').toString('base64')) ? '535 no\r\n' : '235 ok\r\n');
      else if (line.startsWith('RCPT') && line.includes('refused@')) socket.write('550 no such person\r\n');
      else if (line === 'DATA') {
        letter = '';
        socket.write('354 go\r\n');
      } else socket.write('250 ok\r\n');
    }
  });
});
const listen = (server: { listen: Function; address: Function }) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));
const mailPort = await listen(mail);
const on = createServer(emailHandler({ host: 'localhost', port: mailPort, user: 'sender@mail.example', pass: 'x' }) as RequestListener);
const off = createServer(emailHandler(null) as RequestListener);
const [onPort, offPort] = [await listen(on), await listen(off)];
after(() => [mail, on, off].forEach((server) => server.close()));

const email = { to: 'alex@mail.example', subject: 'Payment locked', heading: 'Acme locked it.', lines: ['You can start.'], facts: [['Amount', '45,000']], campaignId: 'CMP-A1' };
const send = async (body: unknown, { port = onPort, headers = {} }: { port?: number; headers?: Record<string, string> } = {}) =>
  (await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers: { Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })).status;

test('an email goes out with its text and its look', async () => {
  assert.equal(await send(email), 200);
  const [letter] = inbox;
  assert.match(letter, /From: DealSure <sender@mail\.example>/);
  assert.match(letter, /To: alex@mail\.example/);
  assert.match(letter, /Subject: Payment locked/);
  assert.match(letter, /text\/plain[\s\S]*Acme locked it\.[\s\S]*text\/html/);
  assert.match(letter.replace(/=\r\n/g, ''), new RegExp(`http://127\\.0\\.0\\.1:${onPort}/deal/CMP-A1`));
});

test('a wrong password is explained before anything is sent', async () => {
  const account = { host: 'localhost', port: mailPort, user: 'sender@mail.example', pass: 'x' };
  assert.equal(await accountProblem(account), null);
  assert.match((await accountProblem({ ...account, pass: 'wrong' }))!, /app password/);
});

test('it says so when an email can not be sent', async () => {
  assert.equal(await send(email, { port: offPort }), 503);
  const log = console.error;
  console.error = () => {};
  assert.equal(await send({ ...email, to: 'refused@mail.example' }), 502);
  console.error = log;
});

test('nobody else can send from the account', async () => {
  const before = inbox.length;
  assert.equal(await send(email, { headers: { Origin: 'https://evil.example' } }), 403, 'another website');
  assert.equal(await send(email, { headers: { Origin: 'http://localhost:9999' } }), 403, 'another local app');
  assert.equal(await send(email, { headers: { 'Content-Type': 'text/plain' } }), 403, 'a plain form');
  assert.equal(await send({ ...email, to: 'a@mail.example,b@mail.example' }), 400, 'two people at once');
  assert.equal(await send({ ...email, to: 'a@mail.example\r\nBcc: b@mail.example' }), 400, 'a hidden copy');
  assert.equal(await send({ ...email, lines: ['x'.repeat(30_000)] }), 400, 'far too long');
  assert.equal(await send({ ...email, html: '<script>1</script>', lines: 'text' }), 400);
  assert.equal(await send({ ...email, campaignId: '//evil.example' }), 400, 'a button to another place');
  assert.equal(await send({ ...email, facts: [['Amount', 45000]] }), 400);
  assert.equal(inbox.length, before);
  assert.equal(await send({ ...email, subject: 'Hi\r\nBcc: b@mail.example' }), 200);
  assert.doesNotMatch(inbox.at(-1)!, /^Bcc:/m);
});

test('it stops after 60 emails in an hour', async () => {
  const results = await Promise.all(Array.from({ length: 70 }, () => send(email)));
  assert.ok(results.includes(429));
  assert.ok(inbox.length <= 60);
});
