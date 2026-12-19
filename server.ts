import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getProviderStatus, sendEmailOtp, sendSmsOtp } from './server/otpProviders.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const STORE_DIR = path.join(DATA, 'store');
const TOKEN_DAYS = 30;
const SHARE_DAYS = 30;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const COOKIE_NAME = 'br_session';

fs.mkdirSync(STORE_DIR, { recursive: true });

const NAME_RE = /^[A-Za-z0-9._-]{3,32}$/;
const HEX_RE = /^[0-9a-f]{16,128}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+[1-9]\d{7,14}$/;
const SHARE_ID_RE = /^[0-9a-f]{24,48}$/;

interface UserRecord {
  name: string;
  salt: string;
  created: number;
  pws: string;
  pwh: string;
  email?: string | null;
  emailVerified?: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
}

interface SessionRecord {
  id: string;
  key: string;
  created: number;
  lastSeen: number;
  exp: number;
  userAgent: string;
}

interface OtpChallenge {
  id: string;
  userKey: string | null;
  channel: 'email' | 'sms';
  target: string;
  purpose: 'verify_email' | 'verify_phone' | 'reset_password';
  salt: string;
  hash: string;
  created: number;
  exp: number;
  attempts: number;
  used: boolean;
}

interface ShareRecordStored {
  id: string;
  ownerKey: string;
  title: string;
  created: number;
  exp: number;
  brief: unknown;
  imageCount: number;
}

interface AuthedContext {
  key: string;
  hash: string;
  viaCookie: boolean;
}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const sha = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');

function confinedPath(baseDir: string, filename: string): string {
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

const fileOfUserStore = (key: string): string => confinedPath(STORE_DIR, `${sha(key)}.json`);

function readJSON<T>(filePath: string, dflt: T): T {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return dflt;
  }
}

function writeJSON(filePath: string, value: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), 'utf8');
  fs.renameSync(tmp, filePath);
}

const USERS_F = path.join(DATA, 'users.json');
const SESS_F = path.join(DATA, 'sessions.json');
const OTPS_F = path.join(DATA, 'otps.json');
const SHARES_F = path.join(DATA, 'shares.json');

const users: Record<string, UserRecord> = readJSON<Record<string, UserRecord>>(USERS_F, {});
const rawSessions = readJSON<Record<string, Partial<SessionRecord> & { key: string; exp: number }>>(SESS_F, {});
const sessions: Record<string, SessionRecord> = {};
for (const [h, s] of Object.entries(rawSessions)) {
  if (s && typeof s.key === 'string' && Number.isFinite(s.exp)) {
    sessions[h] = {
      id: typeof s.id === 'string' ? s.id : h.slice(0, 16),
      key: s.key,
      created: Number.isFinite(s.created) ? Number(s.created) : s.exp - TOKEN_DAYS * 864e5,
      lastSeen: Number.isFinite(s.lastSeen) ? Number(s.lastSeen) : Date.now(),
      exp: s.exp,
      userAgent: typeof s.userAgent === 'string' ? s.userAgent : 'Browser session',
    };
  }
}
const otps: Record<string, OtpChallenge> = readJSON<Record<string, OtpChallenge>>(OTPS_F, {});
const shares: Record<string, ShareRecordStored> = readJSON<Record<string, ShareRecordStored>>(SHARES_F, {});

const saveUsers = () => writeJSON(USERS_F, users);
const saveSessions = () => writeJSON(SESS_F, sessions);
const saveOtps = () => writeJSON(OTPS_F, otps);
const saveShares = () => writeJSON(SHARES_F, shares);

function scryptHex(input: string, salt: string): string {
  return crypto.scryptSync(input, salt, 32).toString('hex');
}

