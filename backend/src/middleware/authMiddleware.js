import jwt from 'jsonwebtoken';
import { UserModel } from '../models/User.js';

const DEV_FALLBACK_JWT_SECRET = 'aurexa_super_secret_jwt_key_2026';
const DISALLOWED_PROD_SECRETS = new Set([
  DEV_FALLBACK_JWT_SECRET,
  'changeme',
  'secret',
  'replace_with_64_char_random_hex_secret',
]);

function resolveJwtSecret() {
  const configured = (process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (
      !configured ||
      configured.length < 32 ||
      DISALLOWED_PROD_SECRETS.has(configured.toLowerCase()) ||
      DISALLOWED_PROD_SECRETS.has(configured)
    ) {
      throw new Error(
        'FATAL: JWT_SECRET environment variable must be set to a strong unique secret (at least 32 characters) when NODE_ENV=production.'
      );
    }
    return configured;
  }
  return configured || DEV_FALLBACK_JWT_SECRET;
}

const JWT_SECRET = resolveJwtSecret();
export const SESSION_COOKIE_NAME = 'aurexa_session';

// ==================== COOKIE & TOKEN HELPERS ====================
export function parseCookies(cookieHeader = '') {
  const map = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return map;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      map[key] = decodeURIComponent(rawVal);
    } catch {
      map[key] = rawVal;
    }
  }
  return map;
}

export function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'header' };
  }
  const cookies = parseCookies(req.headers.cookie || '');
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
  }
  return { token: '', source: null };
}

export function signToken(user, options = {}) {
  const rememberMe = options.rememberMe !== false;
  const expiresIn = options.expiresIn || (rememberMe ? '7d' : '12h');
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      tv: Number(user.tokenVersion || 0),
    },
    JWT_SECRET,
    { expiresIn }
  );
}

function resolveCookieOptions(rememberMe = true) {
  const isProd = process.env.NODE_ENV === 'production';
  const configuredSameSite = String(process.env.COOKIE_SAME_SITE || '')
    .trim()
    .toLowerCase();
  let sameSite = 'lax';
  if (
    configuredSameSite === 'none' ||
    configuredSameSite === 'lax' ||
    configuredSameSite === 'strict'
  ) {
    sameSite = configuredSameSite;
  } else if (process.env.VERCEL === '1' && process.env.FRONTEND_ORIGIN) {
    // Separate *.vercel.app frontend/backend projects are cross-site (PSL) and require SameSite=None; Secure
    sameSite = 'none';
  }
  const secure = isProd || sameSite === 'none';
  return {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    ...(rememberMe ? { maxAge: 7 * 24 * 60 * 60 * 1000 } : {}),
  };
}

export function setSessionCookie(res, token, rememberMe = true) {
  res.cookie(SESSION_COOKIE_NAME, token, resolveCookieOptions(rememberMe));
}

export function clearSessionCookie(res) {
  const { maxAge: _omitted, ...clearOpts } = resolveCookieOptions(false);
  res.clearCookie(SESSION_COOKIE_NAME, clearOpts);
}

// ==================== DB-VERIFIED SESSION VALIDATION ====================
async function verifyTokenAndUser(token) {
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    if (err?.name === 'TokenExpiredError') {
      const expiredErr = new Error('Your session has expired. Please sign in again.');
      expiredErr.status = 401;
      expiredErr.code = 'TOKEN_EXPIRED';
      throw expiredErr;
    }
    const invalidErr = new Error('Invalid authentication token. Please sign in again.');
    invalidErr.status = 401;
    invalidErr.code = 'TOKEN_INVALID';
    throw invalidErr;
  }

  const dbUser = await UserModel.findAuthRecordById(decoded.id);
  if (!dbUser) {
    const missingErr = new Error('Authenticated user account no longer exists.');
    missingErr.status = 401;
    throw missingErr;
  }

  if (!dbUser.active) {
    const suspendedErr = new Error('This account has been suspended by an administrator.');
    suspendedErr.status = 403;
    throw suspendedErr;
  }

  if (Number(decoded.tv ?? 0) !== Number(dbUser.tokenVersion ?? 0)) {
    const revokedErr = new Error(
      'Your session is no longer valid due to a password or security update. Please sign in again.'
    );
    revokedErr.status = 401;
    revokedErr.code = 'TOKEN_REVOKED';
    throw revokedErr;
  }

  // Always attach live database role & identity — never trust stale JWT role claims
  return {
    id: dbUser.id,
    email: dbUser.email,
    role: dbUser.role,
    name: dbUser.name,
    tokenVersion: dbUser.tokenVersion,
  };
}

