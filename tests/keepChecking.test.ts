// An open page keeps itself up to date, but a forgotten one must not keep the database awake.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { keepChecking } from '../src/lib/keepChecking.ts';

const second = 1000;
const minute = 60 * second;

class Page extends EventTarget {
  visibilityState = 'visible';
  show(state: 'visible' | 'hidden') {
    this.visibilityState = state;
    this.dispatchEvent(new Event('visibilitychange'));
  }
  touch = () => this.dispatchEvent(new Event('pointermove'));
}

let page: Page;
let checks: number;
let answer: () => Promise<void>;
let stop: () => void;

/** Lets the clock run second by second, so each answer arrives before the next wait begins. */
async function pass(time: number) {
  const answers = () => new Promise((resolve) => setImmediate(resolve));
  await answers();
  for (let i = 0; i < time / second; i++) {
    mock.timers.tick(second);
    await answers();
  }
}

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  page = new Page();
  checks = 0;
  answer = async () => {};
  stop = keepChecking(() => {
    checks++;
    return answer();
  }, page);
});
afterEach(() => {
  stop();
  mock.timers.reset();
});

test('an open page checks every 3 seconds', async () => {
  await pass(30 * second);
  assert.equal(checks, 10);
});

test('a hidden page stops, and catches up as soon as it is seen again', async () => {
  page.show('hidden');
  await pass(60 * minute);
  assert.equal(checks, 0);
  page.show('visible');
  assert.equal(checks, 1);
  await pass(6 * second);
  assert.equal(checks, 3);
});

test('a forgotten page stops after 10 minutes, and any touch wakes it', async () => {
  await pass(24 * 60 * minute);
  assert.ok(checks <= 200, `${checks} checks in a day`);
  const before = checks;
  page.touch();
  assert.equal(checks, before + 1);
  await pass(3 * second);
  assert.equal(checks, before + 2);
});

test('someone who keeps using the page keeps getting updates', async () => {
  for (let i = 0; i < 30; i++) {
    await pass(minute);
    page.touch();
  }
  assert.equal(checks, 600);
});

test('it backs off while the server is down, and recovers', async () => {
  answer = () => Promise.reject(new Error('down'));
  await pass(10 * minute);
  assert.ok(checks < 20, `${checks} checks`);
  answer = async () => {};
  page.show('visible');
  await pass(10 * second);
  const before = checks;
  await pass(30 * second);
  assert.equal(checks, before + 10);
});

test('a slow answer is never asked for twice, and nothing runs after the page is closed', async () => {
  let finish = () => {};
  answer = () => new Promise((resolve) => (finish = resolve));
  await pass(30 * second);
  page.show('visible');
  assert.equal(checks, 1);
  stop();
  finish();
  await pass(minute);
  page.touch();
  assert.equal(checks, 1);
});
