import { neon } from '@neondatabase/serverless';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
export const sql = neon(process.env.DATABASE_URL);

export function json(res, status, body) { res.status(status).setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(body)); }
export function getBody(req) { if (!req.body) return {}; if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } } return req.body; }
export function getCookie(req, name) { const raw = req.headers.cookie || ''; const match = raw.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`)); return match ? decodeURIComponent(match.slice(name.length + 1)) : null; }
export function hashToken(token) { return createHash('sha256').update(token).digest('hex'); }
export function setSessionCookie(res, token, req) { const forwarded = String(req?.headers?.['x-forwarded-proto'] || ''); const isHttps = forwarded.includes('https') || String(req?.headers?.host || '').includes('vercel.app'); const secure = isHttps ? '; Secure' : ''; const sameSite = isHttps ? 'None' : 'Lax'; res.setHeader('Set-Cookie', `dealsure_session=${encodeURIComponent(token)}; HttpOnly${secure}; SameSite=${sameSite}; Path=/; Max-Age=2592000`); }
export function clearSessionCookie(res) { res.setHeader('Set-Cookie', 'dealsure_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0'); }
export async function hashPassword(password) { const salt = randomBytes(16).toString('hex'); const derived = await scrypt(password, salt, 64); return `${salt}:${Buffer.from(derived).toString('hex')}`; }
export async function verifyPassword(password, stored) { const [salt, expectedHex] = String(stored).split(':'); if (!salt || !expectedHex) return false; const actual = Buffer.from(await scrypt(password, salt, 64)); const expected = Buffer.from(expectedHex, 'hex'); return actual.length === expected.length && timingSafeEqual(actual, expected); }
export function publicUser(user) { return { id: user.id, username: user.username, role: user.role }; }
export function requireRole(user, role) { return user && user.role === role; }
export async function currentUser(req) { const token = getCookie(req, 'dealsure_session'); if (!token) return null; const rows = await sql`SELECT u.id, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > NOW() LIMIT 1`; return rows[0] || null; }
export async function requireUser(req, res) { const user = await currentUser(req); if (!user) { json(res, 401, { error: 'Authentication required.' }); return null; } return user; }
export function mapCampaign(row) { return { id: row.id, name: row.name, brandName: row.brand_name, creatorName: row.creator_name || undefined, deadline: row.deadline, platforms: row.platforms, deliverables: row.deliverables, status: row.status, activityLog: row.activity_log || [], currentProposal: row.current_proposal || undefined, finalAmount: row.final_amount == null ? undefined : Number(row.final_amount), submissions: row.submissions || undefined, contractHash: row.contract_hash || undefined, fraudRisk: row.fraud_risk || undefined }; }
