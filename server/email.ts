// Sends the app's emails from your own email account while `npm run dev` is running.
// The browser can't do this itself: the account's password would be visible to everyone who opens the page.
import type { IncomingMessage, ServerResponse } from 'node:http';
import nodemailer from 'nodemailer';
import { emailHtml, emailText } from '../shared/emails.ts';
import type { EmailMessage } from '../shared/types.ts';

const maxBodyBytes = 20_000;
const maxPerHour = 60;

/** Reads the account from the EMAIL_ lines in .env. Returns null when it isn't set up. */
export function emailAccount({ EMAIL_USER, EMAIL_PASSWORD, EMAIL_HOST, EMAIL_PORT }: Record<string, string | undefined>) {
  if (!EMAIL_USER || !EMAIL_PASSWORD) return null;
  const host = EMAIL_HOST || 'smtp.gmail.com';
  // Google shows an app password in groups of four letters. The spaces aren't part of it.
  const pass = host === 'smtp.gmail.com' ? EMAIL_PASSWORD.replace(/\s/g, '') : EMAIL_PASSWORD;
  return { host, port: Number(EMAIL_PORT) || 465, user: EMAIL_USER, pass };
}

/** Only the app's own pages may send. Otherwise any website open in the same browser could use your account. */
function isFromThisApp({ headers: { host = '', origin } }: IncomingMessage) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) && origin === `http://${host}`;
}

async function readBody(req: IncomingMessage) {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > maxBodyBytes) throw new Error('Too large');
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

/** Checks the request and keeps every part to a sensible length. Returns null when something is wrong. */
function readEmail(body: any): (EmailMessage & { to: string }) | null {
  const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
  const { to, subject, heading, lines, facts = [], campaignId } = body ?? {};
  // One plain address. Commas and brackets could smuggle in more.
  if (!isText(to) || to.length > 200 || !/^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/.test(to)) return null;
  if (!isText(subject) || !isText(heading) || !Array.isArray(lines) || lines.length > 6 || !lines.every(isText)) return null;
  if (!Array.isArray(facts) || facts.length > 6 || !facts.every((fact) => Array.isArray(fact) && fact.length === 2 && fact.every(isText))) return null;
  // The button only ever leads to a campaign in this app.
  if (campaignId !== undefined && (!isText(campaignId) || !/^CMP-[A-Z0-9]{1,20}$/.test(campaignId))) return null;
  return {
    to,
    subject: subject.replace(/\s+/g, ' ').slice(0, 200),
    heading: heading.slice(0, 300),
    lines: lines.map((line) => line.slice(0, 600)),
    facts: facts.map(([label, value]) => [label.slice(0, 40), value.slice(0, 300)]),
    campaignId,
  };
}

type Account = NonNullable<ReturnType<typeof emailAccount>>;

const connect = ({ host, port, user, pass }: Account) => nodemailer.createTransport({
  host,
  port,
  secure: port === 465,
  // Never send the password over an open connection.
  requireTLS: host !== 'localhost',
  auth: { user, pass },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

/** Signs in without sending anything. Returns what is wrong, or null when the account works. */
export async function accountProblem(account: Account): Promise<string | null> {
  try {
    await connect(account).verify();
    return null;
  } catch (err) {
    if ((err as { code?: string }).code === 'EAUTH') return `${account.host} refused the address or the password. Check EMAIL_USER and EMAIL_PASSWORD in .env. Gmail needs an app password, not your normal one.`;
    return `${account.host} could not be reached: ${err instanceof Error ? err.message : err}`;
  }
}

/** Answers POST /api/email. */
export function emailHandler(account: Account | null) {
  const transport = account && connect(account);
  let recent: number[] = [];

  return async (req: IncomingMessage, res: ServerResponse) => {
    const answer = (status: number, body: object) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return answer(405, { error: 'Use POST.' });
    if (!isFromThisApp(req) || !req.headers['content-type']?.startsWith('application/json')) return answer(403, { error: 'Not allowed.' });
    if (!transport) return answer(503, { error: 'Email is not set up.' });

    const email = readEmail(await readBody(req).catch(() => null));
    if (!email) return answer(400, { error: 'This email is not valid.' });
    recent = recent.filter((time) => time > Date.now() - 60 * 60 * 1000);
    if (recent.length >= maxPerHour) return answer(429, { error: 'Too many emails in the last hour.' });
    recent.push(Date.now());

    // Checked above, so this is always the address the app runs at.
    const appUrl = `http://${req.headers.host}`;
    try {
      await transport.sendMail({
        from: { name: 'DealSure', address: account.user },
        to: { name: '', address: email.to },
        subject: email.subject,
        text: emailText(email, appUrl),
        html: emailHtml(email, appUrl),
      });
      answer(200, { sent: true });
    } catch (err) {
      console.error('DealSure could not send an email:', err instanceof Error ? err.message : err);
      answer(502, { error: 'The email could not be sent.' });
    }
  };
}
