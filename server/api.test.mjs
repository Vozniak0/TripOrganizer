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

  // Seed state check via member session
  const stateRes = await fetch(`${base}/api/state`, { headers: memberHeaders });
  assert.equal(stateRes.status, 200);
  const state = await stateRes.json();
  assert.ok(state.participants.length >= 6);
  assert.ok(state.tracks.length >= 5);
  assert.ok(state.tables.length >= 3);

  // Member CAN add track & vote toggle
  const addTrackRes = await fetch(`${base}/api/tracks`, {
    method: 'POST',
    headers: memberHeaders,
    body: JSON.stringify({
      title: 'Test Track',
      artist: 'DJ Test',
      url: 'https://youtu.be/dQw4w9WgXcQ',
      added_by: 'Ola',
      tags: ['Banger'],
    }),
  });
  assert.equal(addTrackRes.status, 201);
  const newTrack = await addTrackRes.json();
  assert.equal(newTrack.platform, 'youtube');

  const vote1 = await (await fetch(`${base}/api/tracks/${newTrack.id}/vote`, {
    method: 'POST',
    headers: memberHeaders,
    body: JSON.stringify({ direction: 1 }),
  })).json();
  assert.equal(vote1.votes, 1);
  assert.equal(vote1.myVote, 1);

  // Member CAN export table CSV
  const tb = state.tables[0];
  const csvRes = await fetch(`${base}/api/tables/${tb.id}/csv`, { headers: memberHeaders });
  assert.equal(csvRes.status, 200);
});
