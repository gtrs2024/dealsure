import express from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';
import { randomBytes } from 'crypto';

const app = express();
const port = 3001;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

const db = new Database('database.sqlite');

// Ensure tables exist
db.exec(`CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brandName TEXT NOT NULL,
  creatorName TEXT,
  deadline TEXT NOT NULL,
  platforms TEXT NOT NULL,
  deliverables TEXT NOT NULL,
  status TEXT NOT NULL,
  activityLog TEXT NOT NULL,
  currentProposal TEXT,
  finalAmount REAL,
  submissions TEXT,
  contractHash TEXT,
  fraudRisk TEXT,
  brandOwnerId TEXT,
  creatorOwnerId TEXT
)`);

db.exec(`CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  expiresAt TEXT NOT NULL
)`);

db.exec(`CREATE TABLE IF NOT EXISTS profiles (
  userId TEXT PRIMARY KEY,
  displayName TEXT,
  bio TEXT,
  description TEXT,
  profileCode TEXT
)`);

db.exec(`CREATE TABLE IF NOT EXISTS settings (
  userId TEXT PRIMARY KEY,
  emailNotifications INTEGER,
  pushNotifications INTEGER
)`);

// Ensure columns exist in case table existed previously without them
const campaignCols = db.prepare('PRAGMA table_info(campaigns)').all().map((c: any) => c.name);
if (!campaignCols.includes('brandOwnerId')) {
  db.exec('ALTER TABLE campaigns ADD COLUMN brandOwnerId TEXT');
}
if (!campaignCols.includes('creatorOwnerId')) {
  db.exec('ALTER TABLE campaigns ADD COLUMN creatorOwnerId TEXT');
}

// Preserve existing legacy data without deleting: assign first brand/creator if null
const firstBrand: any = db.prepare("SELECT id FROM users WHERE role = 'brand' LIMIT 1").get();
if (firstBrand) {
  db.prepare("UPDATE campaigns SET brandOwnerId = ? WHERE brandOwnerId IS NULL").run(firstBrand.id);
}
const firstCreator: any = db.prepare("SELECT id FROM users WHERE role = 'creator' LIMIT 1").get();
if (firstCreator) {
  db.prepare("UPDATE campaigns SET creatorOwnerId = ? WHERE creatorOwnerId IS NULL AND creatorName IS NOT NULL").run(firstCreator.id);
}

const safeJSONParse = (data: string | null, defaultValue: any) => {
  if (!data) return defaultValue;
  try {
    return JSON.parse(data);
  } catch {
    return defaultValue;
  }
};

const getCookie = (req: express.Request, name: string): string | null => {
  const raw = req.headers.cookie || '';
  const match = raw.split(';').map(p => p.trim()).find(p => p.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
};

const setSessionCookie = (res: express.Response, token: string) => {
  res.setHeader('Set-Cookie', `dealsure_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`);
};

const clearSessionCookie = (res: express.Response) => {
  res.setHeader('Set-Cookie', 'dealsure_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
};

const getAuthenticatedUser = (req: express.Request): { id: string; username: string; role: 'creator' | 'brand' } | null => {
  const token = getCookie(req, 'dealsure_session');
  if (token) {
    const session: any = db.prepare('SELECT userId, expiresAt FROM sessions WHERE token = ?').get(token);
    if (session && new Date(session.expiresAt) > new Date()) {
      const user: any = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(session.userId);
      if (user) return user;
    }
  }
  const headerUserId = req.headers['x-user-id'] as string;
  if (headerUserId) {
    const user: any = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(headerUserId);
    if (user) return user;
  }
  return null;
};

app.get('/api/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const user = getAuthenticatedUser(req);
  res.json({ user: user ? { id: user.id, username: user.username, role: user.role } : null });
});

app.post('/api/logout', (req, res) => {
  const token = getCookie(req, 'dealsure_session');
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/campaigns', (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    res.setHeader('Cache-Control', 'no-store');
    let rows: any[] = [];
    if (user.role === 'brand') {
      rows = db.prepare('SELECT * FROM campaigns WHERE brandOwnerId = ?').all(user.id);
    } else if (user.role === 'creator') {
      rows = db.prepare("SELECT * FROM campaigns WHERE creatorOwnerId = ? OR status = 'waiting'").all(user.id);
    }
    res.json(rows.map((row: any) => ({
      ...row,
      platforms: safeJSONParse(row.platforms, []),
      deliverables: safeJSONParse(row.deliverables, {}),
      activityLog: safeJSONParse(row.activityLog, []),
      currentProposal: row.currentProposal ? safeJSONParse(row.currentProposal, undefined) : undefined,
      submissions: row.submissions ? safeJSONParse(row.submissions, undefined) : undefined
    })));
  } catch {
    res.status(500).json({ error: 'Failed to fetch campaigns' });
  }
});