function timingSafeHexEq(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function pwOk(rec: UserRecord, clientHash: string): boolean {
  return timingSafeHexEq(scryptHex(clientHash, rec.pws), rec.pwh);
}

function sanitizeUser(key: string, u: UserRecord) {
  return {
    name: u.name,
    key,
    created: u.created,
    email: u.email || null,
    emailVerified: Boolean(u.email && u.emailVerified),
    phone: u.phone || null,
    phoneVerified: Boolean(u.phone && u.phoneVerified),
  };
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isSecureRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || xfProto === 'https' || process.env.NODE_ENV === 'production';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = TOKEN_DAYS * 24 * 60 * 60;
  const parts = [`${COOKIE_NAME}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAge}`];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function checkSameOriginForCookie(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const origin = req.headers.origin;
  if (!origin) {
    return req.headers['x-requested-with'] === 'BriefReady';
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function cleanupExpired(): void {
  const now = Date.now();
  let sChanged = false;
  for (const h of Object.keys(sessions)) {
    if (sessions[h].exp < now || !own(users, sessions[h].key)) {
      delete sessions[h];
      sChanged = true;
    }
  }
  if (sChanged) saveSessions();

  let oChanged = false;
  for (const id of Object.keys(otps)) {
    if (otps[id].exp < now - 60_000 || otps[id].used) {
      delete otps[id];
      oChanged = true;
    }
  }
  if (oChanged) saveOtps();

  let shChanged = false;
  for (const id of Object.keys(shares)) {
    if (shares[id].exp < now) {
      delete shares[id];
      shChanged = true;
    }
  }
  if (shChanged) saveShares();
}

function createSession(key: string, req: Request): string {
  cleanupExpired();
  const token = crypto.randomBytes(32).toString('hex');
  const h = sha(token);
  const now = Date.now();
  sessions[h] = {
    id: crypto.randomBytes(8).toString('hex'),
    key,
    created: now,
    lastSeen: now,
    exp: now + TOKEN_DAYS * 864e5,
    userAgent: String(req.headers['user-agent'] || 'Browser').slice(0, 140),
  };
  saveSessions();
  return token;
}

function getAuth(req: Request): AuthedContext | null {
  const authHeader = req.headers.authorization || '';
  const m = /^Bearer ([0-9a-f]{64})$/.exec(authHeader);
  let token: string | null = null;
  let viaCookie = false;
  if (m) {
    token = m[1];
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[COOKIE_NAME] && /^[0-9a-f]{64}$/.test(cookies[COOKIE_NAME])) {
      token = cookies[COOKIE_NAME];
      viaCookie = true;
    }
  }
  if (!token) return null;
  const h = sha(token);
  const s = sessions[h];
  if (!s || s.exp < Date.now() || !own(users, s.key)) return null;
  if (viaCookie && !checkSameOriginForCookie(req)) return null;
  // Touch lastSeen sparsely (every 5 minutes) to avoid excessive disk writes
  if (Date.now() - s.lastSeen > 5 * 60_000) {
    s.lastSeen = Date.now();
    saveSessions();
  }
  return { key: s.key, hash: h, viaCookie };
}

function findUserByIdentifier(raw: string): { key: string; user: UserRecord } | null {
  const val = raw.trim();
  const lower = val.toLowerCase();
  if (NAME_RE.test(lower) && own(users, lower)) {
    return { key: lower, user: users[lower] };
  }
  if (EMAIL_RE.test(lower)) {
    for (const [k, u] of Object.entries(users)) {
      if (u.email && u.email.toLowerCase() === lower && u.emailVerified) {
        return { key: k, user: u };
      }
    }
  }
  if (PHONE_RE.test(val)) {
    for (const [k, u] of Object.entries(users)) {
      if (u.phone && u.phone === val && u.phoneVerified) {
        return { key: k, user: u };
      }
    }
  }
  return null;
}

function findUserByEmailOrPhoneUnverified(channel: 'email' | 'sms', target: string): { key: string; user: UserRecord } | null {
  const norm = channel === 'email' ? target.toLowerCase() : target;
  for (const [k, u] of Object.entries(users)) {
    if (channel === 'email' && u.email && u.email.toLowerCase() === norm) return { key: k, user: u };
    if (channel === 'sms' && u.phone && u.phone === norm) return { key: k, user: u };
  }
  return null;
}

/* Rate limiting: login & OTP */
const loginFails = new Map<string, { n: number; t: number }>();
const otpLimits = new Map<string, { n: number; t: number }>();

function isRateLimited(map: Map<string, { n: number; t: number }>, id: string, max: number, windowMs: number): boolean {
  const f = map.get(id);
  return Boolean(f && f.n >= max && Date.now() - f.t < windowMs);
}

function recordHit(map: Map<string, { n: number; t: number }>, id: string, windowMs: number): void {
  const f = map.get(id);
  if (!f || Date.now() - f.t >= windowMs) {
    map.set(id, { n: 1, t: Date.now() });
  } else {
    f.n += 1;
  }
}

function clientIp(req: Request): string {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '30mb' }));

// Reject malformed JSON cleanly
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
  if (err && err.type === 'entity.too.large') {
    res.status(413).json({ error: 'too_large' });
    return;
  }
  if (err && err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'bad_json' });
    return;
  }
  next(err);
});

