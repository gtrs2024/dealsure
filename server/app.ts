// Every address the server answers. Each one says who may use it, and anything that isn't listed is refused.
import { Hono, type Context as Request } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import type { HttpBindings } from '@hono/node-server';
import type { z } from 'zod';
import type { CampaignAction, UserRole } from '../shared/types.ts';
import { changePassword, deleteAccount, findAccount, isReady, publicUser, register, saveProfile, saveSettings, sessionTime, signIn, signOut, type Account } from './accounts.ts';
import { act, addImage, catchUp, createDeal, getDeal, getImage, getOwnRecord, listDeals, listVersion } from './campaigns.ts';
import { HOUR, limit, MINUTE, Refusal, type Context } from './context.ts';
import * as input from './input.ts';

type Server = { Bindings: HttpBindings; Variables: { ip: string } };
type Handler = (c: Request<Server>, account: Account) => Promise<object>;
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface AppSettings {
  appUrl: string;
  proxies: number;
}

/** Who may use each address. The tests go through this list too. */
export const access: { method: Method; path: string; roles: UserRole[] | 'everyone'; needsDetails?: boolean }[] = [];

const maxJsonBytes = 200_000;
/** Just under what Vercel lets through, so the person gets a clear message. */
const maxImageBytes = 4_400_000;