app.get('/api/campaigns/:id', (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    const { id } = req.params;
    const existing: any = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Campaign not found' });
    const isBrandOwner = user.role === 'brand' && existing.brandOwnerId === user.id;
    const isCreatorOwner = user.role === 'creator' && existing.creatorOwnerId === user.id;
    const isCreatorWaiting = user.role === 'creator' && existing.status === 'waiting';
    if (!isBrandOwner && !isCreatorOwner && !isCreatorWaiting) {
      return res.status(403).json({ error: 'You do not have permission to view this campaign' });
    }
    res.json({
      ...existing,
      platforms: safeJSONParse(existing.platforms, []),
      deliverables: safeJSONParse(existing.deliverables, {}),
      activityLog: safeJSONParse(existing.activityLog, []),
      currentProposal: existing.currentProposal ? safeJSONParse(existing.currentProposal, undefined) : undefined,
      submissions: existing.submissions ? safeJSONParse(existing.submissions, undefined) : undefined
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch campaign' });
  }
});

app.post('/api/campaigns', (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    if (user.role !== 'brand') return res.status(403).json({ error: 'Only brands can create campaigns' });
    const campaign = req.body;
    db.prepare(`INSERT INTO campaigns (id, brandOwnerId, creatorOwnerId, name, brandName, creatorName, deadline, platforms, deliverables, status, activityLog, currentProposal, finalAmount, submissions, contractHash, fraudRisk) VALUES (@id, @brandOwnerId, @creatorOwnerId, @name, @brandName, @creatorName, @deadline, @platforms, @deliverables, @status, @activityLog, @currentProposal, @finalAmount, @submissions, @contractHash, @fraudRisk)`).run({
      id: campaign.id,
      brandOwnerId: user.id,
      creatorOwnerId: null,
      name: campaign.name,
      brandName: campaign.brandName,
      creatorName: campaign.creatorName || null,
      deadline: campaign.deadline,
      platforms: JSON.stringify(campaign.platforms),
      deliverables: JSON.stringify(campaign.deliverables),
      status: campaign.status || 'waiting',
      activityLog: JSON.stringify(campaign.activityLog || [{ id: Math.random().toString(36).substring(2, 9), message: 'Campaign created', timestamp: new Date().toISOString() }]),
      currentProposal: campaign.currentProposal ? JSON.stringify(campaign.currentProposal) : null,
      finalAmount: campaign.finalAmount || null,
      submissions: campaign.submissions ? JSON.stringify(campaign.submissions) : null,
      contractHash: campaign.contractHash || ('0x' + randomBytes(20).toString('hex')),
      fraudRisk: campaign.fraudRisk || 'Low'
    });
    res.status(201).json({ message: 'Campaign created successfully' });
  } catch {
    res.status(500).json({ error: 'Failed to create campaign' });
  }
});

app.put('/api/campaigns/:id', (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    const { id } = req.params;
    const updates = req.body;
    const existing: any = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Campaign not found' });

    const isBrandOwner = user.role === 'brand' && existing.brandOwnerId === user.id;
    const isCreatorOwner = user.role === 'creator' && existing.creatorOwnerId === user.id;
    const isJoin = user.role === 'creator' && existing.status === 'waiting' && ['accepted', 'declined'].includes(updates.status);

    if (!isBrandOwner && !isCreatorOwner && !isJoin) {
      return res.status(403).json({ error: 'You do not have permission to update this campaign' });
    }

    let creatorOwnerId = existing.creatorOwnerId;
    let creatorName = existing.creatorName;
    if (isJoin && updates.status === 'accepted') {
      creatorOwnerId = user.id;
      creatorName = updates.creatorName || user.username;
    }

    const activity = safeJSONParse(existing.activityLog, []);
    if (updates.logMessage) {
      activity.push({ id: Math.random().toString(36).substring(2, 9), message: updates.logMessage, timestamp: new Date().toISOString() });
      delete updates.logMessage;
    }

    const record = {
      ...existing,
      ...updates,
      creatorOwnerId,
      creatorName: creatorName || existing.creatorName,
      platforms: updates.platforms ? JSON.stringify(updates.platforms) : existing.platforms,
      deliverables: updates.deliverables ? JSON.stringify(updates.deliverables) : existing.deliverables,
      currentProposal: updates.currentProposal !== undefined ? JSON.stringify(updates.currentProposal) : existing.currentProposal,
      submissions: updates.submissions !== undefined ? JSON.stringify(updates.submissions) : existing.submissions,
      activityLog: JSON.stringify(activity)
    };

    db.prepare(`UPDATE campaigns SET name=@name, brandName=@brandName, creatorName=@creatorName, creatorOwnerId=@creatorOwnerId, deadline=@deadline, platforms=@platforms, deliverables=@deliverables, status=@status, activityLog=@activityLog, currentProposal=@currentProposal, finalAmount=@finalAmount, submissions=@submissions, contractHash=@contractHash, fraudRisk=@fraudRisk WHERE id=@id`).run({ ...record, id });
    res.json({ message: 'Campaign updated successfully' });
  } catch {
    res.status(500).json({ error: 'Failed to update campaign' });
  }
});

