import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildSeedData } from './seed.mjs';
import { computeBalancesAndSettlements } from './settlement.mjs';

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM trip_meta').get();
  if (!countRow || countRow.cnt === 0) {
    seedDatabase(db);
  }
  return db;
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS trip_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      title TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      accent_label TEXT NOT NULL DEFAULT 'WYPAD 2026',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Uczestnik',
      color TEXT NOT NULL DEFAULT '#b8ff00',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      amount_grosz INTEGER NOT NULL CHECK (amount_grosz > 0),
      category TEXT NOT NULL DEFAULT 'Inne',
      date TEXT NOT NULL,
      paid_by TEXT NOT NULL,
      participants TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settlement_marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_name TEXT NOT NULL,
      to_name TEXT NOT NULL,
      amount_grosz INTEGER NOT NULL CHECK (amount_grosz > 0),
      note TEXT NOT NULL DEFAULT '',
      settled_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'neutral',
      pinned INTEGER NOT NULL DEFAULT 0,
      author TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'table',
      columns TEXT NOT NULL DEFAULT '[]',
      rows TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedule_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day_date TEXT NOT NULL,
      time_start TEXT NOT NULL,
      time_end TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Atrakcja',
      description TEXT NOT NULL DEFAULT '',
      map_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      options TEXT NOT NULL DEFAULT '[]',
      multiple INTEGER NOT NULL DEFAULT 0,
      closed INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      poll_id INTEGER NOT NULL,
      client_id TEXT NOT NULL,
      option_id TEXT NOT NULL,
      PRIMARY KEY (poll_id, client_id, option_id),
      FOREIGN KEY (poll_id) REFERENCES polls(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS packing_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'shared' CHECK (scope IN ('shared', 'personal')),
      owner TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Inne',
      qty TEXT NOT NULL DEFAULT '1',
      checked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      summary TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_id INTEGER,
      action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
      summary TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL
    );
  `);

  // Safe migration: add created_by_client_id for ownership checks
  const ownedTables = ['expenses', 'notes', 'custom_tables', 'schedule_items', 'polls', 'packing_items'];
  for (const tbl of ownedTables) {
    try {
      const cols = db.prepare(`PRAGMA table_info(${tbl})`).all();
      if (!cols.some((c) => c.name === 'created_by_client_id')) {
        db.exec(`ALTER TABLE ${tbl} ADD COLUMN created_by_client_id TEXT NOT NULL DEFAULT '';`);
      }
    } catch {
      // ignore if already exists
    }
  }

  // Safe migration: add blik phone number to participants
  try {
    const pCols = db.prepare('PRAGMA table_info(participants)').all();
    if (!pCols.some((c) => c.name === 'blik')) {
      db.exec("ALTER TABLE participants ADD COLUMN blik TEXT NOT NULL DEFAULT '';");
    }
  } catch {
    // ignore if already exists
  }
}

export function clearAllData(db, keepMeta = false) {
  const now = new Date().toISOString();
  db.exec('BEGIN;');
  try {
    db.exec(`
      DELETE FROM expenses;
      DELETE FROM settlement_marks;
      DELETE FROM notes;
      DELETE FROM custom_tables;
      DELETE FROM schedule_items;
      DELETE FROM poll_votes;
      DELETE FROM polls;
      DELETE FROM packing_items;
      DELETE FROM participants;
      DELETE FROM activity_log;
      DELETE FROM expense_audit;
    `);
    if (!keepMeta) {
      db.prepare('DELETE FROM trip_meta').run();
      db.prepare(`
        INSERT INTO trip_meta (id, title, location, start_date, end_date, description, accent_label, updated_at)
        VALUES (1, ?, ?, ?, ?, ?, ?, ?)
      `).run('Nowy wyjazd ze znajomymi', '', '', '', 'Kliknij ustawienia, aby uzupełnić szczegóły wyjazdu.', 'WYPAD 2026', now);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function seedDatabase(db) {
  const seed = buildSeedData();
  const now = new Date().toISOString();

  db.exec('BEGIN;');
  try {
    db.exec(`
      DELETE FROM expenses;
      DELETE FROM settlement_marks;
      DELETE FROM notes;
      DELETE FROM custom_tables;
      DELETE FROM schedule_items;
      DELETE FROM poll_votes;
      DELETE FROM polls;
      DELETE FROM packing_items;
      DELETE FROM participants;
      DELETE FROM activity_log;
      DELETE FROM expense_audit;
      DELETE FROM trip_meta;
    `);

    db.prepare(`
      INSERT INTO trip_meta (id, title, location, start_date, end_date, description, accent_label, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      seed.tripMeta.title,
      seed.tripMeta.location,
      seed.tripMeta.start_date,
      seed.tripMeta.end_date,
      seed.tripMeta.description,
      seed.tripMeta.accent_label,
      now,
    );

    const insParticipant = db.prepare(
      'INSERT INTO participants (name, role, color, note, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (const p of seed.participants) {
      insParticipant.run(p.name, p.role, p.color, p.note, now);
    }

    const insExpense = db.prepare(`
      INSERT INTO expenses (title, amount_grosz, category, date, paid_by, participants, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of seed.expenses) {
      insExpense.run(
        e.title,
        e.amount_grosz,
        e.category,
        e.date,
        e.paid_by,
        JSON.stringify(e.participants),
        e.note,
        now,
      );
    }

    const insMark = db.prepare(`
      INSERT INTO settlement_marks (from_name, to_name, amount_grosz, note, settled_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const m of seed.settlementMarks) {
      insMark.run(m.from_name, m.to_name, m.amount_grosz, m.note, now);
    }

    const insNote = db.prepare(`
      INSERT INTO notes (title, content, color, pinned, author, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of seed.notes) {
      insNote.run(n.title, n.content, n.color, n.pinned, n.author, now, now);
    }

    const insTable = db.prepare(`
      INSERT INTO custom_tables (name, description, icon, columns, rows, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    seed.customTables.forEach((tb, idx) => {
      insTable.run(
        tb.name,
        tb.description,
        tb.icon,
        JSON.stringify(tb.columns),
        JSON.stringify(tb.rows),
        idx,
        now,
        now,
      );
    });

    const insSchedule = db.prepare(`
      INSERT INTO schedule_items (day_date, time_start, time_end, title, location, category, description, map_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of seed.scheduleItems) {
      insSchedule.run(
        s.day_date,
        s.time_start,
        s.time_end,
        s.title,
        s.location,
        s.category,
        s.description,
        s.map_url,
        now,
      );
    }

    const insPoll = db.prepare(`
      INSERT INTO polls (question, options, multiple, closed, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insPollVote = db.prepare(
      'INSERT INTO poll_votes (poll_id, client_id, option_id) VALUES (?, ?, ?)',
    );
    for (const pl of seed.polls) {
      const res = insPoll.run(pl.question, JSON.stringify(pl.options), pl.multiple, pl.closed, pl.created_by, now);
      const pollId = Number(res.lastInsertRowid);
      for (const v of pl.seedVotes || []) {
        insPollVote.run(pollId, v.client_id, v.option_id);
      }
    }

    const insPack = db.prepare(`
      INSERT INTO packing_items (label, scope, owner, category, qty, checked, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const pk of seed.packingItems) {
      insPack.run(pk.label, pk.scope, pk.owner, pk.category, pk.qty, pk.checked, now);
    }

    const insAct = db.prepare(
      'INSERT INTO activity_log (type, summary, actor, created_at) VALUES (?, ?, ?, ?)',
    );
    seed.activity.forEach((a, i) => {
      const ts = new Date(Date.now() - (seed.activity.length - i) * 3600_000).toISOString();
      insAct.run(a.type, a.summary, a.actor, ts);
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function logActivity(db, type, summary, actor = '') {
  const now = new Date().toISOString();
  db.prepare('INSERT INTO activity_log (type, summary, actor, created_at) VALUES (?, ?, ?, ?)').run(
    type,
    summary,
    actor,
    now,
  );
  // Keep latest 60 items
  db.exec(`
    DELETE FROM activity_log
    WHERE id NOT IN (SELECT id FROM activity_log ORDER BY id DESC LIMIT 60);
  `);
}

export function logExpenseAudit(db, { expenseId = null, action, summary, actor = '', role = 'member' }) {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO expense_audit (expense_id, action, summary, actor, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(expenseId, action, summary, actor, role, now);
  db.exec(`
    DELETE FROM expense_audit
    WHERE id NOT IN (SELECT id FROM expense_audit ORDER BY id DESC LIMIT 100);
  `);
}

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function sanitizeHttpUrl(raw) {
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

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const VALID_NOTE_COLORS = new Set(['neutral', 'lime', 'sky', 'amber', 'violet', 'rose']);
const VALID_AUDIT_ACTIONS = new Set(['created', 'updated', 'deleted']);
const RECOGNIZED_IMPORT_KEYS = [
  'tripMeta',
  'participants',
  'expenses',
  'settlementMarks',
  'notes',
  'tables',
  'customTables',
  'scheduleItems',
  'polls',
  'packingItems',
  'activity',
  'expenseAudit',
];

export function importDatabase(db, data) {
  if (!isPlainObject(data)) {
    throw Object.assign(new Error('Plik JSON musi zawierać obiekt danych wyjazdu.'), { statusCode: 400 });
  }
  const hasAnySection = RECOGNIZED_IMPORT_KEYS.some((key) => key in data);
  if (!hasAnySection) {
    throw Object.assign(new Error('Nie rozpoznano struktury kopii zapasowej Wypad.'), { statusCode: 400 });
  }

  const now = new Date().toISOString();
  const str = (v, fallback = '') => (v === null || v === undefined ? fallback : String(v).trim());
  const arr = (v) => (Array.isArray(v) ? v : []);

  const rawTables = Array.isArray(data.tables)
    ? data.tables
    : Array.isArray(data.customTables)
      ? data.customTables
      : [];

  const counts = {
    participants: 0,
    expenses: 0,
    settlementMarks: 0,
    notes: 0,
    tables: 0,
    scheduleItems: 0,
    polls: 0,
    packingItems: 0,
  };

  db.exec('BEGIN;');
  try {
    db.exec(`
      DELETE FROM expenses;
      DELETE FROM settlement_marks;
      DELETE FROM notes;
      DELETE FROM custom_tables;
      DELETE FROM schedule_items;
      DELETE FROM poll_votes;
      DELETE FROM polls;
      DELETE FROM packing_items;
      DELETE FROM participants;
      DELETE FROM activity_log;
      DELETE FROM expense_audit;
      DELETE FROM trip_meta;
    `);

    const meta = isPlainObject(data.tripMeta) ? data.tripMeta : {};
    db.prepare(`
      INSERT INTO trip_meta (id, title, location, start_date, end_date, description, accent_label, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      str(meta.title, 'Wyjazd ze znajomymi') || 'Wyjazd ze znajomymi',
      str(meta.location),
      str(meta.start_date),
      str(meta.end_date),
      str(meta.description),
      str(meta.accent_label, 'WYPAD 2026') || 'WYPAD 2026',
      str(meta.updated_at, now) || now,
    );

    const insParticipant = db.prepare(
      'INSERT INTO participants (name, role, color, note, blik, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const p of arr(data.participants)) {
      if (!isPlainObject(p)) continue;
      const name = str(p.name);
      if (!name) continue;
      insParticipant.run(
        name,
        str(p.role, 'Uczestnik') || 'Uczestnik',
        str(p.color, '#c6f432') || '#c6f432',
        str(p.note),
        str(p.blik),
        str(p.created_at, now) || now,
      );
      counts.participants += 1;
    }

    const insExpense = db.prepare(`
      INSERT INTO expenses (title, amount_grosz, category, date, paid_by, participants, note, created_by_client_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of arr(data.expenses)) {
      if (!isPlainObject(e)) continue;
      const title = str(e.title);
      const paidBy = str(e.paid_by);
      const amountGrosz = Number.isFinite(Number(e.amount_grosz))
        ? Math.round(Number(e.amount_grosz))
        : 0;
      if (!title || !paidBy || amountGrosz <= 0) continue;
      const ppl = [...new Set(arr(e.participants).map((n) => str(n)).filter(Boolean))];
      insExpense.run(
        title,
        amountGrosz,
        str(e.category, 'Inne') || 'Inne',
        str(e.date, now.slice(0, 10)) || now.slice(0, 10),
        paidBy,
        JSON.stringify(ppl.length > 0 ? ppl : [paidBy]),
        str(e.note),
        str(e.created_by_client_id),
        str(e.created_at, now) || now,
      );
      counts.expenses += 1;
    }

    const insMark = db.prepare(`
      INSERT INTO settlement_marks (from_name, to_name, amount_grosz, note, settled_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const m of arr(data.settlementMarks)) {
      if (!isPlainObject(m)) continue;
      const fromName = str(m.from_name);
      const toName = str(m.to_name);
      const amountGrosz = Number.isFinite(Number(m.amount_grosz))
        ? Math.round(Number(m.amount_grosz))
        : 0;
      if (!fromName || !toName || amountGrosz <= 0) continue;
      insMark.run(fromName, toName, amountGrosz, str(m.note), str(m.settled_at, now) || now);
      counts.settlementMarks += 1;
    }

    const insNote = db.prepare(`
      INSERT INTO notes (title, content, color, pinned, author, created_by_client_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of arr(data.notes)) {
      if (!isPlainObject(n)) continue;
      const title = str(n.title);
      const content = n.content === null || n.content === undefined ? '' : String(n.content);
      if (!title && !content.trim()) continue;
      const color = VALID_NOTE_COLORS.has(n.color) ? n.color : 'neutral';
      insNote.run(
        title || 'Notatka',
        content,
        color,
        n.pinned ? 1 : 0,
        str(n.author),
        str(n.created_by_client_id),
        str(n.created_at, now) || now,
        str(n.updated_at, now) || now,
      );
      counts.notes += 1;
    }

    const insTable = db.prepare(`
      INSERT INTO custom_tables (name, description, icon, columns, rows, sort_order, created_by_client_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    rawTables.forEach((tb, idx) => {
      if (!isPlainObject(tb)) return;
      const name = str(tb.name);
      if (!name) return;
      insTable.run(
        name,
        str(tb.description),
        str(tb.icon, 'table') || 'table',
        JSON.stringify(arr(tb.columns)),
        JSON.stringify(arr(tb.rows)),
        Number.isFinite(Number(tb.sort_order)) ? Number(tb.sort_order) : idx,
        str(tb.created_by_client_id),
        str(tb.created_at, now) || now,
        str(tb.updated_at, now) || now,
      );
      counts.tables += 1;
    });

    const insSchedule = db.prepare(`
      INSERT INTO schedule_items (day_date, time_start, time_end, title, location, category, description, map_url, created_by_client_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of arr(data.scheduleItems)) {
      if (!isPlainObject(s)) continue;
      const title = str(s.title);
      const dayDate = str(s.day_date);
      if (!title || !dayDate) continue;
      insSchedule.run(
        dayDate,
        str(s.time_start, '10:00') || '10:00',
        str(s.time_end),
        title,
        str(s.location),
        str(s.category, 'Atrakcja') || 'Atrakcja',
        str(s.description),
        sanitizeHttpUrl(s.map_url),
        str(s.created_by_client_id),
        str(s.created_at, now) || now,
      );
      counts.scheduleItems += 1;
    }

    const insPoll = db.prepare(`
      INSERT INTO polls (question, options, multiple, closed, created_by, created_by_client_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insPollVote = db.prepare(
      'INSERT OR IGNORE INTO poll_votes (poll_id, client_id, option_id) VALUES (?, ?, ?)',
    );
    for (const pl of arr(data.polls)) {
      if (!isPlainObject(pl)) continue;
      const question = str(pl.question);
      const options = arr(pl.options)
        .map((o, idx) =>
          typeof o === 'string'
            ? { id: `o${idx + 1}`, label: str(o) }
            : isPlainObject(o)
              ? { id: str(o.id, `o${idx + 1}`) || `o${idx + 1}`, label: str(o.label) }
              : null,
        )
        .filter((o) => o && o.label);
      if (!question || options.length < 2) continue;
      const res = insPoll.run(
        question,
        JSON.stringify(options),
        pl.multiple ? 1 : 0,
        pl.closed ? 1 : 0,
        str(pl.created_by),
        str(pl.created_by_client_id),
        str(pl.created_at, now) || now,
      );
      const pollId = Number(res.lastInsertRowid);
      const validIds = new Set(options.map((o) => o.id));
      for (const v of arr(pl.seedVotes)) {
        if (isPlainObject(v) && str(v.client_id) && validIds.has(str(v.option_id))) {
          insPollVote.run(pollId, str(v.client_id), str(v.option_id));
        }
      }
      counts.polls += 1;
    }

    const insPack = db.prepare(`
      INSERT INTO packing_items (label, scope, owner, category, qty, checked, created_by_client_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const pk of arr(data.packingItems)) {
      if (!isPlainObject(pk)) continue;
      const label = str(pk.label);
      if (!label) continue;
      const scope = pk.scope === 'personal' ? 'personal' : 'shared';
      insPack.run(
        label,
        scope,
        str(pk.owner),
        str(pk.category, 'Inne') || 'Inne',
        str(pk.qty, '1') || '1',
        pk.checked ? 1 : 0,
        str(pk.created_by_client_id),
        str(pk.created_at, now) || now,
      );
      counts.packingItems += 1;
    }

    const insAct = db.prepare(
      'INSERT INTO activity_log (type, summary, actor, created_at) VALUES (?, ?, ?, ?)',
    );
    for (const a of arr(data.activity).slice(0, 60).reverse()) {
      if (!isPlainObject(a) || !str(a.summary)) continue;
      insAct.run(str(a.type, 'trip') || 'trip', str(a.summary), str(a.actor), str(a.created_at, now) || now);
    }

    const insAudit = db.prepare(
      'INSERT INTO expense_audit (expense_id, action, summary, actor, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const entry of arr(data.expenseAudit).slice(0, 100).reverse()) {
      if (!isPlainObject(entry) || !str(entry.summary)) continue;
      const action = VALID_AUDIT_ACTIONS.has(entry.action) ? entry.action : 'updated';
      const role = entry.role === 'admin' ? 'admin' : 'member';
      insAudit.run(null, action, str(entry.summary), str(entry.actor), role, str(entry.created_at, now) || now);
    }

    db.prepare('INSERT INTO activity_log (type, summary, actor, created_at) VALUES (?, ?, ?, ?)').run(
      'trip',
      'Zaimportowano dane wyjazdu z pliku JSON',
      'Organizator',
      now,
    );

    db.exec('COMMIT;');
    return counts;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getSnapshot(db, clientId = '') {
  const tripMeta = db.prepare('SELECT * FROM trip_meta WHERE id = 1').get();
  const participants = db.prepare('SELECT * FROM participants ORDER BY id ASC').all();

  const rawExpenses = db.prepare('SELECT * FROM expenses ORDER BY date DESC, id DESC').all();
  const expenses = rawExpenses.map((e) => ({
    ...e,
    participants: safeJsonParse(e.participants, []),
  }));

  const settlementMarks = db.prepare('SELECT * FROM settlement_marks ORDER BY settled_at DESC, id DESC').all();
  const settlementSummary = computeBalancesAndSettlements(expenses, settlementMarks);

  const notes = db.prepare('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC, id DESC').all().map((n) => ({
    ...n,
    pinned: Boolean(n.pinned),
  }));

  const tables = db.prepare('SELECT * FROM custom_tables ORDER BY sort_order ASC, id ASC').all().map((tb) => ({
    ...tb,
    columns: safeJsonParse(tb.columns, []),
    rows: safeJsonParse(tb.rows, []),
  }));

  const scheduleItems = db.prepare('SELECT * FROM schedule_items ORDER BY day_date ASC, time_start ASC, id ASC').all();

  const pollRows = db.prepare('SELECT * FROM polls ORDER BY closed ASC, id DESC').all();
  const allPollVotes = db.prepare('SELECT poll_id, client_id, option_id FROM poll_votes').all();

  const polls = pollRows.map((pl) => {
    const options = safeJsonParse(pl.options, []);
    const votes = allPollVotes.filter((v) => v.poll_id === pl.id);
    const counts = {};
    for (const opt of options) counts[opt.id] = 0;
    const voters = new Set();
    const myVotes = [];
    for (const v of votes) {
      counts[v.option_id] = (counts[v.option_id] || 0) + 1;
      voters.add(v.client_id);
      if (clientId && v.client_id === clientId) {
        myVotes.push(v.option_id);
      }
    }
    return {
      ...pl,
      options,
      multiple: Boolean(pl.multiple),
      closed: Boolean(pl.closed),
      counts,
      totalVotes: votes.length,
      uniqueVoters: voters.size,
      myVotes,
    };
  });

  const packingItems = db.prepare('SELECT * FROM packing_items ORDER BY checked ASC, id DESC').all().map((pk) => ({
    ...pk,
    checked: Boolean(pk.checked),
  }));

  const activity = db.prepare('SELECT * FROM activity_log ORDER BY id DESC LIMIT 20').all();
  const expenseAudit = db.prepare('SELECT * FROM expense_audit ORDER BY id DESC LIMIT 30').all();

  return {
    tripMeta,
    participants,
    expenses,
    settlementMarks,
    settlementSummary,
    notes,
    tables,
    scheduleItems,
    polls,
    packingItems,
    activity,
    expenseAudit,
  };
}