const api = express.Router();
api.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

api.get('/ping', (_req, res) => {
  res.json({ app: 'briefready', ok: true, providers: getProviderStatus() });
});

api.get('/auth/providers', (_req, res) => {
  res.json(getProviderStatus());
});

api.get('/auth/me', (req, res) => {
  const a = getAuth(req);
  if (!a) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({ authenticated: true, user: sanitizeUser(a.key, users[a.key]) });
});

// Lookup salt by username, verified email, or verified phone (for PBKDF2 derivation before login)
api.get('/user/:identifier', (req, res) => {
  const raw = decodeURIComponent(req.params.identifier || '');
  const found = findUserByIdentifier(raw);
  if (!found) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.json({
    name: found.user.name,
    key: found.key,
    salt: found.user.salt,
    created: found.user.created,
  });
});

api.post('/signup', (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const key = name.toLowerCase();
  const emailRaw = String(b.email || '').trim().toLowerCase();
  const phoneRaw = String(b.phone || '').trim();

  if (!NAME_RE.test(name) || !HEX_RE.test(String(b.salt || '')) || !HEX_RE.test(String(b.hash || ''))) {
    res.status(400).json({ error: 'invalid', message: 'Check username (3–32 chars) and password format.' });
    return;
  }
  if (own(users, key)) {
    res.status(409).json({ error: 'exists', message: 'That username already exists. Sign in instead.' });
    return;
  }
  if (emailRaw) {
    if (!EMAIL_RE.test(emailRaw)) {
      res.status(400).json({ error: 'invalid_email', message: 'Enter a valid email address.' });
      return;
    }
    if (findUserByEmailOrPhoneUnverified('email', emailRaw)) {
      res.status(409).json({ error: 'email_exists', message: 'That email address is already linked to an account.' });
      return;
    }
  }
  if (phoneRaw) {
    if (!PHONE_RE.test(phoneRaw)) {
      res.status(400).json({ error: 'invalid_phone', message: 'Use international phone format (e.g. +919876543210).' });
      return;
    }
    if (findUserByEmailOrPhoneUnverified('sms', phoneRaw)) {
      res.status(409).json({ error: 'phone_exists', message: 'That phone number is already linked to an account.' });
      return;
    }
  }

  const pws = crypto.randomBytes(16).toString('hex');
  const created = Number.isFinite(Number(b.created)) && Number(b.created) > 0 && Number(b.created) <= Date.now()
    ? Number(b.created)
    : Date.now();

  users[key] = {
    name,
    salt: String(b.salt),
    created,
    pws,
    pwh: scryptHex(String(b.hash), pws),
    email: emailRaw || null,
    emailVerified: false,
    phone: phoneRaw || null,
    phoneVerified: false,
  };
  saveUsers();

  const token = createSession(key, req);
  setSessionCookie(req, res, token);
  res.json({ token, name, created, user: sanitizeUser(key, users[key]) });
});

