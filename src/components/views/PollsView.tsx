import { useState } from 'react';
import { Trash2, Lock, Unlock, Check, X } from 'lucide-react';
import type { Participant, Poll } from '../../types';
import { apiRequest } from '../../lib/client';
import { Modal } from '../ui/Modal';
import { LedBar } from '../ui/LedBar';
import { PersonPicker } from '../ui/PersonPicker';

interface PollsViewProps {
  polls: Poll[];
  participants: Participant[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function PollsView({ polls, participants, onRefresh, onToast }: PollsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [multiple, setMultiple] = useState(false);
  const [createdBy, setCreatedBy] = useState('');

  function openNew() {
    setQuestion('');
    setOptions(['', '', '']);
    setMultiple(false);
    setCreatedBy('');
    setModalOpen(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (cleanOpts.length < 2) {
      onToast('Dodaj co najmniej 2 opcje', 'error');
      return;
    }
    try {
      await apiRequest('/api/polls', {
        method: 'POST',
        body: JSON.stringify({ question, options: cleanOpts, multiple, created_by: createdBy }),
      });
      setModalOpen(false);
      onToast('Utworzono ankietę', 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd tworzenia ankiety', 'error');
    }
  }

  async function handleVote(pollId: number, optionId: string) {
    try {
      await apiRequest(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Nie udało się zagłosować', 'error');
    }
  }

  async function toggleClosed(poll: Poll) {
    try {
      await apiRequest(`/api/polls/${poll.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ closed: !poll.closed }),
      });
      onToast(poll.closed ? 'Otwarto ankietę' : 'Zamknięto ankietę', 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd', 'error');
    }
  }

  async function handleDelete(pollId: number) {
    try {
      await apiRequest(`/api/polls/${pollId}`, { method: 'DELETE' });
      onToast('Usunięto ankietę', 'info');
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
            Ankiety
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Głosowania na decyzje wyjazdowe z jednym głosem na urządzenie
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-11 w-full rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9 md:w-auto"
        >
          Nowa ankieta
        </button>
      </header>

      {polls.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center">
          <p className="text-sm text-fg-secondary">Brak ankiet</p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 min-h-11 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary active:scale-[0.98] md:min-h-9"
          >
            Nowa ankieta
          </button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {polls.map((poll) => {
            const maxVotes = Math.max(0, ...poll.options.map((o) => poll.counts[o.id] || 0));
            return (
              <div
                key={poll.id}
                className="flex flex-col justify-between rounded-xl border border-line bg-surface-card p-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-fg-muted">
                        <span className={poll.closed ? 'text-fg-muted' : 'text-accent'}>
                          {poll.closed ? 'Zamknięta' : 'Aktywna'}
                        </span>
                        <span>·</span>
                        <span>{poll.multiple ? 'Wielokrotny wybór' : 'Jeden wybór'}</span>
                      </div>
                      <h3 className="text-base font-medium leading-snug text-fg-primary">
                        {poll.question}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => toggleClosed(poll)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-raised hover:text-fg-primary md:h-7 md:w-7"
                        title={poll.closed ? 'Otwórz' : 'Zamknij'}
                        aria-label={poll.closed ? 'Otwórz ankietę' : 'Zamknij ankietę'}
                      >
                        {poll.closed ? (
                          <Unlock className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                        ) : (
                          <Lock className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(poll.id)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7"
                        title="Usuń"
                        aria-label="Usuń ankietę"
                      >
                        <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {poll.options.map((opt) => {
                      const count = poll.counts[opt.id] || 0;
                      const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                      const voted = poll.myVotes.includes(opt.id);
                      const isLeader = maxVotes > 0 && count === maxVotes;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={poll.closed}
                          onClick={() => handleVote(poll.id, opt.id)}
                          className={`relative min-h-11 w-full space-y-2 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ${
                            voted
                              ? 'border-accent-line bg-surface-page'
                              : 'border-line bg-surface-page hover:border-line-strong'
                          } disabled:cursor-default`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors duration-150 ${
                                  voted
                                    ? 'border-accent bg-accent text-surface-deep'
                                    : 'border-line-strong'
                                }`}
                              >
                                {voted && <Check className="h-3 w-3" strokeWidth={2} />}
                              </span>
                              <span
                                className={`truncate text-sm ${
                                  voted || isLeader ? 'font-medium text-fg-primary' : 'text-fg-secondary'
                                }`}
                              >
                                {opt.label}
                              </span>
                            </div>
                            <div className="shrink-0 font-mono text-xs tabular text-fg-muted">
                              <span className={isLeader ? 'text-fg-primary' : ''}>{pct}%</span>
                              <span className="ml-1.5">({count})</span>
                            </div>
                          </div>
                          <LedBar pct={pct} active={isLeader} label={`Wynik opcji ${opt.label}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-fg-muted">
                  <span>{poll.created_by || 'Ekipa'}</span>
                  <span className="font-mono tabular">
                    {poll.totalVotes} głosów · {poll.uniqueVoters} osób
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nowa ankieta">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Pytanie</label>
            <input
              type="text"
              required
              autoFocus
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Gdzie idziemy na kolację"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-fg-secondary">Opcje</label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Opcja ${idx + 1}`}
                  className="h-9 flex-1 rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-negative-soft hover:text-negative md:h-9 md:w-9"
                    aria-label="Usuń opcję"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="inline-flex min-h-11 items-center text-sm text-fg-secondary transition-colors duration-150 hover:text-fg-primary md:min-h-0 md:text-xs"
            >
              Dodaj kolejną opcję
            </button>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg-secondary md:min-h-0 md:gap-2 md:text-xs">
            <input
              type="checkbox"
              checked={multiple}
              onChange={(e) => setMultiple(e.target.checked)}
              className="h-4 w-4 rounded border-line bg-surface-page accent-[#c6f432]"
            />
            Wielokrotny wybór
          </label>

          <PersonPicker
            label="Autor"
            value={createdBy}
            onChange={setCreatedBy}
            participants={participants}
          />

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
              Opublikuj
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
