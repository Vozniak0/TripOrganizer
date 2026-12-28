import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMusicUrl } from './music.mjs';

test('parses YouTube standard watch URL', () => {
  const res = parseMusicUrl('https://www.youtube.com/watch?v=dX3k_QDnzHE&list=PL123');
  assert.equal(res.platform, 'youtube');
  assert.equal(res.externalId, 'dX3k_QDnzHE');
  assert.equal(res.embedUrl, 'https://www.youtube-nocookie.com/embed/dX3k_QDnzHE?rel=0&modestbranding=1');
});

test('parses youtu.be short URL and music.youtube.com', () => {
  const shortRes = parseMusicUrl('https://youtu.be/4NRXx6U8ABQ?si=abc');
  assert.equal(shortRes.platform, 'youtube');
  assert.equal(shortRes.externalId, '4NRXx6U8ABQ');

  const musicRes = parseMusicUrl('https://music.youtube.com/watch?v=bpOSxM0rNPM');
  assert.equal(musicRes.platform, 'youtube');
  assert.equal(musicRes.externalId, 'bpOSxM0rNPM');
});

test('parses Spotify track URL with intl prefix and spotify URI', () => {
  const webRes = parseMusicUrl('https://open.spotify.com/intl-pl/track/6rqhFgbbKwnb9MLmUQDhG6?si=99');
  assert.equal(webRes.platform, 'spotify');
  assert.equal(webRes.externalId, '6rqhFgbbKwnb9MLmUQDhG6');
  assert.equal(webRes.embedUrl, 'https://open.spotify.com/embed/track/6rqhFgbbKwnb9MLmUQDhG6?utm_source=generator&theme=0');

  const uriRes = parseMusicUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(uriRes.platform, 'spotify');
  assert.equal(uriRes.embedUrl, 'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M?utm_source=generator&theme=0');
});

test('rejects dangerous javascript: URLs and handles empty input', () => {
  assert.equal(parseMusicUrl('').platform, 'none');
  const bad = parseMusicUrl('javascript:alert(1)');
  assert.equal(bad.embedUrl, null);
});
