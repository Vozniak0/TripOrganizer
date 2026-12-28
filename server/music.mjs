/**
 * Parses YouTube and Spotify URLs into safe, canonical embed metadata.
 * @param {string} rawUrl
 * @returns {{ platform: 'youtube' | 'spotify' | 'other' | 'none', embedUrl: string | null, normalizedUrl: string | null, externalId: string | null }}
 */
export function parseMusicUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { platform: 'none', embedUrl: null, normalizedUrl: null, externalId: null };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { platform: 'none', embedUrl: null, normalizedUrl: null, externalId: null };
  }

  // Handle spotify URI scheme e.g. spotify:track:4uLU6hMCjMI75M1A2tKUQC
  const spotifyUriMatch = trimmed.match(/^spotify:(track|album|playlist|episode):([A-Za-z0-9]{15,30})$/);
  if (spotifyUriMatch) {
    const [, kind, id] = spotifyUriMatch;
    return {
      platform: 'spotify',
      externalId: id,
      normalizedUrl: `https://open.spotify.com/${kind}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
    };
  }

  let parsed;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withProto);
  } catch {
    return { platform: 'other', embedUrl: null, normalizedUrl: null, externalId: null };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { platform: 'other', embedUrl: null, normalizedUrl: null, externalId: null };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId = parsed.searchParams.get('v');
    if (!videoId) {
      const pathMatch = parsed.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
      if (pathMatch) videoId = pathMatch[1];
    }
    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return {
        platform: 'youtube',
        externalId: videoId,
        normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
      };
    }
  }

  if (host === 'youtu.be') {
    const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (seg && /^[A-Za-z0-9_-]{11}$/.test(seg)) {
      return {
        platform: 'youtube',
        externalId: seg,
        normalizedUrl: `https://www.youtube.com/watch?v=${seg}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${seg}?rel=0&modestbranding=1`,
      };
    }
  }

  // Spotify
  if (host === 'open.spotify.com' || host === 'play.spotify.com') {
    const match = parsed.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(track|album|playlist|episode)\/([A-Za-z0-9]{15,30})/);
    if (match) {
      const [, kind, id] = match;
      return {
        platform: 'spotify',
        externalId: id,
        normalizedUrl: `https://open.spotify.com/${kind}/${id}`,
        embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
      };
    }
  }

  return {
    platform: 'other',
    embedUrl: null,
    normalizedUrl: parsed.toString(),
    externalId: null,
  };
}
