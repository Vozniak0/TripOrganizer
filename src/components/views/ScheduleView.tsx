import { useMemo, useState } from 'react';
import { Pencil, Trash2, ExternalLink } from 'lucide-react';
import type { ScheduleItem } from '../../types';
import { apiRequest, formatDatePl, formatFullDayPl } from '../../lib/client';
import { Modal } from '../ui/Modal';

const SCHEDULE_CATEGORIES = ['Transport', 'Nocleg', 'Jedzenie', 'Atrakcja', 'Impreza', 'Inne'];

const CATEGORY_DOTS: Record<string, string> = {
  Transport: '#6ea8fe',
  Nocleg: '#b392f0',
  Jedzenie: '#e3b341',
  Atrakcja: '#c6f432',
  Impreza: '#d9786c',
  Inne: '#98a29e',
};

interface ScheduleViewProps {
  items: ScheduleItem[];
  defaultDate: string;
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function ScheduleView({ items, defaultDate, onRefresh, onToast }: ScheduleViewProps) {
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [form, setForm] = useState({
    day_date: defaultDate || new Date().toISOString().slice(0, 10),
    time_start: '12:00',
    time_end: '',
    title: '',
    location: '',
    category: 'Atrakcja',
    description: '',
    map_url: '',
  });

  const days = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) set.add(item.day_date);
    return Array.from(set).sort();
  }, [items]);

  const grouped = useMemo(() => {
    const activeDays = selectedDay === 'all' ? days : days.filter((d) => d === selectedDay);
    return activeDays.map((day) => ({
      day,
      items: items
        .filter((i) => i.day_date === day)
        .sort((a, b) => a.time_start.localeCompare(b.time_start)),
    }));
  }, [days, items, selectedDay]);

  function openNew() {
    setEditing(null);
    setForm({
      day_date:
        selectedDay !== 'all'
          ? selectedDay
          : days[0] || defaultDate || new Date().toISOString().slice(0, 10),
      time_start: '12:00',
      time_end: '',
      title: '',
      location: '',
      category: 'Atrakcja',
      description: '',
      map_url: '',
    });
    setModalOpen(true);
  }

  function openEdit(item: ScheduleItem) {
    setEditing(item);
    setForm({
      day_date: item.day_date,
      time_start: item.time_start,
      time_end: item.time_end,
      title: item.title,
      location: item.location,
      category: item.category,
      description: item.description,
      map_url: item.map_url,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/schedule/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onToast('Zaktualizowano punkt planu', 'success');
      } else {
        await apiRequest('/api/schedule', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onToast('Dodano do harmonogramu', 'success');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd zapisu', 'error');
    }
  }

  async function handleDelete(item: ScheduleItem) {
    try {
      await apiRequest(`/api/schedule/${item.id}`, { method: 'DELETE' });
      onToast('Usunięto z planu', 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Harmonogram
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Plan dnia z godzinami, adresami i linkami do map
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-11 w-full rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9 md:w-auto"
        >
          Dodaj punkt
        </button>
      </header>

      {days.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDay('all')}
            className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 md:min-h-8 ${
              selectedDay === 'all'
                ? 'border-line-strong bg-surface-raised text-fg-primary'
                : 'border-line bg-surface-card text-fg-muted hover:text-fg-primary'
            }`}
          >
            Wszystkie <span className="ml-1 font-mono tabular">{items.length}</span>
          </button>
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDay(d)}
              className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 tabular md:min-h-8 ${
                selectedDay === d
                  ? 'border-line-strong bg-surface-raised text-fg-primary'
                  : 'border-line bg-surface-card text-fg-muted hover:text-fg-primary'
              }`}
            >
              {formatDatePl(d)}
            </button>
          ))}
        </div>
      )}

      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center">
          <p className="text-sm text-fg-secondary">Plan wyjazdu jest pusty</p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 min-h-11 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary active:scale-[0.98] md:min-h-9"
          >
            Dodaj punkt
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(({ day, items: dayItems }) => (
            <section key={day} className="space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-medium capitalize text-fg-primary">
                  {formatFullDayPl(day)}
                </h2>
                <div className="h-px flex-1 bg-line" />
              </div>

              <div className="overflow-hidden rounded-xl border border-line bg-surface-card divide-y divide-line">
                {dayItems.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors duration-150 hover:bg-surface-raised/40 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:gap-6 min-w-0">
                      <div className="flex w-28 shrink-0 items-center justify-between font-mono text-xs text-fg-secondary tabular sm:block">
                        <span>
                          {ev.time_start}
                          {ev.time_end ? ` – ${ev.time_end}` : ''}
                        </span>
                        <span className="text-[11px] text-fg-muted sm:mt-1 sm:block">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-medium text-fg-primary">{ev.title}</h3>
                          <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: CATEGORY_DOTS[ev.category] || CATEGORY_DOTS.Inne }}
                            />
                            {ev.category}
                          </span>
                        </div>
                        {ev.description && (
                          <p className="text-[13px] leading-relaxed text-fg-secondary">{ev.description}</p>
                        )}
                        {(ev.location || ev.map_url) && (
                          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-fg-muted">
                            {ev.location && <span>{ev.location}</span>}
                            {ev.map_url && (
                              <a
                                href={ev.map_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-11 items-center gap-1 text-fg-secondary transition-colors duration-150 hover:text-fg-primary md:min-h-0"
                              >
                                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Mapa
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEdit(ev)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-page hover:text-fg-primary md:h-7 md:w-7"
                        aria-label="Edytuj"
                      >
                        <Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7"
                        aria-label="Usuń"
                      >
                        <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edytuj punkt planu' : 'Nowy punkt planu'}
      >
        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs text-fg-secondary">Data</label>
              <input
                type="date"
                required
                value={form.day_date}
                onChange={(e) => setForm({ ...form, day_date: e.target.value })}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-xs text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs text-fg-secondary">Start</label>
              <input
                type="time"
                required
                value={form.time_start}
                onChange={(e) => setForm({ ...form, time_start: e.target.value })}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-xs text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs text-fg-secondary">Koniec</label>
              <input
                type="time"
                value={form.time_end}
                onChange={(e) => setForm({ ...form, time_end: e.target.value })}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-xs text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Nazwa</label>
            <input
              type="text"
              required
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ognisko nad jeziorem"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Kategoria</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              >
                {SCHEDULE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Miejsce</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Marina Giżycko"
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Opis</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-line bg-surface-page px-3 py-2 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Link do mapy</label>
            <input
              type="text"
              value={form.map_url}
              onChange={(e) => setForm({ ...form, map_url: e.target.value })}
              placeholder="https://maps.google.com/..."
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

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