api.post('/login', (req, res) => {
  const b = req.body || {};
  const identifier = String(b.key || b.identifier || '').trim();
  const ip = clientIp(req);
  const rateId = `${ip}|${identifier.toLowerCase()}`;
  if (isRateLimited(loginFails, rateId, 8, 15 * 60_000)) {
    res.status(429).json({ error: 'throttled', message: 'Too many failed attempts. Wait 15 minutes and try again.' });
    return;
  }
  const found = findUserByIdentifier(identifier);
  if (!found || !HEX_RE.test(String(b.hash || '')) || !pwOk(found.user, String(b.hash))) {
    recordHit(loginFails, rateId, 15 * 60_000);
    res.status(401).json({ error: 'bad_credentials', message: 'Incorrect credentials. Try again.' });
    return;
  }
  loginFails.delete(rateId);
  const token = createSession(found.key, req);
  setSessionCookie(req, res, token);
  res.json({ token, name: found.user.name, user: sanitizeUser(found.key, found.user) });
});

// Forgot-password OTP request (PUBLIC — strictly real provider delivery, never simulates!)
api.post('/auth/password/reset/request', async (req, res) => {
  cleanupExpired();
  const b = req.body || {};
  const channel: 'email' | 'sms' = b.channel === 'sms' ? 'sms' : 'email';
  const rawTarget = String(b.target || '').trim();
  const ip = clientIp(req);

  if (isRateLimited(otpLimits, `reset|${ip}`, 8, 15 * 60_000)) {
    res.status(429).json({ error: 'throttled', message: 'Too many recovery requests. Please wait 15 minutes.' });
    return;
  }
  recordHit(otpLimits, `reset|${ip}`, 15 * 60_000);

  const providers = getProviderStatus();
  if (channel === 'email' && !providers.email.configured) {
    res.status(503).json({
      error: 'provider_not_configured',
      channel: 'email',
      message: 'Email OTP delivery is not configured on this server. Set RESEND_API_KEY + EMAIL_FROM (or SMTP_HOST/SMTP_USER/SMTP_PASS) in server environment variables.',
    });
    return;
  }
  if (channel === 'sms' && !providers.sms.configured) {
    res.status(503).json({
      error: 'provider_not_configured',
      channel: 'sms',
      message: 'SMS OTP delivery is not configured on this server. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in server environment variables.',
    });
    return;
  }

  if (channel === 'email' && !EMAIL_RE.test(rawTarget.toLowerCase())) {
    res.status(400).json({ error: 'invalid_email', message: 'Enter a valid Gmail/email address.' });
    return;
  }
  if (channel === 'sms' && !PHONE_RE.test(rawTarget)) {
    res.status(400).json({ error: 'invalid_phone', message: 'Use international format (e.g. +919876543210).' });
    return;
  }

  const target = channel === 'email' ? rawTarget.toLowerCase() : rawTarget;
  // Find account with a verified matching contact
  let matchedKey: string | null = null;
  for (const [k, u] of Object.entries(users)) {
    if (channel === 'email' && u.email && u.email.toLowerCase() === target && u.emailVerified) {
      matchedKey = k;
      break;
    }
    if (channel === 'sms' && u.phone && u.phone === target && u.phoneVerified) {
      matchedKey = k;
      break;
    }
  }

  if (!matchedKey) {
    // Return uniform response to prevent account enumeration
    res.json({ ok: true, message: 'If a verified account matches that contact, a 6-digit recovery code has been sent.' });
    return;
  }

  const recent = Object.values(otps).find(
    (c) => !c.used && c.purpose === 'reset_password' && c.channel === channel && c.target === target && Date.now() - c.created < OTP_COOLDOWN_MS
  );
  if (recent) {
    const waitSec = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - recent.created)) / 1000);
    res.status(429).json({ error: 'cooldown', message: `Please wait ${waitSec}s before requesting another code.` });
    return;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const id = crypto.randomBytes(16).toString('hex');
  const challenge: OtpChallenge = {
    id,
    userKey: matchedKey,
    channel,
    target,
    purpose: 'reset_password',
    salt,
    hash: scryptHex(code, salt),
    created: Date.now(),
    exp: Date.now() + OTP_TTL_MS,
    attempts: 0,
    used: false,
  };

  try {
    if (channel === 'email') {
      await sendEmailOtp(target, code, 'reset_password');
    } else {
      await sendSmsOtp(target, code, 'reset_password');
    }
  } catch (err) {
    const e = err as Error & { code?: string };
    res.status(e.code === 'provider_not_configured' ? 503 : 502).json({
      error: e.code || 'delivery_failed',
      message: e.message || 'Could not deliver OTP code. Check provider configuration.',
    });
    return;
  }

  // Invalidate prior active reset challenges for this target
  for (const ch of Object.values(otps)) {
    if (ch.purpose === 'reset_password' && ch.channel === channel && ch.target === target) ch.used = true;
  }
  otps[id] = challenge;
  saveOtps();
  res.json({ ok: true, message: 'If a verified account matches that contact, a 6-digit recovery code has been sent.' });
});

