const CLIENT_ID_KEY = 'wypad_device_client_id';

export function getClientId(): string {
  try {
    let existing = localStorage.getItem(CLIENT_ID_KEY);
    if (!existing) {
      const rand =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, '')
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
      existing = `dev_${rand}`;
      localStorage.setItem(CLIENT_ID_KEY, existing);
    }
    return existing;
  } catch {
    return 'dev_session_fallback';
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Client-Id', getClientId());
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  if (!res.ok) {
    let errMsg = `Błąd żądania (${res.status})`;
    try {
      const payload = await res.json();
      if (payload?.error) errMsg = payload.error;
    } catch {
      // ignore
    }
    throw new ApiError(errMsg, res.status);
  }
  return res.json() as Promise<T>;
}

export function formatPlnFromGrosz(grosz: number): string {
  const val = grosz / 100;
  return new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function formatPln(amount: number): string {
  return new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDatePl(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatFullDayPl(isoDate: string): string {
  if (!isoDate) return 'Brak daty';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatRelativeTime(isoTimestamp: string): string {
  const ts = new Date(isoTimestamp).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'przed chwilą';
  if (diffMin < 60) return `${diffMin} min temu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} godz. temu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'wczoraj';
  return `${diffDay} dni temu`;
}

export function getTripCountdown(startDate: string, endDate: string): {
  label: string;
  value: string;
  state: 'upcoming' | 'ongoing' | 'past' | 'unset';
} {
  if (!startDate) return { label: 'Termin', value: 'Do ustalenia', state: 'unset' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd);
  const end = endDate
    ? (() => {
        const [ey, em, ed] = endDate.split('-').map(Number);
        return new Date(ey, em - 1, ed);
      })()
    : start;

  const diffStart = Math.round((start.getTime() - today.getTime()) / 86400000);
  const diffEnd = Math.round((end.getTime() - today.getTime()) / 86400000);

  if (diffStart > 0) {
    const unit = diffStart === 1 ? 'dzień' : 'dni';
    return { label: 'Start za', value: `${diffStart} ${unit}`, state: 'upcoming' };
  }
  if (diffEnd >= 0) {
    return { label: 'Status', value: 'W trakcie', state: 'ongoing' };
  }
  return { label: 'Status', value: 'Zakończony', state: 'past' };
}

export function initials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function colorForName(name: string, participants: Array<{ name: string; color: string }>): string {
  const found = participants.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  if (found) return found.color;
  const palette = ['#c6f432', '#6ea8fe', '#b392f0', '#e3b341', '#56d4dd', '#f0883e', '#5fa77f'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
}
