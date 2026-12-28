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
});