// Forgot-password OTP confirmation + password update (PUBLIC)
api.post('/auth/password/reset/confirm', (req, res) => {
  cleanupExpired();
  const b = req.body || {};
  const channel: 'email' | 'sms' = b.channel === 'sms' ? 'sms' : 'email';
  const rawTarget = String(b.target || '').trim();
  const target = channel === 'email' ? rawTarget.toLowerCase() : rawTarget;
  const code = String(b.code || '').trim();
  const newSalt = String(b.salt || '');
  const newHash = String(b.hash || '');

  if (!/^\d{6}$/.test(code) || !HEX_RE.test(newSalt) || !HEX_RE.test(newHash)) {
    res.status(400).json({ error: 'invalid', message: 'Enter the 6-digit code and a valid new password.' });
    return;
  }

  const challenge = Object.values(otps)
    .filter((c) => !c.used && c.purpose === 'reset_password' && c.channel === channel && c.target === target && c.exp > Date.now())
    .sort((a, z) => z.created - a.created)[0];

  if (!challenge || !challenge.userKey || !own(users, challenge.userKey)) {
    res.status(400).json({ error: 'invalid_code', message: 'Invalid or expired recovery code.' });
    return;
  }

  challenge.attempts += 1;
  if (challenge.attempts > OTP_MAX_ATTEMPTS) {
    challenge.used = true;
    saveOtps();
    res.status(429).json({ error: 'too_many_attempts', message: 'Too many wrong attempts. Request a new code.' });
    return;
  }

  if (!timingSafeHexEq(scryptHex(code, challenge.salt), challenge.hash)) {
    saveOtps();
    res.status(400).json({ error: 'invalid_code', message: 'Incorrect recovery code.' });
    return;
  }

  challenge.used = true;
  saveOtps();

  const u = users[challenge.userKey];
  u.salt = newSalt;
  u.pws = crypto.randomBytes(16).toString('hex');
  u.pwh = scryptHex(newHash, u.pws);
  saveUsers();

  // Revoke all existing sessions after password recovery
  for (const h of Object.keys(sessions)) {
    if (sessions[h].key === challenge.userKey) delete sessions[h];
  }
  saveSessions();

  res.json({ ok: true, message: 'Password reset successfully. Sign in with your new password.' });
});

// Public read-only shared brief endpoint
api.get('/public/share/:id', (req, res) => {
  cleanupExpired();
  const id = String(req.params.id || '');
  if (!SHARE_ID_RE.test(id) || !own(shares, id)) {
    res.status(404).json({ error: 'not_found', message: 'This shared brief link is invalid or has expired.' });
    return;
  }
  const s = shares[id];
  res.json({
    id: s.id,
    title: s.title,
    created: s.created,
    exp: s.exp,
    brief: s.brief,
    imageCount: s.imageCount,
  });
});

