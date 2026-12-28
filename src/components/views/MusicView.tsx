import { useMemo, useState } from 'react';
import {
  Play,
  SkipForward,
  ThumbsUp,
  ThumbsDown,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Trash2,
  RotateCcw,
  Search,
  Disc3,
} from 'lucide-react';
import type { Participant, Track } from '../../types';
import { apiRequest, formatRelativeTime } from '../../lib/client';
import { Modal } from '../ui/Modal';
import { PersonPicker } from '../ui/PersonPicker';

const MOOD_TAGS = ['Banger', 'Warm-up', 'Chill', 'Klasyk', 'Disco', 'Hip-Hop', 'Techno', 'Ognisko', 'Nocny'];

function detectPlatformHint(url: string): 'youtube' | 'spotify' | 'other' | null {
  const s = url.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('youtube.com') || s.includes('youtu.be')) return 'youtube';
  if (s.includes('spotify.com') || s.startsWith('spotify:')) return 'spotify';
  return 'other';
}

interface MusicViewProps {
  tracks: Track[];
  participants: Participant[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function MusicView({ tracks, participants, onRefresh, onToast }: MusicViewProps) {
  const [subTab, setSubTab] = useState<'queue' | 'history'>('queue');
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<'order' | 'votes'>('order');
  const [modalOpen, setModalOpen] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const [form, setForm] = useState({
    title: '',
    artist: '',
    url: '',
    added_by: '',
    tags: [] as string[],
    playNow: false,
  });

  const nowPlaying = tracks.find((t) => t.status === 'playing') || null;
  const queuedAll = useMemo(() => tracks.filter((t) => t.status === 'queued'), [tracks]);
  const historyAll = useMemo(() => tracks.filter((t) => t.status === 'history'), [tracks]);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = queuedAll.filter((t) => {
      if (tagFilter && !t.tags.includes(tagFilter)) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.added_by.toLowerCase().includes(q) ||
        t.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
    if (sortMode === 'votes') {
      list = [...list].sort((a, b) => b.votes - a.votes || a.position - b.position);
    }
    return list;
  }, [queuedAll, search, tagFilter, sortMode]);

  const platformHint = detectPlatformHint(form.url);
  const canDrag = sortMode === 'order' && !search.trim() && !tagFilter;

  function toggleTag(tag: string) {
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags.filter((t) => t !== tag) : [...prev.tags, tag],
    }));
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/tracks', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onToast(`Dodano: ${form.title}`, 'success');
      setForm({ title: '', artist: '', url: '', added_by: form.added_by, tags: [], playNow: false });
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd dodawania utworu', 'error');
    }
  }

  async function handleVote(trackId: number, direction: 1 | -1) {
    try {
      await apiRequest(`/api/tracks/${trackId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ direction }),
      });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd głosowania', 'error');
    }
  }

  async function handlePlayNow(trackId: number) {
    try {
      await apiRequest(`/api/tracks/${trackId}/play`, { method: 'POST' });
      onToast('Zmieniono aktywny utwór', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd odtwarzania', 'error');
    }
  }

  async function handleNext() {
    try {
      await apiRequest('/api/tracks/next', { method: 'POST' });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd przełączania utworu', 'error');
    }
  }

  async function handleRequeue(trackId: number) {
    try {
      await apiRequest(`/api/tracks/${trackId}/requeue`, { method: 'POST' });
      onToast('Przywrócono do kolejki', 'success');
      setSubTab('queue');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd', 'error');
    }
  }

  async function handleDelete(trackId: number) {
    try {
      await apiRequest(`/api/tracks/${trackId}`, { method: 'DELETE' });
      onToast('Usunięto utwór', 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania', 'error');
    }
  }

  async function saveOrder(newOrdered: Track[]) {
    try {
      await apiRequest('/api/tracks/reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds: newOrdered.map((t) => t.id) }),
      });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Nie udało się zmienić kolejności', 'error');
    }
  }

  function moveByIndex(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= queuedAll.length) return;
    const copy = [...queuedAll];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    saveOrder(copy);
  }

  function handleDrop(targetId: number) {
    if (dragId === null || dragId === targetId) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = queuedAll.findIndex((t) => t.id === dragId);
    const toIdx = queuedAll.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...queuedAll];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDragId(null);
    setDragOverId(null);
    saveOrder(copy);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Kolejka muzyczna
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Linki z YouTube i Spotify, głosowanie oraz zmiana kolejności na żywo
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNext}
            disabled={queuedAll.length === 0 && !nowPlaying}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-3.5 text-sm font-medium text-fg-primary shadow-inset-top transition-colors duration-150 hover:bg-surface-hover active:scale-[0.98] disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} />
            Następny
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="h-9 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98]"
          >
            Dodaj utwór
          </button>
        </div>
      </header>

      {/* Now Playing — primary visual moment */}
      <section className="rounded-2xl border border-line-strong bg-surface-card p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_420px] lg:items-center">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-xs text-fg-secondary">
              <div className="flex h-3.5 items-end gap-0.5">
                <span className="meter-bar meter-1 h-3.5 w-0.5 rounded-sm bg-accent" />
                <span className="meter-bar meter-2 h-3.5 w-0.5 rounded-sm bg-accent" />
                <span className="meter-bar meter-3 h-3.5 w-0.5 rounded-sm bg-accent" />
              </div>
              <span className="font-medium text-fg-primary">Teraz gra</span>
              {nowPlaying?.platform === 'youtube' && (
                <span className="text-fg-muted">· YouTube</span>
              )}
              {nowPlaying?.platform === 'spotify' && (
                <span className="text-fg-muted">· Spotify</span>
              )}
            </div>

            {nowPlaying ? (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-fg-primary sm:text-[28px]">
                    {nowPlaying.title}
                  </h2>
                  <p className="text-sm text-fg-secondary">
                    {nowPlaying.artist || 'Nieznany wykonawca'}
                    <span className="mx-2 text-fg-muted">·</span>
                    <span className="text-fg-muted">dodał(a) {nowPlaying.added_by}</span>
                  </p>
                </div>

                {nowPlaying.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {nowPlaying.tags.map((tg) => (
                      <span
                        key={tg}
                        className="rounded-md border border-line bg-surface-page px-2 py-0.5 text-xs text-fg-secondary"
                      >
                        {tg}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <div className="inline-flex h-8 items-center rounded-lg border border-line bg-surface-page p-0.5">
                    <button
                      type="button"
                      onClick={() => handleVote(nowPlaying.id, 1)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 ${
                        nowPlaying.myVote === 1
                          ? 'bg-accent text-surface-deep'
                          : 'text-fg-muted hover:text-fg-primary'
                      }`}
                      aria-label="Lubię to"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                    <span className="min-w-8 text-center font-mono text-xs font-medium text-fg-primary tabular">
                      {nowPlaying.votes}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleVote(nowPlaying.id, -1)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 ${
                        nowPlaying.myVote === -1
                          ? 'bg-negative text-white'
                          : 'text-fg-muted hover:text-fg-primary'
                      }`}
                      aria-label="Nie pasuje"
                    >
                      <ThumbsDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>

                  {nowPlaying.url && (
                    <a
                      href={nowPlaying.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-page px-3 text-xs text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Źródło
                    </a>
                  )}
                </div>
              </>
            ) : (
              <p className="py-4 text-sm text-fg-secondary">
                Brak aktywnego utworu. Dodaj pierwszy link z YouTube lub Spotify.
              </p>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-surface-deep">
            {nowPlaying?.embed_url && nowPlaying.platform === 'youtube' ? (
              <div className="aspect-video w-full">
                <iframe
                  key={nowPlaying.embed_url}
                  src={nowPlaying.embed_url}
                  title={nowPlaying.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : nowPlaying?.embed_url && nowPlaying.platform === 'spotify' ? (
              <iframe
                key={nowPlaying.embed_url}
                src={nowPlaying.embed_url}
                title={nowPlaying.title}
                className="h-40 w-full sm:h-60"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-2 p-6 text-center">
                <Disc3 className="h-8 w-8 text-fg-muted" strokeWidth={1.5} />
                <p className="text-xs text-fg-muted">
                  {nowPlaying
                    ? 'Brak osadzonego odtwarzacza dla tego linku'
                    : 'Dodaj link z YouTube lub Spotify'}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Tabs & controls */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-lg border border-line bg-surface-card p-1">
            <button
              type="button"
              onClick={() => setSubTab('queue')}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
                subTab === 'queue'
                  ? 'bg-surface-raised text-fg-primary shadow-inset-top'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              Kolejka <span className="ml-1 font-mono text-fg-muted tabular">{queuedAll.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors duration-150 ${
                subTab === 'history'
                  ? 'bg-surface-raised text-fg-primary shadow-inset-top'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              Historia <span className="ml-1 font-mono text-fg-muted tabular">{historyAll.length}</span>
            </button>
          </div>

          {subTab === 'queue' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" strokeWidth={1.5} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Szukaj"
                  className="h-9 w-full rounded-lg border border-line bg-surface-card pl-9 pr-3 text-xs text-fg-primary placeholder:text-fg-muted outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
                />
              </div>
              <div className="inline-flex rounded-lg border border-line bg-surface-card p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSortMode('order')}
                  className={`h-7 rounded-md px-2.5 transition-colors duration-150 ${
                    sortMode === 'order' ? 'bg-surface-raised text-fg-primary' : 'text-fg-muted hover:text-fg-primary'
                  }`}
                >
                  Kolejność
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode('votes')}
                  className={`h-7 rounded-md px-2.5 transition-colors duration-150 ${
                    sortMode === 'votes' ? 'bg-surface-raised text-fg-primary' : 'text-fg-muted hover:text-fg-primary'
                  }`}
                >
                  Głosy
                </button>
              </div>
            </div>
          )}
        </div>

        {subTab === 'queue' && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setTagFilter(null)}
              className={`h-7 shrink-0 rounded-md border px-2.5 text-xs transition-colors duration-150 ${
                tagFilter === null
                  ? 'border-line-strong bg-surface-raised text-fg-primary'
                  : 'border-line bg-transparent text-fg-muted hover:text-fg-primary'
              }`}
            >
              Wszystkie
            </button>
            {MOOD_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                className={`h-7 shrink-0 rounded-md border px-2.5 text-xs transition-colors duration-150 ${
                  tagFilter === tag
                    ? 'border-accent-line bg-accent-soft text-fg-primary'
                    : 'border-line bg-transparent text-fg-muted hover:text-fg-primary'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Queue list */}
      {subTab === 'queue' ? (
        filteredQueue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center text-sm text-fg-muted">
            Brak utworów spełniających filtr
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface-card divide-y divide-line">
            {filteredQueue.map((track, idx) => (
              <div
                key={track.id}
                draggable={canDrag}
                onDragStart={() => setDragId(track.id)}
                onDragOver={(e) => {
                  if (!canDrag) return;
                  e.preventDefault();
                  setDragOverId(track.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === track.id) setDragOverId(null);
                }}
                onDrop={() => canDrag && handleDrop(track.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                className={`group flex flex-col gap-3 px-4 py-3 transition-colors duration-150 sm:flex-row sm:items-center sm:justify-between ${
                  dragOverId === track.id
                    ? 'bg-accent-soft'
                    : 'hover:bg-surface-raised/50'
                } ${dragId === track.id ? 'opacity-50' : ''}`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {canDrag && (
                    <span
                      className="hidden cursor-grab text-fg-muted hover:text-fg-primary sm:inline-flex"
                      title="Przeciągnij, aby zmienić kolejność"
                    >
                      <GripVertical className="h-4 w-4" strokeWidth={1.5} />
                    </span>
                  )}
                  <span className="w-5 shrink-0 text-right font-mono text-xs text-fg-muted tabular">
                    {idx + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => handlePlayNow(track.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-page text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary"
                    title="Zagraj teraz"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-fg-primary">
                        {track.title}
                      </span>
                      {track.platform !== 'none' && track.platform !== 'other' && (
                        <span className="text-xs text-fg-muted">
                          {track.platform === 'youtube' ? 'YouTube' : 'Spotify'}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted">
                      <span className="truncate text-fg-secondary">{track.artist || '—'}</span>
                      <span>·</span>
                      <span>{track.added_by}</span>
                      {track.tags.map((tg) => (
                        <span key={tg} className="text-fg-muted">
                          · {tg}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pl-8 sm:justify-end sm:pl-0">
                  {canDrag && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveByIndex(idx, -1)}
                        disabled={idx === 0}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-surface-page hover:text-fg-primary disabled:opacity-25 sm:h-7 sm:w-7 sm:rounded-md"
                        aria-label="W górę"
                      >
                        <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveByIndex(idx, 1)}
                        disabled={idx === queuedAll.length - 1}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-surface-page hover:text-fg-primary disabled:opacity-25 sm:h-7 sm:w-7 sm:rounded-md"
                        aria-label="W dół"
                      >
                        <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  )}

                  <div className="inline-flex h-10 items-center rounded-lg border border-line bg-surface-page p-0.5 sm:h-8">
                    <button
                      type="button"
                      onClick={() => handleVote(track.id, 1)}
                      className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors duration-150 sm:h-7 sm:w-7 ${
                        track.myVote === 1
                          ? 'bg-accent text-surface-deep'
                          : 'text-fg-muted hover:text-fg-primary'
                      }`}
                      aria-label="Głos w górę"
                    >
                      <ThumbsUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} />
                    </button>
                    <span
                      className={`min-w-7 text-center font-mono text-xs font-medium tabular ${
                        track.votes > 0
                          ? 'text-fg-primary'
                          : track.votes < 0
                            ? 'text-negative'
                            : 'text-fg-muted'
                      }`}
                    >
                      {track.votes}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleVote(track.id, -1)}
                      className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors duration-150 sm:h-7 sm:w-7 ${
                        track.myVote === -1
                          ? 'bg-negative text-white'
                          : 'text-fg-muted hover:text-fg-primary'
                      }`}
                      aria-label="Głos w dół"
                    >
                      <ThumbsDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {track.url && (
                      <a
                        href={track.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-surface-page hover:text-fg-primary sm:h-7 sm:w-7 sm:rounded-md"
                        aria-label="Otwórz link"
                      >
                        <ExternalLink className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(track.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative sm:h-7 sm:w-7 sm:rounded-md"
                      aria-label="Usuń utwór"
                    >
                      <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : historyAll.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center text-sm text-fg-muted">
          Historia zagranych utworów jest pusta
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface-card divide-y divide-line">
          {historyAll.map((track) => (
            <div
              key={track.id}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-raised/50"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-fg-primary">{track.title}</div>
                <div className="mt-0.5 text-xs text-fg-muted">
                  {track.artist || '—'} · {track.added_by}
                  {track.played_at && ` · ${formatRelativeTime(track.played_at)}`}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRequeue(track.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-page px-3 text-xs text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Do kolejki
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(track.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative"
                  aria-label="Usuń"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Dodaj utwór"
        subtitle="Link z YouTube lub Spotify uruchomi odtwarzacz bezpośrednio na stronie"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Tytuł</label>
              <input
                type="text"
                required
                autoFocus
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Strobe"
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Wykonawca</label>
              <input
                type="text"
                value={form.artist}
                onChange={(e) => setForm({ ...form, artist: e.target.value })}
                placeholder="deadmau5"
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs text-fg-secondary">Link YouTube lub Spotify</label>
              {platformHint === 'youtube' && (
                <span className="text-xs text-positive">YouTube</span>
              )}
              {platformHint === 'spotify' && (
                <span className="text-xs text-positive">Spotify</span>
              )}
            </div>
            <input
              type="text"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://..."
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <PersonPicker
            label="Kto dodaje"
            value={form.added_by}
            onChange={(val) => setForm({ ...form, added_by: val })}
            participants={participants}
            placeholder="Imię"
          />

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Tagi klimatu</label>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_TAGS.map((tag) => {
                const active = form.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`h-7 rounded-md border px-2.5 text-xs transition-colors duration-150 ${
                      active
                        ? 'border-accent-line bg-accent-soft text-fg-primary'
                        : 'border-line bg-surface-page text-fg-muted hover:text-fg-primary'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-secondary">
            <input
              type="checkbox"
              checked={form.playNow}
              onChange={(e) => setForm({ ...form, playNow: e.target.checked })}
              className="h-4 w-4 rounded border-line bg-surface-page accent-[#b2e62e]"
            />
            Włącz od razu jako Teraz gra
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-9 rounded-lg border border-line bg-surface-raised px-4 text-sm text-fg-secondary hover:text-fg-primary"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep hover:bg-white"
            >
              Dodaj
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
