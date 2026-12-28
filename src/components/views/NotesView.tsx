import { useMemo, useState } from 'react';
import { Pin, Search, Trash2, Pencil, Copy, Check } from 'lucide-react';
import type { Note, NoteColor, Participant } from '../../types';
import { apiRequest, formatRelativeTime } from '../../lib/client';
import { Modal } from '../ui/Modal';
import { PersonPicker } from '../ui/PersonPicker';

const NOTE_COLORS: Record<NoteColor, { label: string; dot: string; strip: string }> = {
  neutral: { label: 'Grafit', dot: '#98a29e', strip: 'transparent' },
  lime: { label: 'Limonka', dot: '#c6f432', strip: '#c6f432' },
  sky: { label: 'Błękit', dot: '#6ea8fe', strip: '#6ea8fe' },
  amber: { label: 'Bursztyn', dot: '#e3b341', strip: '#e3b341' },
  violet: { label: 'Fiolet', dot: '#b392f0', strip: '#b392f0' },
  rose: { label: 'Róż', dot: '#d9786c', strip: '#d9786c' },
};

const COLOR_KEYS = Object.keys(NOTE_COLORS) as NoteColor[];

interface NotesViewProps {
  notes: Note[];
  participants: Participant[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function NotesView({ notes, participants, onRefresh, onToast }: NotesViewProps) {
  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState<NoteColor | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [form, setForm] = useState({
    title: '',
    content: '',
    color: 'neutral' as NoteColor,
    pinned: false,
    author: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (colorFilter !== 'all' && n.color !== colorFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.author.toLowerCase().includes(q)
      );
    });
  }, [notes, search, colorFilter]);

  const pinnedNotes = filtered.filter((n) => n.pinned);
  const regularNotes = filtered.filter((n) => !n.pinned);

  function openNew() {
    setEditing(null);
    setForm({ title: '', content: '', color: 'lime', pinned: false, author: '' });
    setModalOpen(true);
  }

  function openEdit(note: Note) {
    setEditing(note);
    setForm({
      title: note.title,
      content: note.content,
      color: (NOTE_COLORS[note.color] ? note.color : 'neutral') as NoteColor,
      pinned: note.pinned,
      author: note.author,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/notes/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onToast('Zapisano notatkę', 'success');
      } else {
        await apiRequest('/api/notes', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onToast('Dodano notatkę', 'success');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd zapisu notatki', 'error');
    }
  }

  async function togglePin(note: Note) {
    try {
      await apiRequest(`/api/notes/${note.id}`, {
        method: 'PUT',
        body: JSON.stringify({ pinned: !note.pinned }),
      });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd przypinania', 'error');
    }
  }

  async function handleDelete(note: Note) {
    try {
      await apiRequest(`/api/notes/${note.id}`, { method: 'DELETE' });
      onToast('Usunięto notatkę', 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania', 'error');
    }
  }

  async function copyNote(note: Note) {
    const text = note.content ? `${note.title}\n${note.content}` : note.title;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(note.id);
      setTimeout(() => setCopiedId((curr) => (curr === note.id ? null : curr)), 1600);
      onToast('Skopiowano notatkę', 'success');
    } catch {
      onToast('Nie udało się skopiować notatki', 'error');
    }
  }

  function renderCard(note: Note) {
    const theme = NOTE_COLORS[note.color] || NOTE_COLORS.neutral;
    return (
      <article
        key={note.id}
        className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-line bg-surface-card p-5 transition-colors duration-150 hover:border-line-strong"
      >
        {theme.strip !== 'transparent' && (
          <span
            className="absolute inset-x-0 top-0 h-0.5 opacity-80"
            style={{ backgroundColor: theme.strip }}
          />
        )}
        <div>
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <h3
              onClick={() => openEdit(note)}
              className="min-w-0 cursor-pointer text-base font-medium leading-snug text-fg-primary transition-colors duration-150 hover:text-white"
            >
              {note.title}
            </h3>
            <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-0.5">
              <button
                type="button"
                onClick={() => copyNote(note)}
                className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-raised hover:text-fg-primary md:h-7 md:w-7"
                title="Kopiuj treść"
                aria-label="Kopiuj notatkę"
              >
                {copiedId === note.id ? (
                  <Check className="h-4 w-4 text-positive md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                ) : (
                  <Copy className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                )}
              </button>
              <button
                type="button"
                onClick={() => togglePin(note)}
                className={`flex h-11 w-11 items-center justify-center rounded-md transition-colors duration-150 md:h-7 md:w-7 ${
                  note.pinned
                    ? 'text-accent'
                    : 'text-fg-muted hover:bg-surface-raised hover:text-fg-primary'
                }`}
                title={note.pinned ? 'Odepnij' : 'Przypnij'}
                aria-label={note.pinned ? 'Odepnij' : 'Przypnij'}
              >
                <Pin className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => openEdit(note)}
                className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-raised hover:text-fg-primary md:h-7 md:w-7"
                title="Edytuj"
                aria-label="Edytuj"
              >
                <Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(note)}
                className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7"
                title="Usuń"
                aria-label="Usuń"
              >
                <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <p
            onClick={() => openEdit(note)}
            className="line-clamp-4 cursor-pointer whitespace-pre-wrap text-[13px] leading-relaxed text-fg-secondary sm:line-clamp-none"
          >
            {note.content || 'Brak treści'}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-fg-muted">
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.dot }} />
            <span>{note.author || 'Ekipa'}</span>
          </span>
          <span className="font-mono tabular">{formatRelativeTime(note.updated_at)}</span>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Notatki
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Kody do bramki, Wi-Fi, godziny wyjazdu, alergie i szybkie zapiski
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-11 w-full rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9 md:w-auto"
        >
          Nowa notatka
        </button>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" strokeWidth={1.5} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj"
            className="min-h-11 w-full rounded-lg border border-line bg-surface-card pl-9 pr-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-9 md:text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColorFilter('all')}
            className={`min-h-11 shrink-0 rounded-md border px-3 text-xs transition-colors duration-150 md:min-h-7 md:px-2.5 ${
              colorFilter === 'all'
                ? 'border-line-strong bg-surface-raised text-fg-primary'
                : 'border-line text-fg-muted hover:text-fg-primary'
            }`}
          >
            Wszystkie
          </button>
          {COLOR_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setColorFilter(colorFilter === key ? 'all' : key)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs transition-colors duration-150 md:min-h-7 md:px-2.5 ${
                colorFilter === key
                  ? 'border-line-strong bg-surface-raised text-fg-primary'
                  : 'border-line text-fg-muted hover:text-fg-primary'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: NOTE_COLORS[key].dot }} />
              {NOTE_COLORS[key].label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center">
          <p className="text-sm text-fg-secondary">Brak notatek spełniających filtr</p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 min-h-11 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary active:scale-[0.98] md:min-h-9"
          >
            Nowa notatka
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {pinnedNotes.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-medium text-fg-muted">
                Przypięte <span className="ml-1 font-mono tabular">{pinnedNotes.length}</span>
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {pinnedNotes.map(renderCard)}
              </div>
            </section>
          )}