// Protected routes below require valid Bearer token or HttpOnly session cookie
api.use((req, res, next) => {
  const a = getAuth(req);
  if (!a) {
    res.status(401).json({ error: 'unauthorized', message: 'Please sign in again.' });
    return;
  }
  (req as Request & { authCtx?: AuthedContext }).authCtx = a;
  next();
});

const ctxOf = (req: Request): AuthedContext => (req as Request & { authCtx: AuthedContext }).authCtx;

api.post('/logout', (req, res) => {
  const a = ctxOf(req);
  delete sessions[a.hash];
  saveSessions();
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Active sessions management
api.get('/auth/sessions', (req, res) => {
  cleanupExpired();
  const a = ctxOf(req);
  const list = Object.entries(sessions)
    .filter(([, s]) => s.key === a.key)
    .map(([h, s]) => ({
      id: s.id,
      current: h === a.hash,
      created: s.created,
      lastSeen: s.lastSeen,
      exp: s.exp,
      userAgent: s.userAgent,
    }))
    .sort((x, y) => (x.current ? -1 : y.current ? 1 : y.lastSeen - x.lastSeen));
  res.json({ sessions: list });
});

api.delete('/auth/sessions/:id', (req, res) => {
  const a = ctxOf(req);
  const sid = String(req.params.id || '');
  let foundHash: string | null = null;
  for (const [h, s] of Object.entries(sessions)) {
    if (s.key === a.key && s.id === sid) {
      foundHash = h;
      break;
    }
  }
  if (!foundHash) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  delete sessions[foundHash];
  saveSessions();
  if (foundHash === a.hash) clearSessionCookie(req, res);
  res.json({ ok: true, signedOutCurrent: foundHash === a.hash });
});

api.post('/auth/sessions/revoke-others', (req, res) => {
  const a = ctxOf(req);
  let removed = 0;
  for (const h of Object.keys(sessions)) {
    if (sessions[h].key === a.key && h !== a.hash) {
      delete sessions[h];
      removed += 1;
    }
  }
  saveSessions();
  res.json({ ok: true, removed });
});

// Secure password change
api.post('/password', (req, res) => {
  const a = ctxOf(req);
  const b = req.body || {};
  const u = users[a.key];
  if (!HEX_RE.test(String(b.oldHash || '')) || !HEX_RE.test(String(b.hash || '')) || !HEX_RE.test(String(b.salt || ''))) {
    res.status(400).json({ error: 'invalid', message: 'Invalid password payload.' });
    return;
  }
  if (!pwOk(u, String(b.oldHash))) {
    res.status(401).json({ error: 'bad_credentials', message: 'The current password is incorrect.' });
    return;
  }
  u.salt = String(b.salt);
  u.pws = crypto.randomBytes(16).toString('hex');
  u.pwh = scryptHex(String(b.hash), u.pws);
  saveUsers();
  // Revoke all other sessions
  for (const h of Object.keys(sessions)) {
    if (sessions[h].key === a.key && h !== a.hash) delete sessions[h];
  }
  saveSessions();
  res.json({ ok: true });
});

// Authenticated OTP request for Gmail/Email or Phone verification
api.post('/auth/otp/request', async (req, res) => {
  cleanupExpired();
  const a = ctxOf(req);
  const b = req.body || {};
  const channel: 'email' | 'sms' = b.channel === 'sms' ? 'sms' : 'email';
  const rawTarget = String(b.target || '').trim();
  const target = channel === 'email' ? rawTarget.toLowerCase() : rawTarget;

  const providers = getProviderStatus();
  if (channel === 'email' && !providers.email.configured) {
    res.status(503).json({
      error: 'provider_not_configured',
      channel: 'email',
      message: 'Email OTP delivery is not configured on this server. Set RESEND_API_KEY + EMAIL_FROM (or SMTP_HOST/SMTP_USER/SMTP_PASS) in server environment variables.',
    });
    return;
  }
  if (channel === 'sms' && !providers.sms.configured) {
    res.status(503).json({
      error: 'provider_not_configured',
      channel: 'sms',
      message: 'SMS OTP delivery is not configured on this server. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in server environment variables.',
    });
    return;
  }

  if (channel === 'email' && !EMAIL_RE.test(target)) {
    res.status(400).json({ error: 'invalid_email', message: 'Enter a valid Gmail or email address.' });
    return;
  }
  if (channel === 'sms' && !PHONE_RE.test(target)) {
    res.status(400).json({ error: 'invalid_phone', message: 'Use international phone format (e.g. +919876543210).' });
    return;
  }

  // Prevent linking a contact already verified by another account
  for (const [k, u] of Object.entries(users)) {
    if (k === a.key) continue;
    if (channel === 'email' && u.email?.toLowerCase() === target && u.emailVerified) {
      res.status(409).json({ error: 'already_in_use', message: 'That email address is already verified on another account.' });
      return;
    }
    if (channel === 'sms' && u.phone === target && u.phoneVerified) {
      res.status(409).json({ error: 'already_in_use', message: 'That phone number is already verified on another account.' });
      return;
    }
  }

  const ip = clientIp(req);
  if (isRateLimited(otpLimits, `verify|${a.key}|${ip}`, 8, 15 * 60_000)) {
    res.status(429).json({ error: 'throttled', message: 'Too many OTP requests. Please wait 15 minutes.' });
    return;
  }

  const purpose = channel === 'email' ? 'verify_email' : 'verify_phone';
  const recent = Object.values(otps).find(
    (c) => !c.used && c.userKey === a.key && c.purpose === purpose && c.target === target && Date.now() - c.created < OTP_COOLDOWN_MS
  );
  if (recent) {
    const waitSec = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - recent.created)) / 1000);
    res.status(429).json({ error: 'cooldown', message: `Please wait ${waitSec}s before requesting another code.` });
    return;
  }

  recordHit(otpLimits, `verify|${a.key}|${ip}`, 15 * 60_000);

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const id = crypto.randomBytes(16).toString('hex');
  const challenge: OtpChallenge = {
    id,
    userKey: a.key,
    channel,
    target,
    purpose,
    salt,
    hash: scryptHex(code, salt),
    created: Date.now(),
    exp: Date.now() + OTP_TTL_MS,
    attempts: 0,
    used: false,
  };

  try {
    if (channel === 'email') {
      await sendEmailOtp(target, code, purpose);
    } else {
      await sendSmsOtp(target, code, purpose);
    }
  } catch (err) {
    const e = err as Error & { code?: string };
    res.status(e.code === 'provider_not_configured' ? 503 : 502).json({
      error: e.code || 'delivery_failed',
      message: e.message || 'Could not deliver OTP code.',
    });
    return;
  }

  for (const ch of Object.values(otps)) {
    if (ch.userKey === a.key && ch.purpose === purpose) ch.used = true;
  }
  otps[id] = challenge;
  saveOtps();
  res.json({ ok: true, challengeId: id, target, expiresInSeconds: OTP_TTL_MS / 1000 });
});