app.post('/api/register', (req, res) => {
  try {
    const { username, password, role } = req.body;
    if (!username || !password || !role) return res.status(400).json({ error: 'Username, password, and role are required' });
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) return res.status(409).json({ error: 'Username already exists' });
    const id = Math.random().toString(36).substring(2, 15);
    db.prepare('INSERT INTO users(id, username, password, role) VALUES (?, ?, ?, ?)').run(id, username, password, role);
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token, userId, expiresAt) VALUES (?, ?, ?)').run(token, id, expiresAt);
    setSessionCookie(res, token);
    res.status(201).json({ user: { id, username, role } });
  } catch {
    res.status(500).json({ error: 'Failed to register user' });
  }
});

app.post('/api/login', (req, res) => {
  try {
    const { username, password } = req.body;
    const user: any = db.prepare('SELECT id, username, password, role FROM users WHERE username = ?').get(username);
    if (!user || user.password !== password) return res.status(401).json({ error: 'Invalid username or password' });
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token, userId, expiresAt) VALUES (?, ?, ?)').run(token, user.id, expiresAt);
    setSessionCookie(res, token);
    res.json({ user: { id: user.id, username: user.username, role: user.role } });
  } catch {
    res.status(500).json({ error: 'Failed to log in' });
  }
});

app.get('/api/profile', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  let profile: any = db.prepare('SELECT displayName, bio, description, profileCode FROM profiles WHERE userId = ?').get(user.id);
  if (!profile) {
    const code = (user.role === 'creator' ? 'CR-' : 'BR-') + randomBytes(3).toString('hex').toUpperCase();
    db.prepare('INSERT INTO profiles (userId, displayName, bio, description, profileCode) VALUES (?, ?, ?, ?, ?)').run(user.id, '', '', '', code);
    profile = { displayName: '', bio: '', description: '', profileCode: code };
  }
  res.json({ display_name: profile.displayName, bio: profile.bio, description: profile.description, profile_code: profile.profileCode });
});

app.put('/api/profile', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  const { name, bio, description } = req.body;
  const existing: any = db.prepare('SELECT profileCode FROM profiles WHERE userId = ?').get(user.id);
  const code = existing?.profileCode || ((user.role === 'creator' ? 'CR-' : 'BR-') + randomBytes(3).toString('hex').toUpperCase());
  db.prepare(`INSERT INTO profiles (userId, displayName, bio, description, profileCode) VALUES (?, ?, ?, ?, ?) ON CONFLICT(userId) DO UPDATE SET displayName = excluded.displayName, bio = excluded.bio, description = excluded.description`).run(user.id, name || '', bio || '', description || '', code);
  res.json({ ok: true });
});

app.get('/api/settings', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  const settings: any = db.prepare('SELECT emailNotifications, pushNotifications FROM settings WHERE userId = ?').get(user.id);
  res.json({ email_notifications: settings ? Boolean(settings.emailNotifications) : true, push_notifications: settings ? Boolean(settings.pushNotifications) : false });
});

app.put('/api/settings', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  const { emailNotifications, pushNotifications } = req.body;
  db.prepare(`INSERT INTO settings (userId, emailNotifications, pushNotifications) VALUES (?, ?, ?) ON CONFLICT(userId) DO UPDATE SET emailNotifications = excluded.emailNotifications, pushNotifications = excluded.pushNotifications`).run(user.id, emailNotifications ? 1 : 0, pushNotifications ? 1 : 0);
  res.json({ ok: true });
});

app.post('/api/password', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const dbUser: any = db.prepare('SELECT password FROM users WHERE id = ?').get(user.id);
  if (!dbUser || dbUser.password !== currentPassword) return res.status(400).json({ error: 'Current password is incorrect' });
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(newPassword, user.id);
  res.json({ ok: true });
});

app.delete('/api/account', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  db.prepare('DELETE FROM sessions WHERE userId = ?').run(user.id);
  db.prepare('DELETE FROM profiles WHERE userId = ?').run(user.id);
  db.prepare('DELETE FROM settings WHERE userId = ?').run(user.id);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.listen(port, () => console.log(`Backend server running at http://localhost:${port}`));
