// Attacks the server the way someone with bad intentions would, and checks that honest deals still work.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { backUp, findProblems, restore } from '../server/admin.ts';
import { createAccount } from '../server/accounts.ts';
import { access, createApp } from '../server/app.ts';
import { finishBackground } from '../server/campaigns.ts';
import { readConfig } from '../server/config.ts';
import { DAY, HOUR, MINUTE, type Context } from '../server/context.ts';
import { openDatabase } from '../server/database.ts';
import { createKeys } from '../server/keys.ts';
import type { Campaign, EmailMessage, Role } from '../shared/types.ts';

const appUrl = 'https://dealsure.test';
const secret = 'only-used-in-these-tests-only-used-in-these-tests';
const password = 'correct horse 7';
const start = Date.parse('2027-01-01T10:00:00.000Z');

let context: Context;
let app: ReturnType<typeof createApp>;
let time = start;
let visitors = 0;
const outbox: (EmailMessage & { to: string })[] = [];

/** A browser with its own address and its own cookies. */
class Visitor {
  cookie = '';
  ip = `10.0.${++visitors >> 8}.${visitors & 255}`;

  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await app.request(appUrl + path, {
      method,
      headers: {
        ...(method !== 'GET' && { Origin: appUrl }), ...(body !== undefined && { 'Content-Type': 'application/json' }),
        'X-Forwarded-For': this.ip, Cookie: this.cookie, ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const given = response.headers.get('Set-Cookie');
    if (given) this.cookie = given.split(';')[0];
    const text = await response.text();
    return { status: response.status, headers: response.headers, text, data: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : null };
  }
  /** Sends something that has to work. */
  async ok(method: string, path: string, body?: unknown) {
    const result = await this.send(method, path, body);
    assert.ok(result.status < 300, `${method} ${path}: ${result.status} ${result.text}`);
    return result.data;
  }
  act = (id: string, action: object) => this.send('POST', `/api/campaigns/${id}/actions`, action);
  do = async (id: string, action: object): Promise<Campaign> => {
    const result = await this.act(id, action);
    assert.equal(result.status, 200, `${JSON.stringify(action).slice(0, 60)}: ${result.text}`);
    return result.data;
  };
}

const details = {
  brand: { legalName: 'Acme Retail Private Limited', signerName: 'Riya Mehta', position: 'Director', address: '12 Sample Road, Andheri East, Mumbai 400069' },
  creator: { legalName: 'Alex Fernandes', address: '48 Sample Lane, Bandra West, Mumbai 400050' },
};
const detailsOf = (role: Role, email: string) => ({ ...details[role], email });

async function join(role: Role, name: string, isReady = true) {
  const visitor = new Visitor();
  const email = `${name.toLowerCase().replaceAll(' ', '.')}@mail.example`;
  await visitor.ok('POST', '/api/register', { role, name, email, password });
  if (isReady) await visitor.ok('PUT', '/api/profile', { details: detailsOf(role, email), ...(role === 'creator' && { handles: { Instagram: '@alex' } }) });
  return Object.assign(visitor, { email });
}
type Member = Awaited<ReturnType<typeof join>>;

const plan = { name: 'Summer Launch', deadline: '2027-02-15', platforms: ['Instagram'], deliverables: { Instagram: { reels: 1 } } };
const newCampaign = async (owner: Visitor): Promise<string> => (await owner.ok('POST', '/api/campaigns', plan)).id;
const picture = async (color = '#336699') => `data:image/jpeg;base64,${(await sharp({ create: { width: 40, height: 30, channels: 3, background: color } }).jpeg().toBuffer()).toString('base64')}`;
const link = 'https://www.instagram.com/reel/abc';

async function signedDeal(owner = brand, maker = creator) {
  const id = await newCampaign(owner);
  await maker.do(id, { type: 'join' });
  await maker.do(id, { type: 'propose', amount: 45000 });
  await owner.do(id, { type: 'accept_proposal' });
  await owner.do(id, { type: 'sign', details: detailsOf('brand', owner.email), agrees: true });
  await maker.do(id, { type: 'sign', details: detailsOf('creator', maker.email), agrees: true });
  return id;
}
async function submittedDeal(owner = brand, maker = creator) {
  const id = await signedDeal(owner, maker);
  await owner.do(id, { type: 'lock_payment' });
  const { id: screenshotId } = await maker.ok('POST', `/api/campaigns/${id}/images`, { image: await picture() });
  await maker.do(id, { type: 'submit_work', work: { 'ig-reel-0': { link, screenshotId } } });
  return { id, screenshotId };
}

let brand: Member, creator: Member, otherBrand: Member, otherCreator: Member, reviewer: Visitor;

before(async () => {
  // Set TEST_DATABASE_URL to an empty test database to run all of this on a hosted PostgreSQL.
  context = { db: await openDatabase({ databaseUrl: process.env.TEST_DATABASE_URL }), keys: createKeys(secret), now: () => time, mailer: null };
  app = createApp(context, { appUrl, proxies: 1 });
  [brand, creator, otherBrand, otherCreator] = await Promise.all([join('brand', 'Acme'), join('creator', 'Alex Creates'), join('brand', 'Rival'), join('creator', 'Sam Films')]);
  reviewer = new Visitor();
  await createAccount(context, { role: 'reviewer', email: 'review@mail.example', name: 'DealSure Review', password });
  await reviewer.ok('POST', '/api/login', { email: 'review@mail.example', password });
});
after(() => context.db.close());

// ---------- Honest use ----------

test('a full deal works, and every step is in the audit log', async () => {
  const { id, screenshotId } = await submittedDeal();
  assert.match((await brand.ok('GET', `/api/campaigns/${id}/images/${screenshotId}`)).image, /^data:image\/jpeg;base64,/);
  await brand.do(id, { type: 'verify', itemId: 'ig-reel-0' });
  const done = await brand.do(id, { type: 'release_payment' });
  assert.equal(done.status, 'completed');
  assert.match(done.agreement!.fingerprint!, /^[0-9a-f]{64}$/);
  assert.equal((await creator.ok('GET', `/api/campaigns/${id}`)).brandRecord.completed, 1);
  const events = (await context.db.query<{ event: string }>('SELECT event FROM audit_log WHERE target = $1 ORDER BY seq', [id])).map(({ event }) => event.replace('campaign.', ''));
  assert.deepEqual(events, ['created', 'join', 'propose', 'accept_proposal', 'sign', 'sign', 'lock_payment', 'image.added', 'submit_work', 'verify', 'release_payment']);
});

test('an open page learns about every step of the other side, and about nobody else', async () => {
  const id = await newCampaign(brand);
  await creator.do(id, { type: 'join' });
  const check = (visitor: Visitor) => visitor.ok('GET', '/api/changes');
  const [forBrand, forCreator, forRival] = [await check(brand), await check(creator), await check(otherBrand)];
  assert.equal(forBrand.version, (await brand.ok('GET', '/api/campaigns')).version, 'the list and the check agree');
  assert.deepEqual(await check(brand), forBrand, 'nothing changes by itself');
  assert.notEqual(forBrand.userId, forCreator.userId);

  await creator.do(id, { type: 'propose', amount: 45000 });
  const afterOffer = await check(brand);
  assert.notEqual(afterOffer.version, forBrand.version);
  await brand.do(id, { type: 'accept_proposal' });
  assert.notEqual((await check(brand)).version, afterOffer.version);
  assert.notEqual((await check(creator)).version, forCreator.version);
  assert.deepEqual(await check(otherBrand), forRival, 'a rival sees that nothing of theirs changed');
  assert.deepEqual(Object.keys(afterOffer).sort(), ['userId', 'version'], 'and nothing about the deals is sent');
});

test('a countdown that runs out reaches an open page', async () => {
  const { id } = await submittedDeal();
  const before = await creator.ok('GET', '/api/changes');
  const wasAt = time;
  time += 8 * DAY + HOUR;
  // The login of an open page stays in use. This one slept for 8 days, so it signs in again.
  await creator.ok('POST', '/api/login', { email: creator.email, password });
  assert.notEqual((await creator.ok('GET', '/api/changes')).version, before.version);
  assert.equal((await creator.ok('GET', `/api/campaigns/${id}`)).status, 'under_review');
  time = wasAt;
});

test('checking for changes does not use up the requests that deals need', async () => {
  const visitor = await join('brand', 'Busy Page');
  for (let i = 0; i < 450; i++) await visitor.ok('GET', '/api/changes');
  await visitor.ok('GET', '/api/campaigns');
});

// ---------- Roles: who may do what ----------

test('every address refuses everyone who is not on its list', async () => {
  const people = { nobody: new Visitor(), brand, creator, reviewer };
  let checked = 0;
  for (const { method, path, roles } of access) {
    if (roles === 'everyone') continue;
    for (const [who, visitor] of Object.entries(people)) {
      if (roles.includes(who as Role)) continue;
      const { status } = await visitor.send(method, path.replace(':id', 'CMP-2222222222').replace(':imageId', 'img-1'), method === 'GET' ? undefined : {});
      assert.equal(status, who === 'nobody' ? 401 : 403, `${who}: ${method} ${path}`);
      checked++;
    }
  }
  assert.ok(checked >= 20);
  assert.deepEqual(access.filter(({ roles }) => roles === 'everyone').map(({ path }) => path), ['/api/health', '/api/me', '/api/register', '/api/login', '/api/logout']);
  assert.equal((await brand.send('GET', '/api/users')).status, 404);
  assert.equal((await brand.send('POST', '/api/email', {})).status, 404, 'nobody can send emails through the website');
});

test('nobody can make themselves a reviewer', async () => {
  const account = { name: 'Mallory', email: 'mallory@mail.example', password };
  assert.equal((await new Visitor().send('POST', '/api/register', { ...account, role: 'reviewer' })).status, 400);
  assert.equal((await new Visitor().send('POST', '/api/register', { ...account, role: 'brand', isAdmin: true })).status, 400);
  assert.equal((await brand.send('PUT', '/api/profile', { role: 'reviewer' })).status, 400);
  assert.equal((await brand.ok('GET', '/api/me')).user.role, 'brand');
});

test("someone else's deal looks the same as one that does not exist", async () => {
  const { id, screenshotId } = await submittedDeal();
  for (const outsider of [otherBrand, otherCreator, reviewer]) {
    const [real, invented] = await Promise.all([outsider.send('GET', `/api/campaigns/${id}`), outsider.send('GET', '/api/campaigns/CMP-2222222222')]);
    assert.deepEqual([real.status, real.text], [404, invented.text]);
    assert.equal((await outsider.send('GET', `/api/campaigns/${id}/images/${screenshotId}`)).status, 404);
    assert.ok(!(await outsider.ok('GET', '/api/campaigns')).campaigns.some((deal: Campaign) => deal.id === id));
  }
  assert.equal((await otherBrand.act(id, { type: 'cancel' })).status, 404);
  assert.equal((await otherCreator.send('POST', `/api/campaigns/${id}/images`, { image: await picture() })).status, 404);
});

test('each side can only take its own steps, in order', async () => {
  const id = await signedDeal();
  for (const type of ['lock_payment', 'release_payment', 'review_approve']) assert.equal((await creator.act(id, { type })).status, 403, type);
  assert.equal((await brand.act(id, { type: 'release_payment' })).status, 409, 'before any work');
  assert.equal((await brand.act(id, { type: 'review_approve' })).status, 403);
  assert.equal((await brand.act(id, { type: 'lock_payment', status: 'completed', finalAmount: 1 })).status, 400, 'extra fields');
  assert.equal((await brand.ok('GET', `/api/campaigns/${id}`)).status, 'payment_lock_pending');
});

test('nobody uses deals before their details are filled in', async () => {
  const newcomer = await join('creator', 'Newcomer', false);
  assert.equal((await newcomer.send('GET', '/api/campaigns')).status, 403);
  assert.equal((await newcomer.act(await newCampaign(brand), { type: 'join' })).status, 403);
});

test('an invited creator sees the offer, but not its history or who else was invited', async () => {
  const id = await newCampaign(brand);
  for (const action of [{ type: 'cancel' }, { type: 'propose', amount: 1 }, { type: 'accept_proposal' }]) assert.equal((await otherCreator.act(id, action)).status, 404, action.type);
  await otherCreator.do(id, { type: 'decline' });
  assert.deepEqual((await creator.ok('GET', `/api/campaigns/${id}`)).activityLog, []);
  const joined = await creator.do(id, { type: 'join' });
  assert.ok(!JSON.stringify(joined).includes('Sam Films'));
  assert.ok(!('brandId' in joined) && !('creatorId' in joined));
  assert.ok(JSON.stringify(await brand.ok('GET', `/api/campaigns/${id}`)).includes('Sam Films declined'));
});

// ---------- Logins ----------

test('the login cookie can not be read by scripts, sent over an open connection or used by other websites', async () => {
  const { headers } = await new Visitor().send('POST', '/api/login', { email: brand.email, password });
  const cookie = headers.get('Set-Cookie')!;
  for (const part of [/^__Host-dealsure=[\w-]{43};/, /HttpOnly/, /Secure/, /SameSite=Strict/, /Path=\//]) assert.match(cookie, part);
  assert.match(headers.get('Strict-Transport-Security')!, /max-age=31536000/);
});

test('another website can not act for someone who is signed in', async () => {
  const id = await newCampaign(brand);
  const cancel = { type: 'cancel' };
  const path = `/api/campaigns/${id}/actions`;
  assert.equal((await brand.send('POST', path, cancel, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await brand.send('POST', path, cancel, { Origin: '' })).status, 403);
  assert.equal((await brand.send('POST', path, cancel, { Origin: 'https://dealsure.test.evil.example' })).status, 403);
  assert.equal((await brand.send('POST', path, cancel, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await brand.send('POST', path, cancel, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await brand.ok('GET', `/api/campaigns/${id}`)).status, 'waiting');
});

test('guessing a password is stopped, without telling who has an account', async () => {
  const victim = await join('creator', 'Victim');
  const attacker = new Visitor();
  const guess = (email: string, guessed = 'wrong password') => attacker.send('POST', '/api/login', { email, password: guessed });
  const [known, unknown] = [await guess(victim.email), await guess('nobody@mail.example')];
  assert.deepEqual([known.status, known.text], [401, unknown.text]);
  for (let i = 0; i < 7; i++) await guess(victim.email);
  assert.equal((await guess(victim.email, password)).status, 429, 'even the right password has to wait');
  // Making up where a request comes from doesn't help.
  assert.equal((await attacker.send('POST', '/api/login', { email: victim.email, password }, { 'X-Forwarded-For': `1.2.3.4, ${attacker.ip}` })).status, 429);
  assert.equal((await new Visitor().send('POST', '/api/login', { email: victim.email, password })).status, 200, 'the real owner still gets in');
  time += 16 * MINUTE;
  assert.equal((await guess(victim.email, password)).status, 200);
});

test('many guesses at the same moment can not slip past the limit', async () => {
  const attacker = new Visitor();
  const results = await Promise.all(Array.from({ length: 20 }, () => attacker.send('POST', '/api/login', { email: otherBrand.email, password: 'wrong password' })));
  assert.equal(results.filter(({ status }) => status === 401).length, 8);
});

test('easy passwords are refused', async () => {
  for (const weak of ['short', 'password123', 'aaaaaaaaaa', 'PassWord1', 'weak@mail.example']) {
    assert.equal((await new Visitor().send('POST', '/api/register', { role: 'brand', name: 'Weak', email: 'weak@mail.example', password: weak })).status, 400, weak);
  }
});

test('a login ends when it should', async () => {
  const [phone, laptop, thief] = [await join('brand', 'Devices'), new Visitor(), new Visitor()];
  await laptop.ok('POST', '/api/login', { email: phone.email, password });
  const signedIn = async (visitor: Visitor) => (await visitor.ok('GET', '/api/me')).user !== null;

  thief.cookie = laptop.cookie;
  await laptop.ok('POST', '/api/logout');
  assert.equal(await signedIn(thief), false, 'a copied cookie stops working after signing out');

  await laptop.ok('POST', '/api/login', { email: phone.email, password });
  assert.equal((await phone.send('POST', '/api/password', { currentPassword: 'wrong', newPassword: 'another horse 8' })).status, 400);
  await phone.ok('POST', '/api/password', { currentPassword: password, newPassword: 'another horse 8' });
  assert.deepEqual([await signedIn(phone), await signedIn(laptop)], [true, false], 'a new password signs out every other device');

  // Signing in replaces the token, so one that was planted beforehand is useless.
  const planted = phone.cookie;
  await phone.ok('POST', '/api/login', { email: phone.email, password: 'another horse 8' });
  thief.cookie = planted;
  assert.equal(await signedIn(thief), false);

  const now = time;
  time = now + 8 * DAY;
  assert.equal(await signedIn(phone), false, 'after a week without use');
  time = now;
});

test('an account is only deleted with its password, and never in the middle of a deal', async () => {
  const [leaving, partner] = [await join('brand', 'Leaving'), await join('creator', 'Partner')];
  const id = await signedDeal(leaving, partner);
  assert.equal((await leaving.send('DELETE', '/api/account', { password: 'wrong' })).status, 400);
  assert.equal((await leaving.send('DELETE', '/api/account', { password })).status, 409);
  await leaving.do(id, { type: 'cancel' });
  await leaving.ok('DELETE', '/api/account', { password });
  assert.equal((await leaving.ok('GET', '/api/me')).user, null);
  assert.equal((await new Visitor().send('POST', '/api/login', { email: leaving.email, password })).status, 401);
  assert.equal((await partner.ok('GET', `/api/campaigns/${id}`)).brandName, 'Leaving', 'the other side keeps its copy');
});

// ---------- Harmful input ----------

test('harmful or senseless input is refused, never run', async () => {
  const evil = "'; DROP TABLE users; --";
  assert.equal((await new Visitor().send('POST', '/api/login', { email: evil, password: evil })).status, 401);
  assert.equal((await brand.send('GET', `/api/campaigns/${encodeURIComponent(evil)}`)).status, 404);
  for (const body of [{ email: { $ne: '' }, password: { $ne: '' } }, [], null, 'x', '{"email":', { email: 'a' }]) {
    assert.equal((await new Visitor().send('POST', '/api/login', body)).status, 400, JSON.stringify(body));
  }
  const creates = (changes: object) => brand.send('POST', '/api/campaigns', { ...plan, ...changes });
  assert.equal((await creates({ deliverables: { Instagram: { reels: 1e9 } } })).status, 400, 'a billion reels would freeze the server');
  assert.equal((await creates({ deliverables: { Instagram: { reels: -1 } } })).status, 400);
  assert.equal((await creates({ status: 'completed', finalAmount: 1 })).status, 400);
  assert.equal((await creates({ name: { toString: 1 } })).status, 400);
  assert.equal((await creates({ deadline: 'tomorrow' })).status, 400);
  assert.equal((await brand.send('PUT', '/api/profile', '{"__proto__":{"role":"reviewer"},"name":"Acme"}')).status, 400);
  assert.equal((await brand.send('POST', '/api/campaigns', JSON.stringify({ ...plan, terms: 'x'.repeat(300_000) }))).status, 413);
  assert.equal((await context.db.query('SELECT 1 FROM users LIMIT 1')).length, 1);
});

test('a code in a name stays plain text in the answer', async () => {
  const { headers, data } = await brand.send('POST', '/api/campaigns', { ...plan, name: '<script>alert(1)</script>' });
  assert.equal(data.name, '<script>alert(1)</script>');
  assert.match(headers.get('Content-Type')!, /^application\/json/);
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(headers.get('Content-Security-Policy')!, /script-src 'self';/);
  assert.equal(headers.get('Cache-Control'), 'no-store');
});

test('only real pictures are kept, and they are redrawn', async () => {
  const id = await signedDeal();
  const upload = (image: unknown) => creator.send('POST', `/api/campaigns/${id}/images`, { image });
  assert.equal((await upload(await picture())).status, 409, 'before the payment is locked');
  await brand.do(id, { type: 'lock_payment' });

  const clean = Buffer.from((await picture()).split(',')[1], 'base64');
  const asData = (bytes: Buffer, type = 'image/jpeg') => `data:${type};base64,${bytes.toString('base64')}`;
  const withComment = Buffer.concat([clean.subarray(0, 2), Buffer.from([0xff, 0xfe, 0, 10]), Buffer.from('<?php 1?'), clean.subarray(2)]);
  const refused = {
    script: asData(Buffer.from('#!/bin/sh\nrm -rf ~')), 'web page': 'data:text/html;base64,PHNjcmlwdD4=', SVG: asData(Buffer.from('<svg onload="alert(1)"/>'), 'image/svg+xml'),
    'hidden code': asData(withComment), 'extra file at the end': asData(Buffer.concat([clean, Buffer.from('PK\x03\x04')])), 'web address': 'https://evil.example/x.jpg', number: 5,
    'broken picture': asData(Buffer.concat([clean.subarray(0, clean.length - 60), Buffer.from([0xff, 0xd9])])),
  };
  for (const [what, image] of Object.entries(refused)) assert.equal((await upload(image)).status, 400, what);

  const { data } = await upload(asData(clean));
  const kept = Buffer.from((await creator.ok('GET', `/api/campaigns/${id}/images/${data.id}`)).image.split(',')[1], 'base64');
  assert.ok(!kept.equals(clean), 'it is a new file');
  assert.equal((await sharp(kept).metadata()).width, 40);
  assert.equal((await brand.send('POST', `/api/campaigns/${id}/images`, { image: await picture() })).status, 403);

  // A screenshot from another deal doesn't count as proof here.
  const other = await submittedDeal(otherBrand, otherCreator);
  assert.equal((await creator.act(id, { type: 'submit_work', work: { 'ig-reel-0': { link, screenshotId: other.screenshotId } } })).status, 400);
  assert.equal((await creator.send('GET', `/api/campaigns/${id}/images/${other.screenshotId}`)).status, 404);
});

test('guessing invite codes is stopped', async () => {
  const guesser = await join('creator', 'Guesser');
  const statuses = [];
  for (let i = 0; i < 22; i++) statuses.push((await guesser.send('GET', `/api/campaigns/CMP-${2222222222 + i}`)).status);
  assert.deepEqual([statuses[19], statuses[20], statuses[21]], [404, 429, 429]);
  assert.match(await newCampaign(brand), /^CMP-[2-9A-HJKMNP-TV-Z]{10}$/);
});

test('one visitor can not flood the server', async () => {
  const noisy = new Visitor();
  const results = await Promise.all(Array.from({ length: 420 }, () => noisy.send('GET', '/api/me')));
  assert.equal(results.filter(({ status }) => status === 429).length, 20);
  assert.equal((await new Visitor().send('GET', '/api/me')).status, 200);
  time += MINUTE;
});

test('a failure on the server does not show how it works inside', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(context.db, 'query', () => Promise.reject(new Error('password authentication failed for user "postgres"')));
  const { status, text } = await brand.send('GET', '/api/me');
  assert.deepEqual([status, text], [500, '{"error":"Something went wrong. Please try again."}']);
});

// ---------- Acting at the same moment ----------

test('two people acting at the same moment can not both win', async () => {
  const id = await newCampaign(brand);
  const joins = await Promise.all([creator.act(id, { type: 'join' }), otherCreator.act(id, { type: 'join' })]);
  assert.deepEqual(joins.map(({ status }) => status).sort(), [200, 404]);

  const { id: paid } = await submittedDeal();
  await brand.do(paid, { type: 'verify', itemId: 'ig-reel-0' });
  const releases = await Promise.all([1, 2, 3].map(() => brand.act(paid, { type: 'release_payment' })));
  assert.deepEqual(releases.map(({ status }) => status).sort(), [200, 409, 409], 'the payment is released once');

  const twin = { role: 'brand', name: 'Twin', email: 'twin@mail.example', password };
  const signUps = await Promise.all([new Visitor(), new Visitor()].map((visitor) => visitor.send('POST', '/api/register', twin)));
  assert.deepEqual(signUps.map(({ status }) => status).sort(), [200, 409]);
});

// ---------- Saved data ----------

test('a stolen copy of the database shows no personal data', async () => {
  const { id, screenshotId } = await submittedDeal();
  const tables = await Promise.all(['users', 'sessions', 'campaigns', 'images', 'audit_log', 'rate_limits'].map((table) => context.db.query(`SELECT * FROM ${table}`)));
  const stolen = tables.flat().flatMap((row) => Object.values(row)).map((value) => (value instanceof Uint8Array ? Buffer.from(value).toString('latin1') : String(value))).join('\n');
  assert.ok(stolen.includes(id) && stolen.includes(screenshotId));
  for (const hidden of ['acme@mail', 'Acme', 'Alex', 'Riya Mehta', 'Bandra', 'Summer Launch', '45000', password, 'JFIF', brand.cookie.split('=')[1]]) assert.ok(!stolen.includes(hidden), hidden);
});

test('changing the database behind the back of the app is noticed', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { db } = context;
  const [id, other] = [await signedDeal(), await signedDeal()];
  assert.deepEqual(await findProblems(context), []);

  const changed = [`Campaign ${id} was changed outside the app.`];
  const [{ creator_id, sealed }] = await db.query<{ creator_id: string; sealed: Uint8Array }>('SELECT creator_id, sealed FROM campaigns WHERE id = $1', [id]);
  await db.query("UPDATE campaigns SET status = 'completed' WHERE id = $1", [id]);
  assert.deepEqual(await findProblems(context), changed, 'another status');
  assert.equal((await brand.send('GET', `/api/campaigns/${id}`)).status, 500);
  const deals = (await brand.ok('GET', '/api/campaigns')).campaigns.map((deal: Campaign) => deal.id);
  assert.deepEqual([deals.includes(id), deals.includes(other)], [false, true], 'the other deals still work');
  await brand.do(other, { type: 'lock_payment' });
  const { user } = await otherCreator.ok('GET', '/api/me');
  await db.query("UPDATE campaigns SET status = 'payment_lock_pending', creator_id = $2 WHERE id = $1", [id, user.id]);
  assert.deepEqual(await findProblems(context), changed, 'another owner');
  assert.equal((await otherCreator.send('GET', `/api/campaigns/${id}`)).status, 500);
  await db.query('UPDATE campaigns SET creator_id = $2, sealed = (SELECT sealed FROM campaigns WHERE id = $3) WHERE id = $1', [id, creator_id, other]);
  assert.deepEqual(await findProblems(context), changed, "another deal's contents");
  await db.query('UPDATE campaigns SET sealed = $2 WHERE id = $1', [id, sealed]);
  assert.deepEqual(await findProblems(context), []);
});

test('the audit log can only be added to', async () => {
  const { db } = context;
  await assert.rejects(db.query("UPDATE audit_log SET event = 'nothing' WHERE seq = 3"), /only be added to/);
  await assert.rejects(db.query('DELETE FROM audit_log WHERE seq = 3'), /only be added to/);
  await assert.rejects(db.query('TRUNCATE audit_log'), /only be added to/);
  // Even someone who owns the database and switches that protection off is noticed.
  await db.query('ALTER TABLE audit_log DISABLE TRIGGER audit_log_is_final');
  const [{ event }] = await db.query<{ event: string }>('SELECT event FROM audit_log WHERE seq = 3');
  await db.query("UPDATE audit_log SET event = 'nothing' WHERE seq = 3");
  assert.deepEqual(await findProblems(context), ['The audit log was changed at entry 3.']);
  await db.query('UPDATE audit_log SET event = $1 WHERE seq = 3', [event]);
  await db.query('ALTER TABLE audit_log ENABLE TRIGGER audit_log_is_final');
  assert.deepEqual(await findProblems(context), []);
});

test('a backup brings everything back, but only with the right secret', async () => {
  const { id, screenshotId } = await submittedDeal();
  const file = await backUp(context);
  assert.ok(!file.toString('latin1').includes(id));
  const empty: Context = { ...context, db: await openDatabase({}) };
  await assert.rejects(restore({ ...empty, keys: createKeys(`${secret}-wrong`) }, file));
  await assert.rejects(restore(context, file), /already has data/);
  await restore(empty, file);
  assert.deepEqual(await findProblems(empty), []);

  const original = app;
  app = createApp(empty, { appUrl, proxies: 1 });
  const returning = new Visitor();
  await returning.ok('POST', '/api/login', { email: brand.email, password });
  assert.equal((await returning.ok('GET', `/api/campaigns/${id}`)).status, 'awaiting_verification');
  assert.match((await returning.ok('GET', `/api/campaigns/${id}/images/${screenshotId}`)).image, /^data:image\/jpeg/);
  app = original;
  await empty.db.close();
});

// ---------- Things that happen by themselves ----------

test('a silent brand gets its reminders, and then a reviewer decides', async () => {
  const now = time;
  const { id } = await submittedDeal();
  assert.equal((await reviewer.send('GET', `/api/campaigns/${id}`)).status, 404, 'not before the review');
  // Everyone was away for eight days, so they sign in again.
  time = now + 8 * DAY + HOUR;
  const back = new Visitor();
  await back.ok('POST', '/api/login', { email: 'review@mail.example', password });
  const [deal] = (await back.ok('GET', '/api/campaigns')).campaigns.filter((campaign: Campaign) => campaign.id === id);
  assert.equal(deal.status, 'under_review');
  assert.equal(deal.reminders.length, 4);
  assert.equal((await back.do(id, { type: 'review_approve' })).status, 'completed');
  time = now;
});

test('emails go to both sides once the step is saved, and a failed one changes nothing', async () => {
  const id = await signedDeal();
  await creator.ok('PUT', '/api/settings', { emailNotifications: false });
  context.mailer = { send: async (email) => { outbox.push(email); return 'failed'; } };
  assert.equal((await brand.do(id, { type: 'lock_payment' })).status, 'in_progress');
  await finishBackground();
  assert.deepEqual(outbox.map(({ to }) => to), [brand.email], 'the creator turned emails off');
  const [mine, theirs] = await Promise.all([brand, creator].map((side) => side.ok('GET', `/api/campaigns/${id}`)));
  assert.equal(mine.emails[0].status, 'failed');
  assert.deepEqual(theirs.emails, [], "nobody sees the other side's emails");

  // At most 60 an hour, counted in the database, so it also holds when several copies of the app run.
  await context.db.query('UPDATE rate_limits SET hits = 60 WHERE key = $1', [context.keys.lookup('limit:emails')]);
  await creator.ok('PUT', '/api/settings', { emailNotifications: true });
  const { id: screenshotId } = await creator.ok('POST', `/api/campaigns/${id}/images`, { image: await picture() });
  await creator.do(id, { type: 'submit_work', work: { 'ig-reel-0': { link, screenshotId } } });
  await finishBackground();
  assert.equal(outbox.length, 1, 'nothing more is sent this hour');
  context.mailer = null;
});

// ---------- On Vercel ----------

test('a very detailed screenshot still fits into one request and one answer', async () => {
  const id = await signedDeal();
  await brand.do(id, { type: 'lock_payment' });
  const noise = (side: number) => sharp(randomBytes(side * side * 3), { raw: { width: side, height: side, channels: 3 } }).jpeg({ quality: 85 }).toBuffer();
  const send = async (side: number) => creator.send('POST', `/api/campaigns/${id}/images`, { image: `data:image/jpeg;base64,${(await noise(side)).toString('base64')}` });
  const kept = await send(2050);
  assert.equal(kept.status, 201);
  const { image } = await brand.ok('GET', `/api/campaigns/${id}/images/${kept.data.id}`);
  assert.ok(image.length > 3_500_000 && image.length < 4_400_000, `${image.length}`);
  assert.equal((await send(2500)).status, 413);
});

test('the pages that Vercel serves have the same security headers as the server', async () => {
  const { headers, rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const page = await app.request(`${appUrl}/`);
  const given = Object.fromEntries(headers[0].headers.map(({ key, value }: Record<string, string>) => [key.toLowerCase(), value]));
  const expected = Object.fromEntries([...page.headers].filter(([key]) => key !== 'content-type'));
  assert.deepEqual(given, expected);
  assert.equal(rewrites[0].source, '/api/(.*)', 'the API comes before the page that answers everything else');
});

test('on Vercel, the app knows its own address and never falls back to a local one', () => {
  const vercel = { VERCEL: '1', DATABASE_URL: 'postgres://db.example/x', APP_SECRET: secret };
  const { appUrl: address, proxies, isPublic } = readConfig({ ...vercel, VERCEL_PROJECT_PRODUCTION_URL: 'dealsure.vercel.app' });
  assert.deepEqual([address, proxies, isPublic], ['https://dealsure.vercel.app', 1, true]);
  assert.throws(() => readConfig(vercel), /https/);
  assert.throws(() => readConfig({ ...vercel, VERCEL_PROJECT_PRODUCTION_URL: 'dealsure.vercel.app', DATABASE_URL: '' }), /DATABASE_URL/);
});

test('unsafe settings stop the app from starting', () => {
  const live = { APP_URL: 'https://dealsure.example', DATABASE_URL: 'postgres://db.example/x', APP_SECRET: secret };
  assert.equal(readConfig(live).isPublic, true);
  assert.throws(() => readConfig({ ...live, APP_URL: 'http://dealsure.example' }), /https/);
  assert.throws(() => readConfig({ ...live, DATABASE_URL: '' }), /DATABASE_URL/);
  assert.throws(() => readConfig({ ...live, APP_SECRET: '' }), /APP_SECRET/);
  assert.throws(() => readConfig({ ...live, APP_SECRET: 'short' }), /APP_SECRET/);
  assert.equal(readConfig({ APP_SECRET: secret }).host, 'localhost');
});
