import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SESSION_COOKIE_NAME = 'wypad_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function loadOrCreateSecret(filePath, envValue, byteLength = 24) {
  if (envValue && envValue.trim()) return envValue.trim();
  if (filePath) {
    try {
      if (fs.existsSync(filePath)) {
        const existing = fs.readFileSync(filePath, 'utf8').trim();
        if (existing) return existing;
      }
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const generated = crypto.randomBytes(byteLength).toString('base64url');
      fs.writeFileSync(filePath, generated, { mode: 0o600 });
      return generated;
    } catch {
      // fall back to in-memory secret
    }
  }
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function createAuthManager({ dataDir, inviteToken, adminToken, sessionSecret, publicUrl } = {}) {
  const tokenFile = dataDir ? path.join(dataDir, '.invite-token') : null;
  const adminTokenFile = dataDir ? path.join(dataDir, '.admin-token') : null;
  const secretFile = dataDir ? path.join(dataDir, '.session-secret') : null;

  let activeToken = loadOrCreateSecret(tokenFile, inviteToken || process.env.INVITE_TOKEN, 18);
  const activeAdminToken = loadOrCreateSecret(adminTokenFile, adminToken || process.env.ADMIN_TOKEN, 20);
  const activeSecret = loadOrCreateSecret(secretFile, sessionSecret || process.env.SESSION_SECRET, 32);
  const configuredPublicUrl = (publicUrl || process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');

  function signSession(role = 'member') {
    const safeRole = role === 'admin' ? 'admin' : 'member';
    const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000;
    const nonce = crypto.randomBytes(8).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ exp, nonce, role: safeRole })).toString('base64url');
    const sig = crypto.createHmac('sha256', activeSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  /** @returns {'admin' | 'member' | null} */
  function verifySessionRole(rawCookieVal) {
    if (!rawCookieVal || typeof rawCookieVal !== 'string') return null;
    const parts = rawCookieVal.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', activeSecret).update(payload).digest('base64url');
    if (!safeEqual(sig, expectedSig)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!data || typeof data.exp !== 'number' || Date.now() > data.exp) return null;
      return data.role === 'admin' ? 'admin' : 'member';
    } catch {
      return null;
    }
  }

  function parseCookies(cookieHeader) {
    const out = {};
    if (!cookieHeader || typeof cookieHeader !== 'string') return out;
    for (const part of cookieHeader.split(';')) {
      const eqIdx = part.indexOf('=');
      if (eqIdx === -1) continue;
      const key = part.slice(0, eqIdx).trim();
      const val = part.slice(eqIdx + 1).trim();
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
    return out;
  }

  function isRequestHttps(req) {
    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    if (fwdProto === 'https') return true;
    if (configuredPublicUrl.startsWith('https://')) return true;
    return false;
  }

  /** @returns {'admin' | 'member' | null} */
  function getSessionRole(req) {
    const cookies = parseCookies(req.headers.cookie);
    return verifySessionRole(cookies[SESSION_COOKIE_NAME]);
  }

  function isAuthenticated(req) {
    return getSessionRole(req) !== null;
  }

  function isAdmin(req) {
    return getSessionRole(req) === 'admin';
  }

  /** @returns {'admin' | 'member' | null} */
  function verifyInviteToken(candidate) {
    const clean = String(candidate || '').trim();
    if (!clean) return null;
    if (safeEqual(clean, activeAdminToken)) return 'admin';
    if (safeEqual(clean, activeToken)) return 'member';
    return null;
  }

  function buildSessionCookieHeader(req, role = 'member') {
    const token = signSession(role);
    const attrs = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${SESSION_MAX_AGE_SEC}`,
    ];
    if (isRequestHttps(req)) attrs.push('Secure');
    return attrs.join('; ');
  }

  function buildClearCookieHeader(req) {
    const attrs = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      'Max-Age=0',
    ];
    if (isRequestHttps(req)) attrs.push('Secure');
    return attrs.join('; ');
  }

  function getPublicBaseUrl(req) {
    if (configuredPublicUrl) return configuredPublicUrl;
    const proto = isRequestHttps(req) ? 'https' : 'http';
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3001').split(',')[0].trim();
    return `${proto}://${host}`;
  }

  function getInviteUrl(req) {
    return `${getPublicBaseUrl(req)}/join/${activeToken}`;
  }

  function getAdminInviteUrl(req) {
    return `${getPublicBaseUrl(req)}/join/${activeAdminToken}`;
  }

  function rotateInviteToken() {
    activeToken = crypto.randomBytes(18).toString('base64url');
    if (tokenFile) {
      try {
        fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
        fs.writeFileSync(tokenFile, activeToken, { mode: 0o600 });
      } catch {
        // ignore write errors in read-only env
      }
    }
    return activeToken;
  }

  return {
    get inviteToken() { return activeToken; },
    adminToken: activeAdminToken,
    getSessionRole,
    isAuthenticated,
    isAdmin,
    verifyInviteToken,
    rotateInviteToken,
    buildSessionCookieHeader,
    buildClearCookieHeader,
    getPublicBaseUrl,
    getInviteUrl,
    getAdminInviteUrl,
  };
}
