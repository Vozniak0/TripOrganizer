import { useMemo, useState } from 'react';
import { Pencil, Trash2, Check, Search, Undo2, Copy, Download } from 'lucide-react';
import type { Expense, ExpenseAuditItem, Participant, SettlementMark, SettlementSummary, Transfer } from '../../types';
import { apiRequest, formatDatePl, formatPlnFromGrosz, formatRelativeTime, initials, colorForName } from '../../lib/client';
import { Modal } from '../ui/Modal';
import { LedBar } from '../ui/LedBar';
import { PersonPicker } from '../ui/PersonPicker';

const EXPENSE_CATEGORIES = ['Nocleg', 'Jedzenie', 'Transport', 'Napoje', 'Atrakcje', 'Zakupy', 'Inne'];

interface ExpensesViewProps {
  expenses: Expense[];
  expenseAudit: ExpenseAuditItem[];
  settlementMarks: SettlementMark[];
  settlementSummary: SettlementSummary;
  participants: Participant[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function ExpensesView({
  expenses,
  expenseAudit,
  settlementMarks,
  settlementSummary,
  participants,
  onRefresh,
  onToast,
}: ExpensesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Wszystkie');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [customPerson, setCustomPerson] = useState('');

  const [form, setForm] = useState({
    title: '',
    amount: '',
    category: 'Jedzenie',
    date: new Date().toISOString().slice(0, 10),
    paid_by: '',
    participants: [] as string[],
    note: '',
  });

  const allKnownNames = useMemo(() => {
    const set = new Set<string>();
    for (const p of participants) set.add(p.name);
    for (const e of expenses) {
      set.add(e.paid_by);
      for (const n of e.participants) set.add(n);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl-PL'));
  }, [participants, expenses]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'Wszystkie' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.paid_by.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.note.toLowerCase().includes(q)
      );
    });
  }, [expenses, search, categoryFilter]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount_grosz);
    }
    return Array.from(map.entries())
      .map(([category, amountGrosz]) => ({ category, amountGrosz }))
      .sort((a, b) => b.amountGrosz - a.amountGrosz);
  }, [expenses]);

  const avgPerPersonGrosz =
    settlementSummary.balances.length > 0
      ? Math.round(settlementSummary.totalGrosz / settlementSummary.balances.length)
      : 0;

  function openNew() {
    setEditing(null);
    setCustomPerson('');
    setForm({
      title: '',
      amount: '',
      category: 'Jedzenie',
      date: new Date().toISOString().slice(0, 10),
      paid_by: '',
      participants: participants.map((p) => p.name),
      note: '',
    });
    setModalOpen(true);
  }

  function openEdit(e: Expense) {
    setEditing(e);
    setCustomPerson('');
    setForm({
      title: e.title,
      amount: (e.amount_grosz / 100).toFixed(2).replace('.', ','),
      category: e.category,
      date: e.date,
      paid_by: e.paid_by,
      participants: e.participants,
      note: e.note,
    });
    setModalOpen(true);
  }

  function toggleSplitPerson(name: string) {
    setForm((prev) => ({
      ...prev,
      participants: prev.participants.includes(name)
        ? prev.participants.filter((n) => n !== name)
        : [...prev.participants, name],
    }));
  }

  function addCustomSplitPerson() {
    const name = customPerson.trim();
    if (!name) return;
    setForm((prev) => ({
      ...prev,
      participants: prev.participants.includes(name)
        ? prev.participants
        : [...prev.participants, name],
    }));
    setCustomPerson('');
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const finalParticipants =
      form.participants.length > 0 ? form.participants : form.paid_by ? [form.paid_by] : [];
    try {
      if (editing) {
        await apiRequest(`/api/expenses/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...form, participants: finalParticipants }),
        });
        onToast('Zaktualizowano wydatek', 'success');
      } else {
        await apiRequest('/api/expenses', {
          method: 'POST',
          body: JSON.stringify({ ...form, participants: finalParticipants }),
        });
        onToast(`Dodano wydatek: ${form.title}`, 'success');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd zapisu wydatku', 'error');
    }
  }

  async function handleDelete(exp: Expense) {
    try {
      await apiRequest(`/api/expenses/${exp.id}`, { method: 'DELETE' });
      onToast(`Usunięto: ${exp.title}`, 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania', 'error');
    }
  }

  async function markSettled(tr: Transfer) {
    try {
      await apiRequest('/api/settlements', {
        method: 'POST',
        body: JSON.stringify({
          from_name: tr.fromName,
          to_name: tr.toName,
          amount_grosz: tr.amountGrosz,
          note: 'Oznaczone jako rozliczone',
        }),
      });
      onToast(`Rozliczono: ${tr.fromName} → ${tr.toName}`, 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd rozliczenia', 'error');
    }
  }

  async function undoSettlement(markId: number) {
    try {
      await apiRequest(`/api/settlements/${markId}`, { method: 'DELETE' });
      onToast('Cofnięto rozliczenie', 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd cofania', 'error');
    }
  }

  async function copySettlementSummary() {
    const lines = [
      `Rozliczenie wydatków (suma: ${formatPlnFromGrosz(settlementSummary.totalGrosz)})`,
      '',
    ];
    if (settlementSummary.transfers.length === 0) {
      lines.push('Wszyscy są rozliczeni na zero.');
    } else {
      for (const tr of settlementSummary.transfers) {
        const recipient = participants.find(
          (p) => p.name.toLowerCase() === tr.toName.toLowerCase(),
        );
        const blikNote = recipient?.blik ? ` (BLIK: ${recipient.blik})` : '';
        lines.push(`• ${tr.fromName} → ${tr.toName}: ${formatPlnFromGrosz(tr.amountGrosz)}${blikNote}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onToast('Skopiowano podsumowanie do schowka', 'success');
    } catch {
      onToast('Nie udało się skopiować podsumowania', 'error');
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

  const splitChoices = Array.from(
    new Set([
      ...allKnownNames,
      ...form.participants,
      ...(form.paid_by.trim() ? [form.paid_by.trim()] : []),
    ]),
  );

  const parsedPreviewAmount = Number(form.amount.replace(',', '.').replace(/\s+/g, ''));
  const previewPerPersonGrosz =
    Number.isFinite(parsedPreviewAmount) && parsedPreviewAmount > 0 && form.participants.length > 0
      ? Math.round((parsedPreviewAmount * 100) / form.participants.length)
      : null;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Wydatki
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Rozliczenia w PLN z równym podziałem i minimalną liczbą przelewów
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <a
            href="/api/expenses/csv"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-raised px-3 text-sm font-medium text-fg-primary shadow-inset-top transition-colors duration-150 hover:bg-surface-hover md:min-h-9"
          >
            <Download className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} aria-hidden="true" />
            CSV
          </a>
          <button
            type="button"
            onClick={openNew}
            className="min-h-11 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9"
          >
            Dodaj wydatek
          </button>
        </div>
      </header>

      {/* Summary numbers — 1 column on phones (<768px) */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
        <div className="rounded-xl border border-line bg-surface-card p-4 md:p-5">
          <div className="text-xs text-fg-muted">Suma wydatków</div>
          <div className="mt-2.5 font-mono text-[26px] font-medium leading-none text-fg-primary tabular md:mt-3 md:text-[28px]">
            {formatPlnFromGrosz(settlementSummary.totalGrosz)}
          </div>
          <div className="mt-2 text-xs text-fg-muted tabular md:mt-2.5">{expenses.length} wpisów</div>
        </div>
        <div className="rounded-xl border border-line bg-surface-card p-4 md:p-5">
          <div className="text-xs text-fg-muted">Średnio na osobę</div>
          <div className="mt-2.5 truncate font-mono text-[22px] font-medium leading-none text-fg-primary tabular md:mt-3 md:text-[28px]">
            {formatPlnFromGrosz(avgPerPersonGrosz)}
          </div>
          <div className="mt-2 text-xs text-fg-muted tabular md:mt-2.5">
            {settlementSummary.balances.length} osób
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface-card p-4 md:p-5">
          <div className="text-xs text-fg-muted">Otwarte przelewy</div>
          <div className="mt-2.5 font-mono text-[22px] font-medium leading-none text-fg-primary tabular md:mt-3 md:text-[28px]">
            {settlementSummary.transfers.length}
          </div>
          <div className="mt-2 text-xs text-fg-muted tabular md:mt-2.5">
            {settlementMarks.length} rozliczonych
          </div>
        </div>
      </section>

      {/* Settlements + Balances / Categories */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-line bg-surface-card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-medium text-fg-primary">Kto komu ile</h2>
            <button
              type="button"
              onClick={copySettlementSummary}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-page px-3 text-xs text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary sm:min-h-8 sm:w-auto sm:px-2.5"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
              Kopiuj podsumowanie
            </button>
          </div>
          {expenses.length === 0 ? (
            <p className="text-sm text-fg-muted">Dodaj pierwszy wydatek, aby zobaczyć rozliczenia</p>
          ) : settlementSummary.transfers.length === 0 ? (
            <p className="text-sm text-positive">Wszyscy są rozliczeni na zero</p>
          ) : (
            <div className="divide-y divide-line">
              {settlementSummary.transfers.map((tr, i) => {
                const recipient = participants.find(
                  (p) => p.name.toLowerCase() === tr.toName.toLowerCase(),
                );
                return (
                <div
                  key={`${tr.fromName}-${tr.toName}-${i}`}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-medium text-surface-deep"
                      style={{ backgroundColor: colorForName(tr.fromName, participants) }}
                    >
                      {initials(tr.fromName).slice(0, 1)}
                    </span>
                    <span className="font-medium text-fg-primary">{tr.fromName}</span>
                    <span className="text-fg-muted">→</span>
                    <span className="text-fg-primary">{tr.toName}</span>
                    {recipient?.blik && (
                      <button
                        type="button"
                        onClick={() => copyBlik(recipient.name, recipient.blik!)}
                        className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line bg-surface-page px-3 font-mono text-xs text-fg-muted tabular transition-colors duration-150 hover:border-line-strong hover:text-fg-primary md:min-h-0 md:px-2 md:py-0.5 md:text-[11px]"
                        title="Kliknij, aby skopiować numer BLIK"
                      >
                        BLIK: {recipient.blik}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <span className="font-mono text-sm font-medium text-fg-primary tabular">
                      {formatPlnFromGrosz(tr.amountGrosz)}
                    </span>
                    <button
                      type="button"
                      onClick={() => markSettled(tr)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-raised px-4 text-xs font-medium text-fg-primary transition-colors duration-150 hover:border-positive/40 hover:text-positive active:scale-[0.98] md:min-h-8 md:px-3"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Rozliczone
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {settlementMarks.length > 0 && (
            <div className="mt-6 border-t border-line pt-4">
              <div className="mb-2 text-xs text-fg-muted">Oznaczone jako rozliczone</div>
              <div className="divide-y divide-line">
                {settlementMarks.map((m) => (
                  <div key={m.id} className="flex min-h-11 items-center justify-between gap-3 py-1 text-xs md:h-9 md:min-h-0 md:py-0">
                    <div className="min-w-0 truncate text-fg-muted">
                      <span className="line-through">
                        {m.from_name} → {m.to_name}
                      </span>
                      <span className="ml-2 font-mono tabular">{formatPlnFromGrosz(m.amount_grosz)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => undoSettlement(m.id)}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 px-2 text-fg-muted transition-colors duration-150 hover:text-fg-primary md:min-h-0 md:px-0"
                    >
                      <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Cofnij
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <h2 className="mb-4 text-sm font-medium text-fg-primary">Bilans uczestników</h2>
            {settlementSummary.balances.length === 0 ? (
              <p className="text-xs text-fg-muted">Brak danych</p>
            ) : (
              <div className="divide-y divide-line">
                {settlementSummary.balances.map((b) => (
                  <div key={b.name} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-fg-primary">{b.name}</div>
                      <div className="mt-0.5 font-mono text-xs text-fg-muted tabular">
                        Zapłacił: {formatPlnFromGrosz(b.paidGrosz)} · Udział: {formatPlnFromGrosz(b.shareGrosz)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono text-sm font-medium tabular ${
                          b.netGrosz > 0
                            ? 'text-positive'
                            : b.netGrosz < 0
                              ? 'text-negative'
                              : 'text-fg-muted'
                        }`}
                      >
                        {b.netGrosz > 0 ? '+' : ''}
                        {formatPlnFromGrosz(b.netGrosz)}
                      </div>
                      <div className="text-[11px] text-fg-muted">
                        {b.netGrosz > 0 ? 'Do zwrotu' : b.netGrosz < 0 ? 'Do oddania' : 'Rozliczony'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {categoryBreakdown.length > 0 && (
            <section className="rounded-xl border border-line bg-surface-card p-5">
              <h2 className="mb-4 text-sm font-medium text-fg-primary">Kategorie</h2>
              <div className="space-y-3">
                {categoryBreakdown.map((c, idx) => {
                  const pct =
                    settlementSummary.totalGrosz > 0
                      ? Math.round((c.amountGrosz / settlementSummary.totalGrosz) * 100)
                      : 0;
                  return (
                    <div key={c.category} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-fg-secondary">{c.category}</span>
                        <span className="font-mono text-fg-muted tabular">
                          {formatPlnFromGrosz(c.amountGrosz)}
                        </span>
                      </div>
                      <LedBar pct={pct} active={idx === 0} label={`Udział kategorii ${c.category}`} />
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Expense ledger */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-medium text-fg-primary">Historia wydatków</h2>
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="relative w-full md:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" strokeWidth={1.5} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Szukaj"
                className="min-h-11 w-full rounded-lg border border-line bg-surface-card pl-9 pr-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-9 md:text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-line bg-surface-card px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-9 md:w-auto md:text-xs"
            >
              <option value="Wszystkie">Wszystkie kategorie</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center">
            <p className="text-sm text-fg-secondary">Brak wydatków spełniających filtr</p>
            <button
              type="button"
              onClick={openNew}
              className="mt-4 min-h-11 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary active:scale-[0.98] md:min-h-9"
            >
              Dodaj wydatek
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface-card divide-y divide-line">
            {filteredExpenses.map((exp) => {
              const perPerson =
                exp.participants.length > 0
                  ? Math.round(exp.amount_grosz / exp.participants.length)
                  : exp.amount_grosz;
              return (
                <div
                  key={exp.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-raised/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-fg-primary">{exp.title}</span>
                      <span className="text-xs text-fg-muted">{exp.category}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted tabular">
                      <span>{exp.paid_by}</span>
                      <span>·</span>
                      <span>{formatDatePl(exp.date)}</span>
                      <span>·</span>
                      <span>
                        {exp.participants.length} os. ({formatPlnFromGrosz(perPerson)})
                      </span>
                    </div>
                    {exp.note && <p className="text-xs text-fg-muted">{exp.note}</p>}
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <span className="font-mono text-sm font-medium text-fg-primary tabular">
                      {formatPlnFromGrosz(exp.amount_grosz)}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEdit(exp)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-page hover:text-fg-primary md:h-7 md:w-7"
                        aria-label="Edytuj"
                      >
                        <Pencil className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(exp)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7"
                        aria-label="Usuń"
                      >
                        <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {expenseAudit.length > 0 && (
        <section className="rounded-xl border border-line bg-surface-card p-5">
          <h2 className="mb-3 text-sm font-medium text-fg-primary">Historia zmian wydatków</h2>
          <div className="divide-y divide-line">
            {expenseAudit.slice(0, 12).map((entry) => (
              <div key={entry.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[13px] text-fg-secondary">{entry.summary}</span>
                <span className="shrink-0 font-mono text-xs text-fg-muted tabular">
                  {entry.role === 'admin' ? 'Organizator' : 'Uczestnik'} · {formatRelativeTime(entry.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edytuj wydatek' : 'Nowy wydatek'}
        subtitle="Kwota w PLN zostanie równo podzielona na wybrane osoby"
      >
        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
            <div className="min-w-0 md:col-span-2">
              <label className="mb-1.5 block text-xs text-fg-secondary">Nazwa</label>
              <input
                type="text"
                required
                autoFocus
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Pizza i napoje"
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Kwota PLN</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="149,50"
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-sm text-fg-primary tabular outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Kategoria</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs text-fg-secondary">Data</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-xs text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          </div>

          <PersonPicker
            label="Kto zapłacił"
            required
            value={form.paid_by}
            onChange={(val) => setForm({ ...form, paid_by: val })}
            participants={participants}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="text-fg-secondary">
                Podział równy ({form.participants.length})
                {previewPerPersonGrosz !== null && (
                  <span className="ml-2 font-mono text-accent tabular">
                    {formatPlnFromGrosz(previewPerPersonGrosz)}/os.
                  </span>
                )}
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, participants: splitChoices }))}
                  className="inline-flex min-h-11 items-center text-fg-primary hover:underline md:min-h-0"
                >
                  Wszyscy
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, participants: [] }))}
                  className="inline-flex min-h-11 items-center text-fg-muted hover:text-fg-primary md:min-h-0"
                >
                  Wyczyść
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {splitChoices.map((name) => {
                const selected = form.participants.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleSplitPerson(name)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors duration-150 md:min-h-7 md:px-2.5 md:text-xs ${
                      selected
                        ? 'border-accent-line bg-accent-soft text-fg-primary'
                        : 'border-line bg-surface-page text-fg-muted hover:text-fg-primary'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3 text-accent" strokeWidth={1.5} />}
                    {name}
                  </button>
                );
              })}
            </div>

            <div className="flex min-w-0 gap-2 pt-1">
              <input
                type="text"
                value={customPerson}
                onChange={(e) => setCustomPerson(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomSplitPerson();
                  }
                }}
                placeholder="Dodaj osobę spoza listy"
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-page px-3 text-xs text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong"
              />
              <button
                type="button"
                onClick={addCustomSplitPerson}
                className="min-h-11 shrink-0 rounded-lg border border-line-strong bg-surface-raised px-4 text-xs text-fg-primary hover:bg-surface-hover md:min-h-9 md:px-3"
              >
                Dodaj
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Notatka</label>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Opcjonalne szczegóły"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-11 flex-1 rounded-lg border border-line bg-surface-raised px-4 text-sm text-fg-secondary hover:text-fg-primary md:min-h-9 md:flex-none"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="min-h-11 flex-1 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep hover:bg-white active:scale-[0.98] md:min-h-9 md:flex-none"
            >
              {editing ? 'Zapisz' : 'Dodaj'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
