import { useState } from 'react';
import { Pencil, Trash2, Copy } from 'lucide-react';
import type { Participant, PersonBalance } from '../../types';
import { apiRequest, formatPlnFromGrosz, initials } from '../../lib/client';
import { Modal } from '../ui/Modal';

const ROLE_OPTIONS = ['Organizator', 'Kierowca', 'DJ', 'Kucharz', 'Uczestnik'];
const COLOR_OPTIONS = ['#c6f432', '#6ea8fe', '#b392f0', '#e3b341', '#56d4dd', '#f0883e', '#5fa77f', '#d9786c'];

interface CrewViewProps {
  participants: Participant[];
  balances: PersonBalance[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function CrewView({ participants, balances, onRefresh, onToast }: CrewViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [form, setForm] = useState({ name: '', role: 'Uczestnik', color: '#c6f432', note: '', blik: '' });

  function openNew() {
    setEditing(null);
    setForm({
      name: '',
      role: 'Uczestnik',
      color: COLOR_OPTIONS[participants.length % COLOR_OPTIONS.length],
      note: '',
      blik: '',
    });
    setModalOpen(true);
  }

  function openEdit(p: Participant) {
    setEditing(p);
    setForm({ name: p.name, role: p.role, color: p.color, note: p.note, blik: p.blik || '' });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/participants/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onToast('Zaktualizowano uczestnika', 'success');
      } else {
        await apiRequest('/api/participants', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onToast(`Dodano: ${form.name}`, 'success');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd zapisu', 'error');
    }
  }

  async function handleDelete(p: Participant) {
    try {
      await apiRequest(`/api/participants/${p.id}`, { method: 'DELETE' });
      onToast(`Usunięto: ${p.name}`, 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania', 'error');
    }
  }

  async function copyBlik(name: string, blik: string) {
    try {
      await navigator.clipboard.writeText(blik);
      onToast(`Skopiowano BLIK (${name})`, 'success');
    } catch {
      onToast('Nie udało się skopiować numeru BLIK', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Ekipa
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Lista osób do szybkiego wyboru przy wydatkach, notatkach i tabelach
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-11 w-full rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9 md:w-auto"
        >
          Dodaj osobę
        </button>
      </header>

      {participants.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center">
          <p className="text-sm text-fg-secondary">Lista uczestników jest pusta</p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 min-h-11 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary md:min-h-9"
          >
            Dodaj pierwszą osobę
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {participants.map((p) => {
            const bal = balances.find((b) => b.name.toLowerCase() === p.name.toLowerCase());
            const net = bal ? bal.netGrosz : 0;
            return (
              <div
                key={p.id}
                className="group flex flex-col justify-between rounded-xl border border-line bg-surface-card p-5 transition-colors duration-150 hover:border-line-strong"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-medium text-surface-deep"
                        style={{ backgroundColor: p.color }}
                      >
                        {initials(p.name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-medium text-fg-primary">{p.name}</h3>
                        <p className="truncate text-xs text-fg-muted">{p.role}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity duration-150 sm:opacity-65 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-raised hover:text-fg-primary md:h-7 md:w-7"
                        aria-label="Edytuj"
                      >
                        <Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7"
                        aria-label="Usuń"
                      >
                        <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  {p.note && (
                    <p className="mt-3 text-[13px] leading-relaxed text-fg-secondary">{p.note}</p>
                  )}
                  {p.blik && (
                    <button
                      type="button"
                      onClick={() => copyBlik(p.name, p.blik!)}
                      className="mt-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line bg-surface-page px-3 font-mono text-xs text-fg-muted tabular transition-colors duration-150 hover:border-line-strong hover:text-fg-primary md:min-h-0 md:px-2 md:py-1"
                      title="Kliknij, aby skopiować numer BLIK"
                    >
                      <span>BLIK: {p.blik}</span>
                      <Copy className="h-3 w-3" strokeWidth={1.5} />
                    </button>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                  <span className="text-fg-muted">
                    {net > 0 ? 'Do zwrotu' : net < 0 ? 'Do oddania' : 'Rozliczony'}
                  </span>
                  <span
                    className={`font-mono font-medium tabular ${
                      net > 0 ? 'text-positive' : net < 0 ? 'text-negative' : 'text-fg-muted'
                    }`}
                  >
                    {net > 0 ? '+' : ''}
                    {formatPlnFromGrosz(net)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edytuj uczestnika' : 'Nowy uczestnik'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Imię lub ksywka</label>
            <input
              type="text"
              required
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Tomek"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Rola</label>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setForm({ ...form, role: r })}
                  className={`min-h-11 rounded-lg border px-3 text-sm transition-colors duration-150 md:min-h-8 md:text-xs ${
                    form.role === r
                      ? 'border-line-strong bg-surface-raised text-fg-primary'
                      : 'border-line bg-surface-page text-fg-secondary hover:text-fg-primary'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Kolor</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm({ ...form, color: c })}
                  className={`h-11 w-11 rounded-md transition-opacity duration-150 md:h-7 md:w-7 ${
                    form.color === c ? 'ring-2 ring-fg-primary ring-offset-2 ring-offset-surface-card' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Kolor ${c}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">BLIK / telefon do rozliczeń</label>
            <input
              type="tel"
              value={form.blik}
              onChange={(e) => setForm({ ...form, blik: e.target.value })}
              placeholder="600 123 456"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-sm text-fg-primary tabular outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Notatka</label>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Samochód, telefon lub uwaga"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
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