export function createApp(context: Context, { appUrl, proxies }: AppSettings) {
  const app = new Hono<Server>();
  const isHttps = appUrl.startsWith('https:');
  // The `__Host-` name makes browsers insist on HTTPS and on this exact site.
  const cookie = isHttps ? '__Host-dealsure' : 'dealsure';
  const cookieOptions = { path: '/', httpOnly: true, secure: isHttps, sameSite: 'Strict' } as const;
  access.length = 0;

  // ---------- Before every request ----------

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"], scriptSrc: ["'self'"], connectSrc: ["'self'"], fontSrc: ["'self'"], imgSrc: ["'self'", 'data:'],
      // The contract and the emails carry their own look with them.
      styleSrc: ["'self'", "'unsafe-inline'"],
      baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"], frameSrc: ["'self'"], objectSrc: ["'none'"],
    },
    strictTransportSecurity: isHttps ? 'max-age=31536000; includeSubDomains' : false,
    referrerPolicy: 'same-origin',
    xFrameOptions: 'DENY',
    permissionsPolicy: { camera: [], microphone: [], geolocation: [], payment: [], usb: [] },
  }));

  const visits = createCounter(400, MINUTE);
  // An open page asks for changes about 20 times a minute, and a whole office can share one address.
  const checks = createCounter(1200, MINUTE);
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.set('ip', callerOf(c, proxies));
    const count = c.req.path === '/api/changes' ? checks : visits;
    if (!count(c.var.ip, context.now())) throw new Refusal(429, 'Too many requests. Try again in a minute.');
    // Another website open in the same browser must not be able to act for someone who is signed in here.
    if (c.req.method !== 'GET' && (c.req.header('Origin') !== appUrl || !['same-origin', undefined].includes(c.req.header('Sec-Fetch-Site')))) {
      throw new Refusal(403, 'This request did not come from DealSure.');
    }
    await next();
  });
  const tooLarge = () => {
    throw new Refusal(413, 'This is too large to send.');
  };
  const [small, large] = [maxJsonBytes, maxImageBytes].map((maxSize) => bodyLimit({ maxSize, onError: tooLarge }));
  app.use('/api/*', (c, next) => (/\/images$/.test(c.req.path) ? large : small)(c, next));

  // ---------- Adding addresses ----------

  async function read<T extends z.ZodType>(c: Request<Server>, shape: T): Promise<z.infer<T>> {
    if (!c.req.header('Content-Type')?.startsWith('application/json')) throw new Refusal(415, 'Send this as JSON.');
    const result = shape.safeParse(await c.req.json().catch(() => undefined));
    if (!result.success) throw new Refusal(400, 'Something in this request is missing, too long or not allowed.');
    return result.data;
  }

  const tokenOf = (c: Request<Server>) => getCookie(c, cookie);
  const answer = (c: Request<Server>, data: object) => (data instanceof Response ? data : c.json(data));

  /** Adds an address for these roles only. There is no way to add one without saying who may use it. */
  function allow(roles: UserRole[], method: Method, path: string, handler: Handler, { needsDetails = false } = {}) {
    access.push({ method, path, roles, needsDetails });
    app.on(method, path, async (c) => {
      const account = await findAccount(context, tokenOf(c));
      if (!account) throw new Refusal(401, 'Authentication required.');
      if (!roles.includes(account.role)) throw new Refusal(403, 'Your account is not allowed to do this.');
      if (needsDetails && !isReady(account)) throw new Refusal(403, 'Fill in your details first.');
      if (method !== 'GET') await limit(context, `changes:${account.id}`, 120, MINUTE);
      return answer(c, await handler(c, account));
    });
  }
  function allowEveryone(method: Method, path: string, handler: (c: Request<Server>) => Promise<object>) {
    access.push({ method, path, roles: 'everyone' });
    app.on(method, path, async (c) => answer(c, await handler(c)));
  }

  const all: UserRole[] = ['brand', 'creator', 'reviewer'];
  const sides: UserRole[] = ['brand', 'creator'];
  const deals = { needsDetails: true };

  // ---------- Accounts ----------

  const begin = async (c: Request<Server>, { account, token }: Awaited<ReturnType<typeof signIn>>) => {
    // A new login gets a new token, and the one this browser had before stops working.
    await signOut(context, tokenOf(c));
    setCookie(c, cookie, token, { ...cookieOptions, maxAge: sessionTime.total / 1000 });
    return { user: publicUser(account) };
  };

  allowEveryone('GET', '/api/health', async () => {
    await context.db.query('SELECT 1');
    return { ok: true };
  });
  allowEveryone('GET', '/api/me', async (c) => {
    const account = await findAccount(context, tokenOf(c));
    return { user: account && publicUser(account), emailsOn: context.mailer !== null };
  });
  allowEveryone('POST', '/api/register', async (c) => begin(c, await register(context, await read(c, input.newAccount), c.var.ip)));
  allowEveryone('POST', '/api/login', async (c) => begin(c, await signIn(context, await read(c, input.login), c.var.ip)));
  allowEveryone('POST', '/api/logout', async (c) => {
    await signOut(context, tokenOf(c));
    deleteCookie(c, cookie, cookieOptions);
    return { ok: true };
  });
  allow(all, 'POST', '/api/password', async (c, account) => {
    await changePassword(context, account, tokenOf(c)!, await read(c, input.passwordChange));
    return { ok: true };
  });
  allow(sides, 'DELETE', '/api/account', async (c, account) => {
    await deleteAccount(context, account, (await read(c, input.passwordOnly)).password);
    deleteCookie(c, cookie, cookieOptions);
    return { ok: true };
  });

  allow(sides, 'GET', '/api/profile', async (_c, { id, role, profile }) => ({ ...profile, record: role === 'brand' ? await getOwnRecord(context, id) : undefined }));
  allow(sides, 'PUT', '/api/profile', async (c, account) => saveProfile(context, account, await read(c, input.profileChanges)));
  allow(sides, 'GET', '/api/settings', async (_c, { settings }) => settings);
  allow(sides, 'PUT', '/api/settings', async (c, account) => saveSettings(context, account, await read(c, input.settings)));

  // ---------- Deals ----------
  // Being allowed here isn't enough: each deal also checks that it belongs to the person asking.

  const id = (c: Request<Server>) => c.req.param('id')!;

  allow(all, 'GET', '/api/campaigns', async (_c, account) => {
    await catchUp(context);
    return listDeals(context, account);
  }, deals);
  let caughtUpAt = 0;
  allow(all, 'GET', '/api/changes', async (_c, account) => {
    // The countdowns only need a look once a minute, however many pages are open.
    if (Math.abs(context.now() - caughtUpAt) >= MINUTE) {
      caughtUpAt = context.now();
      await catchUp(context);
    }
    // With the account, a page notices when someone else signed in from another tab.
    return { userId: account.id, version: await listVersion(context, account) };
  }, deals);
  allow(['brand'], 'POST', '/api/campaigns', async (c, account) => {
    const campaign = await read(c, input.newCampaign);
    await limit(context, `new-campaigns:${account.id}`, 30, HOUR);
    return c.json(await createDeal(context, account, campaign), 201);
  }, deals);
  allow(all, 'GET', '/api/campaigns/:id', async (c, account) => {
    await catchUp(context);
    return getDeal(context, account, id(c));
  }, deals);
  allow(all, 'POST', '/api/campaigns/:id/actions', async (c, account) => act(context, account, id(c), await read(c, input.action) as CampaignAction), deals);
  allow(['creator'], 'POST', '/api/campaigns/:id/images', async (c, account) => {
    await limit(context, `images:${account.id}`, 120, HOUR);
    return c.json(await addImage(context, account, id(c), (await read(c, input.newImage)).image), 201);
  }, deals);
  allow(all, 'GET', '/api/campaigns/:id/images/:imageId', (c, account) => getImage(context, account, id(c), c.req.param('imageId')!), deals);

  // ---------- When something goes wrong ----------

  app.all('/api/*', () => {
    throw new Refusal(404, 'Not found.');
  });
  app.onError((error, c) => {
    if (error instanceof Refusal) return c.json({ error: error.message }, error.status as 400);
    if (error instanceof HTTPException) return c.json({ error: 'This request is not valid.' }, error.status);
    // The details stay on the server. The person only learns that it failed.
    console.error(`${c.req.method} ${c.req.path} failed:`, error);
    return c.json({ error: 'Something went wrong. Please try again.' }, 500);
  });
  return app;
}

/** The address of whoever is calling. A proxy adds it at the end of the list; everything before that can be made up. */
function callerOf(c: Request<Server>, proxies: number) {
  const direct = c.env?.incoming?.socket.remoteAddress ?? 'unknown';
  if (proxies === 0) return direct;
  const list = (c.req.header('X-Forwarded-For') ?? '').split(',').map((address) => address.trim()).filter(Boolean);
  return list.at(-proxies) ?? direct;
}

/** A quick count in memory, in front of everything else. Returns false once someone has used up their share. */
function createCounter(max: number, every: number) {
  let counts = new Map<string, number>();
  let resetsAt = 0;
  return (who: string, now: number) => {
    if (now >= resetsAt) {
      counts = new Map();
      resetsAt = now + every;
    }
    counts.set(who, (counts.get(who) ?? 0) + 1);
    return counts.get(who)! <= max;
  };
}
