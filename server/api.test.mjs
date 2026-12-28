import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from './index.mjs';

test('end-to-end API CRUD, role-based invite links, voting, settlements, tables CSV and network QR', async (t) => {
  const inviteToken = 'member-invite-123';
  const adminToken = 'admin-invite-456';
  const { server } = createAppServer({
    dbPath: ':memory:',
    port: 0,
    inviteToken,
    adminToken,
    sessionSecret: 'test-session-secret-key-0123456789abcdef',
    publicUrl: 'https://wypad.example.com',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  // Unauthenticated access is blocked with 401
  const unauthState = await fetch(`${base}/api/state`);
  assert.equal(unauthState.status, 401);

  // Invalid invite token returns 403
  const badJoin = await fetch(`${base}/join/wrong-token`, { redirect: 'manual' });
  assert.equal(badJoin.status, 403);

  // Member invite link -> member session
  const memberJoin = await fetch(`${base}/join/${inviteToken}`, { redirect: 'manual' });
  assert.equal(memberJoin.status, 302);
  const memberCookie = memberJoin.headers.get('set-cookie').split(';')[0];
  const memberHeaders = {
    'Content-Type': 'application/json',
    'X-Client-Id': 'device-member-1',
    Cookie: memberCookie,
  };

  // Member cannot edit trip settings, export backup, reset or clear DB
  const memberTripPut = await fetch(`${base}/api/trip`, {
    method: 'PUT',
    headers: memberHeaders,
    body: JSON.stringify({ title: 'Hacked' }),
  });
  assert.equal(memberTripPut.status, 403);
  assert.equal((await fetch(`${base}/api/export`, { headers: memberHeaders })).status, 403);
  assert.equal((await fetch(`${base}/api/admin/seed`, { method: 'POST', headers: memberHeaders })).status, 403);
  assert.equal((await fetch(`${base}/api/admin/clear`, { method: 'POST', headers: memberHeaders })).status, 403);

  // Member /api/network must NOT leak adminInviteUrl
  const memberNet = await (await fetch(`${base}/api/network`, { headers: memberHeaders })).json();
  assert.equal(memberNet.role, 'member');
  assert.equal(memberNet.adminInviteUrl, undefined);

  // Admin invite link -> admin session
  const adminJoin = await fetch(`${base}/join/${adminToken}`, { redirect: 'manual' });
  assert.equal(adminJoin.status, 302);
  const adminCookie = adminJoin.headers.get('set-cookie').split(';')[0];
  const adminHeaders = {
    'Content-Type': 'application/json',
    'X-Client-Id': 'device-admin-1',
    Cookie: adminCookie,
  };

  // Admin CAN edit trip settings & see adminInviteUrl & export backup
  const adminTripPut = await fetch(`${base}/api/trip`, {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({ title: 'Nowa Nazwa Wyjazdu' }),
  });
  assert.equal(adminTripPut.status, 200);
  const adminNet = await (await fetch(`${base}/api/network`, { headers: adminHeaders })).json();
  assert.equal(adminNet.role, 'admin');
  assert.equal(adminNet.adminInviteUrl, `https://wypad.example.com/join/${adminToken}`);
  assert.equal((await fetch(`${base}/api/export`, { headers: adminHeaders })).status, 200);

  // Clean empty initial state check via member session
  const stateRes = await fetch(`${base}/api/state`, { headers: memberHeaders });
  assert.equal(stateRes.status, 200);
  const state = await stateRes.json();
  assert.equal(state.participants.length, 0);
  assert.equal(state.tables.length, 0);
  assert.equal(state.expenses.length, 0);

  // Member CAN create a table and export CSV
  const tbRes = await fetch(`${base}/api/tables`, {
    method: 'POST',
    headers: memberHeaders,
    body: JSON.stringify({
      name: 'Test Tabela',
      columns: [
        { id: 'c1', label: 'Nazwa', type: 'text' },
        { id: 'c2', label: 'Cena', type: 'currency' },
      ],
      rows: [{ id: 'r1', c1: 'Żółć', c2: 45.5 }],
    }),
  });
  assert.equal(tbRes.status, 201);
  const tb = await tbRes.json();
  const csvRes = await fetch(`${base}/api/tables/${tb.id}/csv`, { headers: memberHeaders });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Żółć'));

  // Member cannot import JSON backup
  const memberImport = await fetch(`${base}/api/admin/import`, {
    method: 'POST',
    headers: memberHeaders,
    body: JSON.stringify({ tripMeta: { title: 'Hacked Import' } }),
  });
  assert.equal(memberImport.status, 403);

  // Prepare rich state and export backup
  await fetch(`${base}/api/participants`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ name: 'Ania', role: 'Organizator', color: '#c6f432', blik: '600123456' }),
  });
  await fetch(`${base}/api/expenses`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ title: 'Kolacja', amount: '120,50', paid_by: 'Ania', participants: ['Ania'] }),
  });
  await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ title: 'Wi-Fi', content: 'haslo123', color: 'lime', pinned: true, author: 'Ania' }),
  });
  await fetch(`${base}/api/schedule`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ day_date: '2026-07-10', time_start: '18:00', title: 'Kolacja', map_url: 'javascript:alert(1)' }),
  });
  await fetch(`${base}/api/polls`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ question: 'Dokąd?', options: ['Mazury', 'Tatry'] }),
  });
  await fetch(`${base}/api/packing`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ label: 'Powerbank', scope: 'shared', qty: '2' }),
  });

  const exportedBackup = await (await fetch(`${base}/api/export`, { headers: adminHeaders })).json();

  // Invalid JSON structure rejected with 400 and preserves existing data
  const badImport = await fetch(`${base}/api/admin/import`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ unrelated: true }),
  });
  assert.equal(badImport.status, 400);
  const afterBad = await (await fetch(`${base}/api/state`, { headers: adminHeaders })).json();
  assert.equal(afterBad.expenses.length, 1);

  // Clear DB then re-import exported backup (plus test javascript: map_url sanitization)
  exportedBackup.scheduleItems[0].map_url = 'javascript:alert(1)';
  assert.equal((await fetch(`${base}/api/admin/clear`, { method: 'POST', headers: adminHeaders })).status, 200);
  const clearedState = await (await fetch(`${base}/api/state`, { headers: adminHeaders })).json();
  assert.equal(clearedState.expenses.length, 0);

  const importRes = await fetch(`${base}/api/admin/import`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify(exportedBackup),
  });
  assert.equal(importRes.status, 200);
  const importPayload = await importRes.json();
  assert.equal(importPayload.ok, true);
  assert.equal(importPayload.counts.participants, 1);
  assert.equal(importPayload.counts.expenses, 1);
  assert.equal(importPayload.counts.notes, 1);
  assert.equal(importPayload.counts.tables, 1);
  assert.equal(importPayload.counts.scheduleItems, 1);
  assert.equal(importPayload.counts.polls, 1);
  assert.equal(importPayload.counts.packingItems, 1);

  const restored = await (await fetch(`${base}/api/state`, { headers: adminHeaders })).json();
  assert.equal(restored.tripMeta.title, 'Nowa Nazwa Wyjazdu');
  assert.equal(restored.participants[0].blik, '600123456');
  assert.equal(restored.expenses[0].amount_grosz, 12050);
  assert.equal(restored.notes[0].pinned, true);
  assert.equal(restored.scheduleItems[0].map_url, '');
});
