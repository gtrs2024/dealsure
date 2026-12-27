// Where Vercel starts the server. It answers every address under /api, and vercel.json covers the screens.
// Vercel starts copies when people visit and stops them afterwards, so nothing here may count on staying around.
import { attachDatabasePool, waitUntil } from '@vercel/functions';
import { createApp } from '../server/app.ts';
import { catchUp } from '../server/campaigns.ts';
import { readConfig } from '../server/config.ts';
import { cleanUp, HOUR, type Context } from '../server/context.ts';
import { openDatabase } from '../server/database.ts';
import { createMailer } from '../server/email.ts';
import { createKeys } from '../server/keys.ts';

async function start() {
  const config = readConfig({ ...process.env, VERCEL: '1' });
  const context: Context = {
    db: await openDatabase({ databaseUrl: config.databaseUrl, onPool: attachDatabasePool }),
    keys: createKeys(config.secret),
    now: Date.now,
    mailer: config.email && createMailer(config.email, config.appUrl),
    keepAwake: waitUntil,
  };
  return { app: createApp(context, config), context };
}

let started: ReturnType<typeof start> | undefined;
let tidyAt = 0;

/** Deals also catch up whenever someone opens them, so nothing depends on how often this runs. */
function tidy(context: Context) {
  if (Date.now() < tidyAt) return;
  tidyAt = Date.now() + HOUR;
  waitUntil(Promise.all([catchUp(context), cleanUp(context.db, Date.now())]).catch((error) => console.error('The regular clean-up failed:', error)));
}

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      const { app, context } = await (started ??= start());
      tidy(context);
      return await app.fetch(request);
    } catch (error) {
      // The next visitor gets a fresh try, instead of this same failure.
      started = undefined;
      console.error('DealSure could not start:', error instanceof Error ? error.message : error);
      return Response.json({ error: 'DealSure is not available right now. Try again in a minute.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
