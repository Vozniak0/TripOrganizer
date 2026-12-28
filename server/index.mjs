import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { openDatabase, getSnapshot, logActivity, logExpenseAudit, seedDatabase, clearAllData } from './db.mjs';
import { parseMusicUrl } from './music.mjs';
import { plnToGrosz, normalizeName } from './settlement.mjs';
import { createAuthManager } from './auth.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DEFAULT_DB_PATH = process.env.DB_PATH || path.join(ROOT_DIR, 'data', 'wypad.sqlite');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function getLanAddresses() {
  const ifaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

function csvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  const needsQuote = /[;"\r\n,]/.test(str);
  const escaped = str.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

function safeClientId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Za duże żądanie JSON (max 2 MB)'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Nieprawidłowy format JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function normalizeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const u = new URL(withProto);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= max) return false;
    entry.count += 1;
    return true;
  };
}

function getClientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || 'unknown';
}

export function createAppServer({ dbPath = DEFAULT_DB_PATH, port = PORT, inviteToken, adminToken, sessionSecret, publicUrl } = {}) {
  const db = openDatabase(dbPath);
  const dataDir = dbPath === ':memory:' ? null : path.dirname(dbPath);
  const auth = createAuthManager({ dataDir, inviteToken, adminToken, sessionSecret, publicUrl });
  const sseClients = new Set();
  const allowJoin = createRateLimiter({ windowMs: 60_000, max: 20 });
  const allowWrite = createRateLimiter({ windowMs: 60_000, max: 120 });

  function broadcast(scope = 'all') {
    const payload = `event: update\ndata: ${JSON.stringify({ scope, ts: Date.now() })}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(': ping\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
  heartbeat.unref?.();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;
    const method = req.method || 'GET';

    // Security headers for internet hosting
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const allowedOrigin = process.env.ALLOWED_ORIGIN;
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Client-Id');
    }

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const clientId = safeClientId(req.headers['x-client-id'] || reqUrl.searchParams.get('clientId'));

    try {
      // ---------- Invite Link Auth ----------
      const joinMatch = pathname.match(/^\/join\/([^/]+)$/);
      if (joinMatch && method === 'GET') {
        if (!allowJoin(getClientIp(req))) {
          res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end('Zbyt wiele prób wejścia. Spróbuj ponownie za minutę.');
          return;
        }
        const candidate = decodeURIComponent(joinMatch[1]);
        const role = auth.verifyInviteToken(candidate);
        if (!role) {
          res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(
            '<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nieprawidłowy link</title></head><body style="margin:0;background:#141415;color:#ededed;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px"><div style="max-width:420px;background:#19191b;border:1px solid rgba(237,237,237,.12);border-radius:16px;padding:24px"><h1 style="margin:0 0 8px;font-size:18px;font-weight:500">Nieprawidłowy link zaproszenia</h1><p style="margin:0;color:#a1a1a6;font-size:14px;line-height:1.5">Poproś organizatora o aktualny link do wyjazdu.</p></div></body></html>',
          );
          return;
        }
        res.writeHead(302, {
          Location: '/',
          'Set-Cookie': auth.buildSessionCookieHeader(req, role),
          'Cache-Control': 'no-store',
        });
        res.end();
        return;
      }

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, clients: sseClients.size });
      }

      if (pathname === '/api/auth/status' && method === 'GET') {
        const role = auth.getSessionRole(req);
        return sendJson(res, 200, {
          authenticated: role !== null,
          role,
          mode: 'invite_link',
        });
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': auth.buildClearCookieHeader(req),
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      // Protect all remaining /api/* routes (including SSE /api/events)
      if (pathname.startsWith('/api/') && !auth.isAuthenticated(req)) {
        return sendJson(res, 401, { error: 'Wymagany link zaproszenia.' });
      }

      // Rate limit write requests against accidental/automated spam
      if (
        pathname.startsWith('/api/') &&
        (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
        !allowWrite(getClientIp(req))
      ) {
        return sendJson(res, 429, { error: 'Zbyt wiele operacji naraz. Odczekaj chwilę.' });
      }

      // ---------- SSE ----------
      if (pathname === '/api/events' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      // ---------- Public Share Link & QR ----------
      if (pathname === '/api/network' && method === 'GET') {
        const activePort = server.address()?.port || port;
        const primaryUrl = auth.getPublicBaseUrl(req);
        const inviteUrl = auth.getInviteUrl(req);
        const ips = getLanAddresses();
        const role = auth.getSessionRole(req);
        const qrSvg = await QRCode.toString(inviteUrl, {
          type: 'svg',
          margin: 1,
          color: { dark: '#b2e62e', light: '#141415' },
        });
        return sendJson(res, 200, {
          port: activePort,
          mode: 'internet',
          role,
          localhostUrl: `http://localhost:${activePort}`,
          lanUrls: ips.map((ip) => `http://${ip}:${activePort}`),
          primaryUrl,
          inviteUrl,
          ...(role === 'admin' ? { adminInviteUrl: auth.getAdminInviteUrl(req) } : {}),
          qrSvg,
        });
      }

      // ---------- State / Backup / Reset ----------
      if (pathname === '/api/state' && method === 'GET') {
        return sendJson(res, 200, getSnapshot(db, clientId));
      }

      if (pathname === '/api/export' && method === 'GET') {
        if (!auth.isAdmin(req)) {
          return sendJson(res, 403, { error: 'Ta akcja wymaga uprawnień organizatora.' });
        }
        const snap = getSnapshot(db, '');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="wypad-backup.json"',
        });
        res.end(JSON.stringify(snap, null, 2));
        return;
      }

      if (pathname === '/api/admin/seed' && method === 'POST') {
        if (!auth.isAdmin(req)) {
          return sendJson(res, 403, { error: 'Ta akcja wymaga uprawnień organizatora.' });
        }
        seedDatabase(db);
        broadcast('all');
        return sendJson(res, 200, getSnapshot(db, clientId));
      }

      if (pathname === '/api/admin/clear' && method === 'POST') {
        if (!auth.isAdmin(req)) {
          return sendJson(res, 403, { error: 'Ta akcja wymaga uprawnień organizatora.' });
        }
        clearAllData(db, false);
        broadcast('all');
        return sendJson(res, 200, getSnapshot(db, clientId));
      }

      if (pathname === '/api/admin/rotate-invite' && method === 'POST') {
        if (!auth.isAdmin(req)) {
          return sendJson(res, 403, { error: 'Ta akcja wymaga uprawnień organizatora.' });
        }
        auth.rotateInviteToken();
        const inviteUrl = auth.getInviteUrl(req);
        const qrSvg = await QRCode.toString(inviteUrl, {
          type: 'svg',
          margin: 1,
          color: { dark: '#b2e62e', light: '#141415' },
        });
        logActivity(db, 'trip', 'Wygenerowano nowy link zaproszenia dla uczestników', 'Organizator');
        return sendJson(res, 200, { inviteUrl, qrSvg });
      }

      // ---------- Trip Meta ----------
      if (pathname === '/api/trip' && method === 'PUT') {
        if (!auth.isAdmin(req)) {
          return sendJson(res, 403, { error: 'Tylko organizator może zmieniać ustawienia wyjazdu.' });
        }
        const body = await readJsonBody(req);
        const title = normalizeName(body.title);
        if (!title) return sendJson(res, 400, { error: 'Nazwa wyjazdu jest wymagana.' });
        const now = new Date().toISOString();
        db.prepare(`
          UPDATE trip_meta
          SET title = ?, location = ?, start_date = ?, end_date = ?, description = ?, accent_label = ?, updated_at = ?
          WHERE id = 1
        `).run(
          title,
          String(body.location ?? '').trim(),
          String(body.start_date ?? '').trim(),
          String(body.end_date ?? '').trim(),
          String(body.description ?? '').trim(),
          String(body.accent_label ?? 'WYPAD 2026').trim() || 'WYPAD 2026',
          now,
        );
        logActivity(db, 'trip', `Zaktualizowano dane wyjazdu: ${title}`, '');
        broadcast('trip');
        return sendJson(res, 200, db.prepare('SELECT * FROM trip_meta WHERE id = 1').get());
      }

      // ---------- Participants ----------
      if (pathname === '/api/participants' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = normalizeName(body.name);
        if (!name) return sendJson(res, 400, { error: 'Podaj imię uczestnika.' });
        const now = new Date().toISOString();
        const resIns = db.prepare(
          'INSERT INTO participants (name, role, color, note, blik, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(
          name,
          String(body.role || 'Uczestnik').trim(),
          String(body.color || '#b2e62e').trim(),
          String(body.note || '').trim(),
          String(body.blik || '').trim(),
          now,
        );
        logActivity(db, 'crew', `Do ekipy dołączył(a): ${name}`, name);
        broadcast('participants');
        return sendJson(res, 201, db.prepare('SELECT * FROM participants WHERE id = ?').get(resIns.lastInsertRowid));
      }

      const partMatch = pathname.match(/^\/api\/participants\/(\d+)$/);
      if (partMatch) {
        const id = Number(partMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const name = normalizeName(body.name);
          if (!name) return sendJson(res, 400, { error: 'Podaj imię uczestnika.' });
          db.prepare('UPDATE participants SET name = ?, role = ?, color = ?, note = ?, blik = ? WHERE id = ?').run(
            name,
            String(body.role || 'Uczestnik').trim(),
            String(body.color || '#b2e62e').trim(),
            String(body.note || '').trim(),
            String(body.blik || '').trim(),
            id,
          );
          broadcast('participants');
          const row = db.prepare('SELECT * FROM participants WHERE id = ?').get(id);
          return row ? sendJson(res, 200, row) : sendJson(res, 404, { error: 'Nie znaleziono uczestnika.' });
        }
        if (method === 'DELETE') {
          const existing = db.prepare('SELECT name FROM participants WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono uczestnika.' });
          db.prepare('DELETE FROM participants WHERE id = ?').run(id);
          logActivity(db, 'crew', `Usunięto z ekipy: ${existing.name}`, '');
          broadcast('participants');
          return sendJson(res, 200, { ok: true });
        }
      }

      // ---------- Music Queue ----------
      if (pathname === '/api/tracks' && method === 'POST') {
        const body = await readJsonBody(req);
        const title = normalizeName(body.title);
        if (!title) return sendJson(res, 400, { error: 'Podaj tytuł utworu.' });
        const artist = normalizeName(body.artist);
        const addedBy = normalizeName(body.added_by) || 'Anonim';
        const tags = Array.isArray(body.tags)
          ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
          : [];
        const parsed = parseMusicUrl(body.url || '');
        const maxPosRow = db.prepare("SELECT COALESCE(MAX(position), 0) AS mp FROM tracks WHERE status = 'queued'").get();
        const hasPlaying = db.prepare("SELECT COUNT(*) AS cnt FROM tracks WHERE status = 'playing'").get().cnt > 0;
        const status = body.playNow ? 'playing' : (hasPlaying ? 'queued' : 'playing');
        const now = new Date().toISOString();

        if (status === 'playing' && hasPlaying) {
          db.prepare("UPDATE tracks SET status = 'history', played_at = ? WHERE status = 'playing'").run(now);
        }

        const resIns = db.prepare(`
          INSERT INTO tracks (title, artist, url, platform, embed_url, added_by, tags, votes, status, position, played_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
        `).run(
          title,
          artist,
          parsed.normalizedUrl || '',
          parsed.platform,
          parsed.embedUrl,
          addedBy,
          JSON.stringify(tags),
          status,
          status === 'queued' ? Number(maxPosRow.mp) + 1 : 0,
          status === 'playing' ? now : null,
          now,
        );

        logActivity(
          db,
          'music',
          `${addedBy} dodał(a) utwór: „${title}${artist ? ` — ${artist}` : ''}”`,
          addedBy,
        );
        broadcast('tracks');
        const created = db.prepare('SELECT * FROM tracks WHERE id = ?').get(resIns.lastInsertRowid);
        return sendJson(res, 201, { ...created, tags: JSON.parse(created.tags || '[]'), myVote: 0 });
      }

      if (pathname === '/api/tracks/next' && method === 'POST') {
        const now = new Date().toISOString();
        const nextRow = db.prepare("SELECT * FROM tracks WHERE status = 'queued' ORDER BY position ASC, id ASC LIMIT 1").get();
        db.prepare("UPDATE tracks SET status = 'history', played_at = ? WHERE status = 'playing'").run(now);
        if (nextRow) {
          db.prepare("UPDATE tracks SET status = 'playing', position = 0, played_at = ? WHERE id = ?").run(now, nextRow.id);
          logActivity(db, 'music', `Teraz gra: „${nextRow.title}${nextRow.artist ? ` — ${nextRow.artist}` : ''}”`, '');
        }
        broadcast('tracks');
        return sendJson(res, 200, { ok: true, playingId: nextRow ? nextRow.id : null });
      }

      if (pathname === '/api/tracks/reorder' && method === 'POST') {
        const body = await readJsonBody(req);
        const ids = Array.isArray(body.orderedIds) ? body.orderedIds.map(Number).filter(Number.isInteger) : [];
        if (ids.length === 0) return sendJson(res, 400, { error: 'Brak kolejności utworów.' });
        const upd = db.prepare("UPDATE tracks SET position = ? WHERE id = ? AND status = 'queued'");
        db.exec('BEGIN;');
        try {
          ids.forEach((id, idx) => upd.run(idx + 1, id));
          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }
        broadcast('tracks');
        return sendJson(res, 200, { ok: true });
      }

      const trackVoteMatch = pathname.match(/^\/api\/tracks\/(\d+)\/vote$/);
      if (trackVoteMatch && method === 'POST') {
        const trackId = Number(trackVoteMatch[1]);
        const body = await readJsonBody(req);
        const voterId = clientId || safeClientId(body.clientId);
        if (!voterId) return sendJson(res, 400, { error: 'Brak identyfikatora przeglądarki.' });
        const dir = Number(body.direction) === -1 ? -1 : 1;

        const track = db.prepare('SELECT id, votes FROM tracks WHERE id = ?').get(trackId);
        if (!track) return sendJson(res, 404, { error: 'Nie znaleziono utworu.' });

        const prev = db.prepare('SELECT direction FROM track_votes WHERE track_id = ? AND client_id = ?').get(trackId, voterId);
        let delta = 0;
        let nextVote = 0;

        if (prev && prev.direction === dir) {
          // Toggle off
          db.prepare('DELETE FROM track_votes WHERE track_id = ? AND client_id = ?').run(trackId, voterId);
          delta = -dir;
          nextVote = 0;
        } else if (prev) {
          // Switch vote direction
          db.prepare('UPDATE track_votes SET direction = ? WHERE track_id = ? AND client_id = ?').run(dir, trackId, voterId);
          delta = dir - prev.direction;
          nextVote = dir;
        } else {
          db.prepare('INSERT INTO track_votes (track_id, client_id, direction) VALUES (?, ?, ?)').run(trackId, voterId, dir);
          delta = dir;
          nextVote = dir;
        }

        db.prepare('UPDATE tracks SET votes = votes + ? WHERE id = ?').run(delta, trackId);
        const updated = db.prepare('SELECT votes FROM tracks WHERE id = ?').get(trackId);
        broadcast('tracks');
        return sendJson(res, 200, { trackId, votes: updated.votes, myVote: nextVote });
      }

      const trackPlayMatch = pathname.match(/^\/api\/tracks\/(\d+)\/play$/);
      if (trackPlayMatch && method === 'POST') {
        const trackId = Number(trackPlayMatch[1]);
        const track = db.prepare('SELECT * FROM tracks WHERE id = ?').get(trackId);
        if (!track) return sendJson(res, 404, { error: 'Nie znaleziono utworu.' });
        const now = new Date().toISOString();
        db.prepare("UPDATE tracks SET status = 'history', played_at = ? WHERE status = 'playing' AND id != ?").run(now, trackId);
        db.prepare("UPDATE tracks SET status = 'playing', position = 0, played_at = ? WHERE id = ?").run(now, trackId);
        logActivity(db, 'music', `Włączono teraz: „${track.title}${track.artist ? ` — ${track.artist}` : ''}”`, '');
        broadcast('tracks');
        return sendJson(res, 200, { ok: true });
      }

      const trackRequeueMatch = pathname.match(/^\/api\/tracks\/(\d+)\/requeue$/);
      if (trackRequeueMatch && method === 'POST') {
        const trackId = Number(trackRequeueMatch[1]);
        const track = db.prepare('SELECT * FROM tracks WHERE id = ?').get(trackId);
        if (!track) return sendJson(res, 404, { error: 'Nie znaleziono utworu.' });
        const maxPosRow = db.prepare("SELECT COALESCE(MAX(position), 0) AS mp FROM tracks WHERE status = 'queued'").get();
        db.prepare("UPDATE tracks SET status = 'queued', position = ? WHERE id = ?").run(Number(maxPosRow.mp) + 1, trackId);
        logActivity(db, 'music', `Przywrócono do kolejki: „${track.title}”`, '');
        broadcast('tracks');
        return sendJson(res, 200, { ok: true });
      }

      const trackMatch = pathname.match(/^\/api\/tracks\/(\d+)$/);
      if (trackMatch && method === 'DELETE') {
        const id = Number(trackMatch[1]);
        const existing = db.prepare('SELECT title FROM tracks WHERE id = ?').get(id);
        if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono utworu.' });
        db.prepare('DELETE FROM tracks WHERE id = ?').run(id);
        broadcast('tracks');
        return sendJson(res, 200, { ok: true });
      }

      // ---------- Expenses & Settlements ----------
      if (pathname === '/api/expenses/csv' && method === 'GET') {
        const expRows = db.prepare('SELECT * FROM expenses ORDER BY date DESC, id DESC').all();
        const header = ['Data', 'Nazwa', 'Kategoria', 'Kwota PLN', 'Zapłacił', 'Uczestnicy', 'Notatka']
          .map(csvCell)
          .join(';');
        const lines = expRows.map((e) => {
          const ppl = JSON.parse(e.participants || '[]').join(', ');
          return [
            csvCell(e.date),
            csvCell(e.title),
            csvCell(e.category),
            csvCell((e.amount_grosz / 100).toFixed(2).replace('.', ',')),
            csvCell(e.paid_by),
            csvCell(ppl),
            csvCell(e.note),
          ].join(';');
        });
        const csv = '\uFEFF' + [header, ...lines].join('\r\n');
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="wypad-wydatki.csv"',
        });
        res.end(csv);
        return;
      }

      if (pathname === '/api/expenses' && method === 'POST') {
        const body = await readJsonBody(req);
        const title = normalizeName(body.title);
        const paidBy = normalizeName(body.paid_by);
        const amountGrosz = plnToGrosz(body.amount);
        if (!title) return sendJson(res, 400, { error: 'Podaj nazwę wydatku.' });
        if (!paidBy) return sendJson(res, 400, { error: 'Podaj, kto zapłacił.' });
        if (!amountGrosz) return sendJson(res, 400, { error: 'Kwota w PLN musi być większa od 0.' });

        const participants = Array.isArray(body.participants)
          ? [...new Set(body.participants.map(normalizeName).filter(Boolean))]
          : [paidBy];
        if (participants.length === 0) {
          return sendJson(res, 400, { error: 'Wybierz przynajmniej jedną osobę do podziału.' });
        }

        const now = new Date().toISOString();
        const date = String(body.date || now.slice(0, 10)).trim();
        const category = String(body.category || 'Inne').trim();
        const note = String(body.note || '').trim();

        const resIns = db.prepare(`
          INSERT INTO expenses (title, amount_grosz, category, date, paid_by, participants, note, created_by_client_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(title, amountGrosz, category, date, paidBy, JSON.stringify(participants), note, clientId, now);

        const formattedPln = (amountGrosz / 100).toFixed(2).replace('.', ',');
        const role = auth.getSessionRole(req) || 'member';
        logActivity(db, 'expense', `${paidBy} dodał(a) wydatek: ${title} (${formattedPln} zł)`, paidBy);
        logExpenseAudit(db, {
          expenseId: Number(resIns.lastInsertRowid),
          action: 'created',
          summary: `Dodano wydatek „${title}” (${formattedPln} zł, płaci: ${paidBy})`,
          actor: paidBy,
          role,
        });
        broadcast('expenses');
        const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(resIns.lastInsertRowid);
        return sendJson(res, 201, { ...row, participants: JSON.parse(row.participants) });
      }

      const expMatch = pathname.match(/^\/api\/expenses\/(\d+)$/);
      if (expMatch) {
        const id = Number(expMatch[1]);
        const role = auth.getSessionRole(req) || 'member';
        if (method === 'PUT') {
          const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono wydatku.' });
          if (role !== 'admin' && existing.created_by_client_id && existing.created_by_client_id !== clientId) {
            return sendJson(res, 403, { error: 'Możesz zmieniać tylko własne wpisy lub poprosić organizatora.' });
          }
          const body = await readJsonBody(req);
          const title = normalizeName(body.title);
          const paidBy = normalizeName(body.paid_by);
          const amountGrosz = plnToGrosz(body.amount);
          if (!title || !paidBy || !amountGrosz) {
            return sendJson(res, 400, { error: 'Uzupełnij tytuł, osobę płacącą i poprawną kwotę PLN.' });
          }
          const participants = Array.isArray(body.participants)
            ? [...new Set(body.participants.map(normalizeName).filter(Boolean))]
            : [paidBy];
          if (participants.length === 0) {
            return sendJson(res, 400, { error: 'Wybierz przynajmniej jedną osobę do podziału.' });
          }
          db.prepare(`
            UPDATE expenses
            SET title = ?, amount_grosz = ?, category = ?, date = ?, paid_by = ?, participants = ?, note = ?
            WHERE id = ?
          `).run(
            title,
            amountGrosz,
            String(body.category || 'Inne').trim(),
            String(body.date || new Date().toISOString().slice(0, 10)).trim(),
            paidBy,
            JSON.stringify(participants),
            String(body.note || '').trim(),
            id,
          );
          const oldPln = (existing.amount_grosz / 100).toFixed(2).replace('.', ',');
          const newPln = (amountGrosz / 100).toFixed(2).replace('.', ',');
          logExpenseAudit(db, {
            expenseId: id,
            action: 'updated',
            summary: `Zmieniono „${title}”: ${oldPln} zł → ${newPln} zł`,
            actor: paidBy,
            role,
          });
          broadcast('expenses');
          const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
          return row
            ? sendJson(res, 200, { ...row, participants: JSON.parse(row.participants) })
            : sendJson(res, 404, { error: 'Nie znaleziono wydatku.' });
        }
        if (method === 'DELETE') {
          const existing = db.prepare('SELECT title, amount_grosz, paid_by, created_by_client_id FROM expenses WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono wydatku.' });
          if (role !== 'admin' && existing.created_by_client_id && existing.created_by_client_id !== clientId) {
            return sendJson(res, 403, { error: 'Możesz usuwać tylko własne wpisy lub poprosić organizatora.' });
          }
          db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
          const oldPln = (existing.amount_grosz / 100).toFixed(2).replace('.', ',');
          logActivity(db, 'expense', `Usunięto wydatek: ${existing.title}`, '');
          logExpenseAudit(db, {
            expenseId: id,
            action: 'deleted',
            summary: `Usunięto wydatek „${existing.title}” (${oldPln} zł)`,
            actor: role === 'admin' ? 'Organizator' : existing.paid_by,
            role,
          });
          broadcast('expenses');
          return sendJson(res, 200, { ok: true });
        }
      }

      if (pathname === '/api/settlements' && method === 'POST') {
        const body = await readJsonBody(req);
        const fromName = normalizeName(body.from_name);
        const toName = normalizeName(body.to_name);
        const amountGrosz = body.amount_grosz ? Math.round(Number(body.amount_grosz)) : plnToGrosz(body.amount);
        if (!fromName || !toName || !amountGrosz || amountGrosz <= 0) {
          return sendJson(res, 400, { error: 'Nieprawidłowe dane rozliczenia.' });
        }
        const now = new Date().toISOString();
        const resIns = db.prepare(`
          INSERT INTO settlement_marks (from_name, to_name, amount_grosz, note, settled_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(fromName, toName, amountGrosz, String(body.note || '').trim(), now);
        const formattedPln = (amountGrosz / 100).toFixed(2).replace('.', ',');
        logActivity(db, 'expense', `Rozliczono: ${fromName} → ${toName} (${formattedPln} zł)`, fromName);
        broadcast('expenses');
        return sendJson(res, 201, db.prepare('SELECT * FROM settlement_marks WHERE id = ?').get(resIns.lastInsertRowid));
      }

      const settMatch = pathname.match(/^\/api\/settlements\/(\d+)$/);
      if (settMatch && method === 'DELETE') {
        const id = Number(settMatch[1]);
        db.prepare('DELETE FROM settlement_marks WHERE id = ?').run(id);
        broadcast('expenses');
        return sendJson(res, 200, { ok: true });
      }

      // ---------- Notes ----------
      if (pathname === '/api/notes' && method === 'POST') {
        const body = await readJsonBody(req);
        const title = normalizeName(body.title);
        if (!title && !String(body.content || '').trim()) {
          return sendJson(res, 400, { error: 'Wpisz tytuł lub treść notatki.' });
        }
        const now = new Date().toISOString();
        const author = normalizeName(body.author);
        const resIns = db.prepare(`
          INSERT INTO notes (title, content, color, pinned, author, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          title || 'Notatka',
          String(body.content || '').trim(),
          String(body.color || 'neutral').trim(),
          body.pinned ? 1 : 0,
          author,
          now,
          now,
        );
        logActivity(db, 'note', `${author || 'Ekipa'}: nowa notatka „${title || 'Notatka'}”`, author);
        broadcast('notes');
        const row = db.prepare('SELECT * FROM notes WHERE id = ?').get(resIns.lastInsertRowid);
        return sendJson(res, 201, { ...row, pinned: Boolean(row.pinned) });
      }

      const noteMatch = pathname.match(/^\/api\/notes\/(\d+)$/);
      if (noteMatch) {
        const id = Number(noteMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono notatki.' });
          const now = new Date().toISOString();
          db.prepare(`
            UPDATE notes
            SET title = ?, content = ?, color = ?, pinned = ?, author = ?, updated_at = ?
            WHERE id = ?
          `).run(
            body.title !== undefined ? normalizeName(body.title) || 'Notatka' : existing.title,
            body.content !== undefined ? String(body.content) : existing.content,
            body.color !== undefined ? String(body.color) : existing.color,
            body.pinned !== undefined ? (body.pinned ? 1 : 0) : existing.pinned,
            body.author !== undefined ? normalizeName(body.author) : existing.author,
            now,
            id,
          );
          broadcast('notes');
          const row = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
          return sendJson(res, 200, { ...row, pinned: Boolean(row.pinned) });
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM notes WHERE id = ?').run(id);
          broadcast('notes');
          return sendJson(res, 200, { ok: true });
        }
      }

      // ---------- Custom Tables ----------
      if (pathname === '/api/tables' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = normalizeName(body.name);
        if (!name) return sendJson(res, 400, { error: 'Podaj nazwę tabeli.' });
        const columns = Array.isArray(body.columns) ? body.columns : [];
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS mo FROM custom_tables').get();
        const now = new Date().toISOString();
        const resIns = db.prepare(`
          INSERT INTO custom_tables (name, description, icon, columns, rows, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          name,
          String(body.description || '').trim(),
          String(body.icon || 'table').trim(),
          JSON.stringify(columns),
          JSON.stringify(rows),
          Number(maxOrder.mo) + 1,
          now,
          now,
        );
        logActivity(db, 'table', `Utworzono tabelę: ${name}`, '');
        broadcast('tables');
        const created = db.prepare('SELECT * FROM custom_tables WHERE id = ?').get(resIns.lastInsertRowid);
        return sendJson(res, 201, {
          ...created,
          columns: JSON.parse(created.columns),
          rows: JSON.parse(created.rows),
        });
      }

      const tableCsvMatch = pathname.match(/^\/api\/tables\/(\d+)\/csv$/);
      if (tableCsvMatch && method === 'GET') {
        const id = Number(tableCsvMatch[1]);
        const tb = db.prepare('SELECT * FROM custom_tables WHERE id = ?').get(id);
        if (!tb) return sendJson(res, 404, { error: 'Nie znaleziono tabeli.' });
        const cols = JSON.parse(tb.columns || '[]');
        const rows = JSON.parse(tb.rows || '[]');
        const header = cols.map((c) => csvCell(c.label)).join(';');
        const lines = rows.map((r) =>
          cols
            .map((c) => {
              const val = r[c.id];
              if (c.type === 'checkbox') return csvCell(val ? 'Tak' : 'Nie');
              if (c.type === 'currency' && val !== '' && val !== null && val !== undefined) {
                return csvCell(`${Number(val).toFixed(2).replace('.', ',')} PLN`);
              }
              return csvCell(val);
            })
            .join(';'),
        );
        const csv = '\uFEFF' + [header, ...lines].join('\r\n');
        const safeName = tb.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'tabela';
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeName}.csv"`,
        });
        res.end(csv);
        return;
      }

      const tableMatch = pathname.match(/^\/api\/tables\/(\d+)$/);
      if (tableMatch) {
        const id = Number(tableMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const existing = db.prepare('SELECT * FROM custom_tables WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono tabeli.' });
          const now = new Date().toISOString();
          db.prepare(`
            UPDATE custom_tables
            SET name = ?, description = ?, icon = ?, columns = ?, rows = ?, updated_at = ?
            WHERE id = ?
          `).run(
            body.name !== undefined ? normalizeName(body.name) || existing.name : existing.name,
            body.description !== undefined ? String(body.description) : existing.description,
            body.icon !== undefined ? String(body.icon) : existing.icon,
            body.columns !== undefined ? JSON.stringify(body.columns) : existing.columns,
            body.rows !== undefined ? JSON.stringify(body.rows) : existing.rows,
            now,
            id,
          );
          broadcast('tables');
          const updated = db.prepare('SELECT * FROM custom_tables WHERE id = ?').get(id);
          return sendJson(res, 200, {
            ...updated,
            columns: JSON.parse(updated.columns),
            rows: JSON.parse(updated.rows),
          });
        }
        if (method === 'DELETE') {
          const existing = db.prepare('SELECT name FROM custom_tables WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono tabeli.' });
          db.prepare('DELETE FROM custom_tables WHERE id = ?').run(id);
          logActivity(db, 'table', `Usunięto tabelę: ${existing.name}`, '');
          broadcast('tables');
          return sendJson(res, 200, { ok: true });
        }
      }

      // ---------- Schedule ----------
      if (pathname === '/api/schedule' && method === 'POST') {
        const body = await readJsonBody(req);
        const title = normalizeName(body.title);
        const dayDate = String(body.day_date || '').trim();
        const timeStart = String(body.time_start || '10:00').trim();
        if (!title || !dayDate) return sendJson(res, 400, { error: 'Podaj datę oraz nazwę punktu programu.' });
        const now = new Date().toISOString();
        const resIns = db.prepare(`
          INSERT INTO schedule_items (day_date, time_start, time_end, title, location, category, description, map_url, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          dayDate,
          timeStart,
          String(body.time_end || '').trim(),
          title,
          String(body.location || '').trim(),
          String(body.category || 'Atrakcja').trim(),
          String(body.description || '').trim(),
          normalizeHttpUrl(body.map_url),
          now,
        );
        logActivity(db, 'schedule', `Dodano do planu: ${title} (${dayDate} ${timeStart})`, '');
        broadcast('schedule');
        return sendJson(res, 201, db.prepare('SELECT * FROM schedule_items WHERE id = ?').get(resIns.lastInsertRowid));
      }

      const schedMatch = pathname.match(/^\/api\/schedule\/(\d+)$/);
      if (schedMatch) {
        const id = Number(schedMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const existing = db.prepare('SELECT * FROM schedule_items WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono punktu planu.' });
          db.prepare(`
            UPDATE schedule_items
            SET day_date = ?, time_start = ?, time_end = ?, title = ?, location = ?, category = ?, description = ?, map_url = ?
            WHERE id = ?
          `).run(
            String(body.day_date ?? existing.day_date).trim(),
            String(body.time_start ?? existing.time_start).trim(),
            String(body.time_end ?? existing.time_end).trim(),
            normalizeName(body.title ?? existing.title) || existing.title,
            String(body.location ?? existing.location).trim(),
            String(body.category ?? existing.category).trim(),
            String(body.description ?? existing.description).trim(),
            body.map_url !== undefined ? normalizeHttpUrl(body.map_url) : existing.map_url,
            id,
          );
          broadcast('schedule');
          return sendJson(res, 200, db.prepare('SELECT * FROM schedule_items WHERE id = ?').get(id));
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM schedule_items WHERE id = ?').run(id);
          broadcast('schedule');
          return sendJson(res, 200, { ok: true });
        }
      }

      // ---------- Polls ----------
      if (pathname === '/api/polls' && method === 'POST') {
        const body = await readJsonBody(req);
        const question = normalizeName(body.question);
        const rawOptions = Array.isArray(body.options) ? body.options : [];
        const options = rawOptions
          .map((o, idx) => ({
            id: typeof o === 'string' ? `o${idx + 1}_${Date.now()}` : String(o.id || `o${idx + 1}_${Date.now()}`),
            label: normalizeName(typeof o === 'string' ? o : o.label),
          }))
          .filter((o) => o.label);
        if (!question || options.length < 2) {
          return sendJson(res, 400, { error: 'Podaj pytanie oraz co najmniej 2 opcje odpowiedzi.' });
        }
        const now = new Date().toISOString();
        const createdBy = normalizeName(body.created_by);
        const resIns = db.prepare(`
          INSERT INTO polls (question, options, multiple, closed, created_by, created_at)
          VALUES (?, ?, ?, 0, ?, ?)
        `).run(question, JSON.stringify(options), body.multiple ? 1 : 0, createdBy, now);
        logActivity(db, 'poll', `Nowa ankieta: ${question}`, createdBy);
        broadcast('polls');
        return sendJson(res, 201, { id: Number(resIns.lastInsertRowid), question, options, multiple: Boolean(body.multiple), closed: false });
      }

      const pollVoteMatch = pathname.match(/^\/api\/polls\/(\d+)\/vote$/);
      if (pollVoteMatch && method === 'POST') {
        const pollId = Number(pollVoteMatch[1]);
        const body = await readJsonBody(req);
        const voterId = clientId || safeClientId(body.clientId);
        const optionId = String(body.optionId || '').trim();
        if (!voterId || !optionId) return sendJson(res, 400, { error: 'Brak danych głosu.' });
        const poll = db.prepare('SELECT * FROM polls WHERE id = ?').get(pollId);
        if (!poll) return sendJson(res, 404, { error: 'Nie znaleziono ankiety.' });
        if (poll.closed) return sendJson(res, 400, { error: 'Ankieta jest już zamknięta.' });
        const opts = JSON.parse(poll.options || '[]');
        if (!opts.some((o) => o.id === optionId)) return sendJson(res, 400, { error: 'Nieprawidłowa opcja.' });

        const existing = db.prepare('SELECT 1 FROM poll_votes WHERE poll_id = ? AND client_id = ? AND option_id = ?').get(pollId, voterId, optionId);
        if (poll.multiple) {
          if (existing) {
            db.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND client_id = ? AND option_id = ?').run(pollId, voterId, optionId);
          } else {
            db.prepare('INSERT INTO poll_votes (poll_id, client_id, option_id) VALUES (?, ?, ?)').run(pollId, voterId, optionId);
          }
        } else {
          db.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND client_id = ?').run(pollId, voterId);
          if (!existing) {
            db.prepare('INSERT INTO poll_votes (poll_id, client_id, option_id) VALUES (?, ?, ?)').run(pollId, voterId, optionId);
          }
        }
        broadcast('polls');
        return sendJson(res, 200, { ok: true });
      }

      const pollMatch = pathname.match(/^\/api\/polls\/(\d+)$/);
      if (pollMatch) {
        const id = Number(pollMatch[1]);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          if (body.closed !== undefined) {
            db.prepare('UPDATE polls SET closed = ? WHERE id = ?').run(body.closed ? 1 : 0, id);
          }
          broadcast('polls');
          return sendJson(res, 200, { ok: true });
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM polls WHERE id = ?').run(id);
          broadcast('polls');
          return sendJson(res, 200, { ok: true });
        }
      }

      // ---------- Packing List ----------
      if (pathname === '/api/packing' && method === 'POST') {
        const body = await readJsonBody(req);
        const label = normalizeName(body.label);
        if (!label) return sendJson(res, 400, { error: 'Podaj nazwę rzeczy do spakowania.' });
        const scope = body.scope === 'personal' ? 'personal' : 'shared';
        const now = new Date().toISOString();
        const resIns = db.prepare(`
          INSERT INTO packing_items (label, scope, owner, category, qty, checked, created_at)
          VALUES (?, ?, ?, ?, ?, 0, ?)
        `).run(
          label,
          scope,
          normalizeName(body.owner),
          String(body.category || 'Inne').trim(),
          String(body.qty || '1').trim() || '1',
          now,
        );
        broadcast('packing');
        const row = db.prepare('SELECT * FROM packing_items WHERE id = ?').get(resIns.lastInsertRowid);
        return sendJson(res, 201, { ...row, checked: Boolean(row.checked) });
      }

      if (pathname === '/api/packing/clear-checked' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.scope === 'shared' || body.scope === 'personal') {
          db.prepare('DELETE FROM packing_items WHERE checked = 1 AND scope = ?').run(body.scope);
        } else {
          db.prepare('DELETE FROM packing_items WHERE checked = 1').run();
        }
        broadcast('packing');
        return sendJson(res, 200, { ok: true });
      }

      const packMatch = pathname.match(/^\/api\/packing\/(\d+)$/);
      if (packMatch) {
        const id = Number(packMatch[1]);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const existing = db.prepare('SELECT * FROM packing_items WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Nie znaleziono pozycji.' });
          db.prepare('UPDATE packing_items SET checked = ?, owner = ?, qty = ?, label = ?, category = ? WHERE id = ?').run(
            body.checked !== undefined ? (body.checked ? 1 : 0) : existing.checked,
            body.owner !== undefined ? normalizeName(body.owner) : existing.owner,
            body.qty !== undefined ? String(body.qty).trim() || '1' : existing.qty,
            body.label !== undefined ? normalizeName(body.label) || existing.label : existing.label,
            body.category !== undefined ? String(body.category).trim() : existing.category,
            id,
          );
          broadcast('packing');
          const row = db.prepare('SELECT * FROM packing_items WHERE id = ?').get(id);
          return sendJson(res, 200, { ...row, checked: Boolean(row.checked) });
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM packing_items WHERE id = ?').run(id);
          broadcast('packing');
          return sendJson(res, 200, { ok: true });
        }
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'Nieznany endpoint API.' });
      }

      // ---------- Static Files / SPA Fallback ----------
      if (fs.existsSync(DIST_DIR)) {
        let relPath = decodeURIComponent(pathname);
        if (relPath === '/') relPath = '/index.html';
        const candidate = path.resolve(DIST_DIR, '.' + relPath);
        if (!candidate.startsWith(DIST_DIR)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          const ext = path.extname(candidate).toLowerCase();
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          fs.createReadStream(candidate).pipe(res);
          return;
        }
        const indexPath = path.join(DIST_DIR, 'index.html');
        if (fs.existsSync(indexPath)) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          fs.createReadStream(indexPath).pipe(res);
          return;
        }
      }

      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Wypad API działa. Zbuduj frontend poleceniem: npm run build');
    } catch (err) {
      const code = err.statusCode || 500;
      console.error('[API ERROR]', method, pathname, err.message);
      sendJson(res, code, { error: err.message || 'Błąd serwera.' });
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const c of sseClients) {
      try {
        c.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    try {
      db.close();
    } catch {
      // ignore
    }
  });

  return { server, db, auth };
}

// Run directly when executed via `node server/index.mjs`
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const { server, auth } = createAppServer({ dbPath: DEFAULT_DB_PATH, port: PORT });
  server.listen(PORT, HOST, () => {
    const publicBase = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
    console.log('');
    console.log('  WYPAD — Organizator wyjazdu ze znajomymi');
    console.log(`  Adres:                ${publicBase}`);
    console.log(`  Link uczestnika:      ${publicBase}/join/${auth.inviteToken}`);
    console.log(`  Link organizatora:    ${publicBase}/join/${auth.adminToken}`);
    console.log(`  Baza SQLite:          ${DEFAULT_DB_PATH}`);
    console.log('');
  });
}