api.post('/auth/otp/verify', (req, res) => {
  cleanupExpired();
  const a = ctxOf(req);
  const b = req.body || {};
  const channel: 'email' | 'sms' = b.channel === 'sms' ? 'sms' : 'email';
  const rawTarget = String(b.target || '').trim();
  const target = channel === 'email' ? rawTarget.toLowerCase() : rawTarget;
  const code = String(b.code || '').trim();
  const purpose = channel === 'email' ? 'verify_email' : 'verify_phone';

  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'invalid_code', message: 'Enter the 6-digit verification code.' });
    return;
  }

  const challenge = Object.values(otps)
    .filter((c) => !c.used && c.userKey === a.key && c.purpose === purpose && c.channel === channel && c.target === target && c.exp > Date.now())
    .sort((x, y) => y.created - x.created)[0];

  if (!challenge) {
    res.status(400).json({ error: 'invalid_code', message: 'Verification code is invalid or expired.' });
    return;
  }

  challenge.attempts += 1;
  if (challenge.attempts > OTP_MAX_ATTEMPTS) {
    challenge.used = true;
    saveOtps();
    res.status(429).json({ error: 'too_many_attempts', message: 'Too many wrong attempts. Request a new code.' });
    return;
  }

  if (!timingSafeHexEq(scryptHex(code, challenge.salt), challenge.hash)) {
    saveOtps();
    res.status(400).json({ error: 'invalid_code', message: 'Incorrect verification code.' });
    return;
  }

  challenge.used = true;
  saveOtps();

  const u = users[a.key];
  if (channel === 'email') {
    u.email = target;
    u.emailVerified = true;
  } else {
    u.phone = target;
    u.phoneVerified = true;
  }
  saveUsers();

  res.json({ ok: true, user: sanitizeUser(a.key, u) });
});