          {regularNotes.length > 0 && (
            <section className="space-y-3">
              {pinnedNotes.length > 0 && (
                <h2 className="text-xs font-medium text-fg-muted">
                  Pozostałe <span className="ml-1 font-mono tabular">{regularNotes.length}</span>
                </h2>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {regularNotes.map(renderCard)}
              </div>
            </section>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edytuj notatkę' : 'Nowa notatka'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Tytuł</label>
            <input
              type="text"
              required
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Kod do bramki"
              className="min-h-11 w-full rounded-lg border border-line bg-surface-page px-3 text-base text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-9 md:text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Treść</label>
            <textarea
              rows={5}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Najważniejsze informacje"
              className="w-full rounded-lg border border-line bg-surface-page px-3 py-2 text-sm leading-relaxed text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Kolor paska</label>
            <div className="flex flex-wrap gap-2 sm:gap-1.5">
              {COLOR_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setForm({ ...form, color: key })}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs transition-colors duration-150 md:min-h-8 md:px-2.5 ${
                    form.color === key
                      ? 'border-line-strong bg-surface-raised text-fg-primary'
                      : 'border-line bg-surface-page text-fg-muted hover:text-fg-primary'
                  }`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full md:h-2 md:w-2" style={{ backgroundColor: NOTE_COLORS[key].dot }} />
                  <span className="whitespace-nowrap">{NOTE_COLORS[key].label}</span>
                </button>
              ))}
            </div>
          </div>

          <PersonPicker
            label="Autor"
            value={form.author}
            onChange={(val) => setForm({ ...form, author: val })}
            participants={participants}
          />

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg-secondary md:min-h-0 md:gap-2 md:text-xs">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              className="h-4 w-4 rounded border-line bg-surface-page accent-[#c6f432]"
            />
            Przypnij notatkę na górze
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-11 flex-1 rounded-lg border border-line bg-surface-raised px-4 text-sm text-fg-secondary hover:text-fg-primary md:min-h-9 md:flex-none"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="min-h-11 flex-1 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep hover:bg-white md:min-h-9 md:flex-none"
            >
              {editing ? 'Zapisz' : 'Dodaj'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
