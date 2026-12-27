// Starts DealSure: the screens and the backend together, on one address.
// `npm run dev` builds the screens as you work. `npm start` serves the finished ones from dist/.
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app.ts';
import { catchUp, finishBackground } from './campaigns.ts';
import { readConfig } from './config.ts';
import { cleanUp, type Context } from './context.ts';
import { openDatabase } from './database.ts';
import { accountProblem, createMailer } from './email.ts';
import { createKeys } from './keys.ts';

const isDev = process.argv.includes('--dev');

async function start() {
  const config = readConfig(process.env);
  if (isDev && config.isPublic) throw new Error('Use `npm start` for a public address. `npm run dev` is only for this computer.');
  if (!isDev && !existsSync('dist/index.html')) throw new Error('Run `npm run build` first.');

  const context: Context = {
    db: await openDatabase(config),
    keys: createKeys(config.secret),
    now: Date.now,
    mailer: config.email && createMailer(config.email, config.appUrl),
  };
  const app = createApp(context, config);
  if (!isDev) {
    // Built files have a new name whenever they change, so browsers may keep them.
    app.use('/assets/*', serveStatic({ root: 'dist', onFound: (_path, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));
    // The page itself is checked every time, so an update shows at once.
    const onFound = (_path: string, c: { header: (name: string, value: string) => void }) => c.header('Cache-Control', 'no-cache');
    app.get('*', serveStatic({ root: 'dist', onFound }));
    app.get('*', serveStatic({ path: 'dist/index.html', onFound }));
  }
  const answer = getRequestListener(app.fetch);

  // Slow or silent visitors can't hold a connection open for long.
  const server = createServer({ requestTimeout: 60_000, headersTimeout: 15_000 });
  if (isDev) {
    const { createServer: createVite } = await import('vite');
    const vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
    server.on('request', (req, res) => void (req.url?.startsWith('/api/') ? answer(req, res) : vite.middlewares(req, res)));
  } else {
    server.on('request', answer);
  }

  const tidy = () => Promise.all([catchUp(context), cleanUp(context.db, Date.now())]).catch((error) => console.error('The regular clean-up failed:', error));
  const timer = setInterval(tidy, 60_000);

  let isStopping = false;
  const stop = async () => {
    if (isStopping) return;
    isStopping = true;
    clearInterval(timer);
    server.close();
    server.closeAllConnections();
    await finishBackground();
    await context.db.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  server.on('error', async (error: Error & { code?: string }) => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Stop the other program first.` : error);
    await context.db.close();
    process.exit(1);
  });
  server.listen(config.port, config.host, () => {
    console.log(`\n  DealSure is running at ${config.appUrl}\n`);
    if (!config.email) console.log('  Emails are off. The README explains how to turn them on.');
    else accountProblem(config.email).then((problem) => console.log(problem ? `  Emails can't be sent. ${problem}` : `  Emails are on, from ${config.email!.user}`));
  });
}

start().catch((error) => {
  console.error(`\nDealSure could not start. ${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
});