// Draft & history sync (strictly isolated per authenticated user key)
api.get('/data', (req, res) => {
  const a = ctxOf(req);
  res.json(readJSON(fileOfUserStore(a.key), {}));
});

api.put('/data/:kind', (req, res) => {
  const a = ctxOf(req);
  const kind = req.params.kind;
  if (kind !== 'draft' && kind !== 'history') {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const b = req.body || {};
  const f = fileOfUserStore(a.key);
  const d = readJSON<Record<string, { value: unknown; updated: number }>>(f, {});
  const updated = Number.isFinite(Number(b.updated)) ? Number(b.updated) : Date.now();
  if (d[kind] && d[kind].updated > updated) {
    res.json({ ok: true, stale: true, serverUpdated: d[kind].updated });
    return;
  }
  d[kind] = { value: b.value === undefined ? null : b.value, updated };
  writeJSON(f, d);
  res.json({ ok: true, updated });
});

// Share links (owner-isolated creation/list/revoke)
api.get('/share', (req, res) => {
  cleanupExpired();
  const a = ctxOf(req);
  const list = Object.values(shares)
    .filter((s) => s.ownerKey === a.key)
    .map((s) => ({ id: s.id, title: s.title, created: s.created, exp: s.exp, imageCount: s.imageCount }))
    .sort((x, y) => y.created - x.created);
  res.json({ shares: list });
});

api.post('/share', (req, res) => {
  cleanupExpired();
  const a = ctxOf(req);
  const b = req.body || {};
  if (!b.brief || typeof b.brief !== 'object') {
    res.status(400).json({ error: 'invalid', message: 'No brief data to share.' });
    return;
  }
  const id = crypto.randomBytes(16).toString('hex');
  const title = String(b.title || 'BriefReady shared brief').slice(0, 120);
  const imageCount = Number.isFinite(Number(b.imageCount)) ? Math.max(0, Math.min(20, Number(b.imageCount))) : 0;
  const now = Date.now();
  const rec: ShareRecordStored = {
    id,
    ownerKey: a.key,
    title,
    created: now,
    exp: now + SHARE_DAYS * 864e5,
    brief: b.brief,
    imageCount,
  };
  shares[id] = rec;
  saveShares();
  res.json({ ok: true, id, title, created: rec.created, exp: rec.exp });
});

api.delete('/share/:id', (req, res) => {
  const a = ctxOf(req);
  const id = String(req.params.id || '');
  if (!own(shares, id) || shares[id].ownerKey !== a.key) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  delete shares[id];
  saveShares();
  res.json({ ok: true });
});

api.use((_req, res) => {
  res.status(404).json({ error: 'not_found' });
});

app.use('/api', api);

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`BriefReady running on http://localhost:${PORT} (data: ${DATA})`);
  });
}

start().catch((err) => {
  console.error('Failed to start BriefReady server:', err);
  process.exit(1);
});