export async function tryVerifyTokenSilent(req) {
  const { token } = extractToken(req);
  if (!token) return null;
  try {
    return await verifyTokenAndUser(token);
  } catch {
    return null;
  }
}

export async function optionalAuth(req, res, next) {
  const { token, source } = extractToken(req);
  if (!token) {
    return next();
  }
  try {
    req.user = await verifyTokenAndUser(token);
    return next();
  } catch (err) {
    if (source === 'cookie') {
      clearSessionCookie(res);
    }
    return res.status(err.status || 401).json({
      error: err.message || 'Invalid or expired authentication session. Please sign in again.',
      code: err.code || 'AUTH_ERROR',
    });
  }
}

export async function requireAuth(req, res, next) {
  const { token, source } = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  try {
    req.user = await verifyTokenAndUser(token);
    return next();
  } catch (err) {
    if (source === 'cookie') {
      clearSessionCookie(res);
    }
    return res.status(err.status || 401).json({
      error: err.message || 'Invalid or expired token',
      code: err.code || 'AUTH_ERROR',
    });
  }
}

export async function requireAdmin(req, res, next) {
  await requireAuth(req, res, () => {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin privileges required' });
    }
    return next();
  });
}

// ==================== BRUTE-FORCE & AUTH RATE LIMITING ====================
const failedLoginBuckets = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_LOGINS = 6;
const MAX_FAILED_LOGINS_PER_ACCOUNT = 10;

function pruneExpiredMap(map, windowMs, timeField) {
  if (map.size < 250) return;
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (now - v[timeField] > windowMs) {
      map.delete(k);
    }
  }
}

function getClientIp(req) {
  // Rely on Express req.ip (which only trusts X-Forwarded-For when trust proxy is explicitly configured)
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function buildLoginKeys(req, email) {
  const cleanEmail = String(email || '').trim().toLowerCase() || 'unknown';
  return {
    ipEmailKey: `${getClientIp(req)}::${cleanEmail}`,
    accountKey: `acct::${cleanEmail}`,
  };
}

function evaluateBucket(key, maxAllowed, now) {
  const entry = failedLoginBuckets.get(key);
  if (!entry) return { blocked: false };
  if (now - entry.firstAttemptAt > LOGIN_WINDOW_MS) {
    failedLoginBuckets.delete(key);
    return { blocked: false };
  }
  if (entry.count >= maxAllowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((LOGIN_WINDOW_MS - (now - entry.firstAttemptAt)) / 1000)
    );
    return { blocked: true, retryAfterSec };
  }
  return { blocked: false };
}

export function checkLoginRateLimit(req, email) {
  const { ipEmailKey, accountKey } = buildLoginKeys(req, email);
  const now = Date.now();

  const ipCheck = evaluateBucket(ipEmailKey, MAX_FAILED_LOGINS, now);
  if (ipCheck.blocked) return ipCheck;

  const acctCheck = evaluateBucket(accountKey, MAX_FAILED_LOGINS_PER_ACCOUNT, now);
  if (acctCheck.blocked) return acctCheck;

  return { blocked: false };
}

export function recordFailedLoginAttempt(req, email) {
  pruneExpiredMap(failedLoginBuckets, LOGIN_WINDOW_MS, 'firstAttemptAt');
  const { ipEmailKey, accountKey } = buildLoginKeys(req, email);
  const now = Date.now();

  for (const key of [ipEmailKey, accountKey]) {
    const entry = failedLoginBuckets.get(key);
    if (!entry || now - entry.firstAttemptAt > LOGIN_WINDOW_MS) {
      failedLoginBuckets.set(key, { count: 1, firstAttemptAt: now });
    } else {
      entry.count += 1;
    }
  }
}

export function clearFailedLoginAttempts(req, email) {
  const { ipEmailKey, accountKey } = buildLoginKeys(req, email);
  failedLoginBuckets.delete(ipEmailKey);
  failedLoginBuckets.delete(accountKey);
}

export function createEndpointRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 15,
  label = 'endpoint',
} = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    pruneExpiredMap(buckets, windowMs, 'windowStart');
    const key = `${label}::${getClientIp(req)}`;
    const now = Date.now();
    const entry = buckets.get(key);

    if (!entry || now - entry.windowStart > windowMs) {
      buckets.set(key, { count: 1, windowStart: now });
      return next();
    }

    if (entry.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - entry.windowStart)) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec} seconds before trying again.`,
      });
    }

    entry.count += 1;
    return next();
  };
}
