// All cryptography lives here. It only uses Node's own, well-tested functions.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { Refusal } from './context.ts';

export type Keys = ReturnType<typeof createKeys>;

export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string | Uint8Array) => createHash('sha256').update(value).digest();
export const randomHex = (bytes: number) => randomBytes(bytes).toString('hex');

/** An invite code. It has no letters that look like a number, and about 590 trillion possibilities. */
const codeLetters = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newInviteCode = () => `CMP-${Array.from({ length: 10 }, () => codeLetters[randomInt(codeLetters.length)]).join('')}`;

// OWASP's advice for scrypt: 32 MB of memory for every guess.
const cost = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

/** Hashing is slow on purpose, so only a few run at once. Otherwise many sign-ins together could use up the server's memory. */
let running = 0;
const queue: (() => void)[] = [];
async function slowHash(password: Buffer, salt: Buffer) {
  if (queue.length >= 100) throw new Refusal(503, 'DealSure is very busy. Try again in a minute.');
  if (running >= 3) await new Promise<void>((resolve) => queue.push(resolve));
  else running++;
  try {
    return await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 32, cost, (error, hash) => (error ? reject(error) : resolve(hash))));
  } finally {
    const next = queue.shift();
    if (next) next();
    else running--;
  }
}

/** Makes a separate key for each purpose from the one secret in .env. */
export function createKeys(secret: string) {
  const derive = (purpose: string) => Buffer.from(hkdfSync('sha256', secret, 'dealsure', purpose, 32));
  const [dataKey, lookupKey, passwordKey, auditKey] = ['data', 'lookup', 'password', 'audit'].map(derive);
  const mac = (key: Buffer, value: string | Buffer) => createHmac('sha256', key).update(value).digest();
  const hash = (password: string, salt: Buffer) => slowHash(mac(passwordKey, password.normalize('NFKC')), salt);

  /** Encrypts with AES-256-GCM. `belongsTo` names the row, so a value moved to another row no longer opens. */
  const seal = (value: Buffer, belongsTo: string) => {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', dataKey, nonce).setAAD(Buffer.from(belongsTo));
    const hidden = Buffer.concat([cipher.update(value), cipher.final()]);
    return Buffer.concat([Buffer.from([1]), nonce, cipher.getAuthTag(), hidden]);
  };
  /** Throws when the value was changed, belongs to another row, or was sealed with another secret. */
  const open = (sealed: Uint8Array, belongsTo: string) => {
    const bytes = Buffer.from(sealed);
    if (bytes[0] !== 1 || bytes.length < 29) throw new Error(`The saved data of ${belongsTo} can't be read.`);
    const decipher = createDecipheriv('aes-256-gcm', dataKey, bytes.subarray(1, 13), { authTagLength: 16 }).setAAD(Buffer.from(belongsTo)).setAuthTag(bytes.subarray(13, 29));
    return Buffer.concat([decipher.update(bytes.subarray(29)), decipher.final()]);
  };

  return {
    seal,
    open,
    sealJson: (value: unknown, belongsTo: string) => seal(Buffer.from(JSON.stringify(value)), belongsTo),
    openJson: <T>(sealed: Uint8Array, belongsTo: string): T => JSON.parse(open(sealed, belongsTo).toString('utf8')),

    /** Finds an address again without saving it readably. */
    lookup: (value: string) => mac(lookupKey, value),
    auditMac: (value: string | Buffer) => mac(auditKey, value),

    async hashPassword(password: string) {
      const salt = randomBytes(16);
      return `${salt.toString('base64')}.${(await hash(password, salt)).toString('base64')}`;
    },
    /** Takes just as long when there is no such account, so the time doesn't give away who has one. */
    async isPassword(password: string, saved: string | undefined) {
      const [salt, expected] = (saved ?? '').split('.').map((part) => Buffer.from(part, 'base64'));
      const given = await hash(password, saved ? salt : randomBytes(16));
      return saved !== undefined && expected.length === given.length && timingSafeEqual(given, expected);
    },
  };
}
