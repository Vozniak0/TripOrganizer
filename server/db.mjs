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

    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      artist TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT 'none',
      embed_url TEXT,
      added_by TEXT NOT NULL DEFAULT 'Ekipa',
      tags TEXT NOT NULL DEFAULT '[]',
      votes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('playing', 'queued', 'history')),
      position INTEGER NOT NULL DEFAULT 0,
      played_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS track_votes (
      track_id INTEGER NOT NULL,
      client_id TEXT NOT NULL,
      direction INTEGER NOT NULL CHECK (direction IN (-1, 1)),
      PRIMARY KEY (track_id, client_id),
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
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
  const ownedTables = ['tracks', 'expenses', 'notes', 'custom_tables', 'schedule_items', 'polls', 'packing_items'];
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
      DELETE FROM track_votes;
      DELETE FROM tracks;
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
      DELETE FROM track_votes;
      DELETE FROM tracks;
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

    const insTrack = db.prepare(`
      INSERT INTO tracks (title, artist, url, platform, embed_url, added_by, tags, votes, status, position, played_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of seed.tracks) {
      insTrack.run(
        t.title,
        t.artist,
        t.url,
        t.platform,
        t.embed_url,
        t.added_by,
        JSON.stringify(t.tags),
        t.votes,
        t.status,
        t.position,
        t.played_at,
        now,
      );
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

export function getSnapshot(db, clientId = '') {
  const tripMeta = db.prepare('SELECT * FROM trip_meta WHERE id = 1').get();
  const participants = db.prepare('SELECT * FROM participants ORDER BY id ASC').all();

  const trackRows = db.prepare(`
    SELECT * FROM tracks
    ORDER BY
      CASE status WHEN 'playing' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,
      CASE status WHEN 'queued' THEN position ELSE 0 END ASC,
      CASE status WHEN 'history' THEN played_at ELSE '' END DESC,
      id ASC
  `).all();

  const myTrackVotes = new Map();
  if (clientId) {
    const rows = db.prepare('SELECT track_id, direction FROM track_votes WHERE client_id = ?').all(clientId);
    for (const r of rows) {
      myTrackVotes.set(r.track_id, r.direction);
    }
  }

  const tracks = trackRows.map((t) => ({
    ...t,
    tags: safeJsonParse(t.tags, []),
    myVote: myTrackVotes.get(t.id) || 0,
  }));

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
    tracks,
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
