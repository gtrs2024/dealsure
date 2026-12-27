// Sends the app's emails from the account in .env. Without one, no emails are written or sent.
import nodemailer from 'nodemailer';
import { emailHtml, emailText } from '../shared/emails.ts';
import type { EmailMessage } from '../shared/types.ts';

/** Reads the account from the EMAIL_ lines in .env. Returns null when it isn't set up. */
export function emailAccount({ EMAIL_USER, EMAIL_PASSWORD, EMAIL_HOST, EMAIL_PORT }: Record<string, string | undefined>) {
  if (!EMAIL_USER || !EMAIL_PASSWORD) return null;
  const host = EMAIL_HOST || 'smtp.gmail.com';
  // Google shows an app password in groups of four letters. The spaces aren't part of it.
  const pass = host === 'smtp.gmail.com' ? EMAIL_PASSWORD.replace(/\s/g, '') : EMAIL_PASSWORD;
  return { host, port: Number(EMAIL_PORT) || 465, user: EMAIL_USER, pass };
}

/** One plain address. Commas and brackets could smuggle in more. */
const isPlainAddress = (to: string) => to.length <= 200 && /^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/.test(to);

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

export type Mailer = ReturnType<typeof createMailer>;

/** Sends the app's emails. Only the server itself can call it: there is no address on the website that sends one. */
export function createMailer(account: Account, appUrl: string) {
  const transport = connect(account);
  return {
    async send({ to, subject, ...message }: EmailMessage & { to: string }): Promise<'sent' | 'failed'> {
      if (!isPlainAddress(to)) return 'failed';
      const email = { ...message, subject: subject.replace(/\s+/g, ' ').slice(0, 200) };
      try {
        await transport.sendMail({
          from: { name: 'DealSure', address: account.user },
          to: { name: '', address: to },
          subject: email.subject,
          text: emailText(email, appUrl),
          html: emailHtml(email, appUrl),
        });
        return 'sent';
      } catch (err) {
        console.error('DealSure could not send an email:', err instanceof Error ? err.message : err);
        return 'failed';
      }
    },
  };
}
