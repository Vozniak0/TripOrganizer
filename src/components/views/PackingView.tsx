import { useMemo, useState } from 'react';
import { Trash2, Check } from 'lucide-react';
import type { PackingItem, Participant } from '../../types';
import { apiRequest } from '../../lib/client';
import { LedBar } from '../ui/LedBar';

const PACKING_CATEGORIES = ['Elektronika', 'Kuchnia', 'Ubrania', 'Dokumenty', 'Higiena', 'Zdrowie', 'Impreza', 'Inne'];

interface PackingViewProps {
  items: PackingItem[];
  participants: Participant[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function PackingView({ items, participants, onRefresh, onToast }: PackingViewProps) {
  const [scope, setScope] = useState<'shared' | 'personal'>('shared');
  const [catFilter, setCatFilter] = useState<string>('Wszystkie');
  const [label, setLabel] = useState('');
  const [qty, setQty] = useState('1');
  const [category, setCategory] = useState('Inne');
  const [owner, setOwner] = useState('');

  const scopedItems = useMemo(() => items.filter((i) => i.scope === scope), [items, scope]);
  const visibleItems = useMemo(
    () => scopedItems.filter((i) => catFilter === 'Wszystkie' || i.category === catFilter),
    [scopedItems, catFilter],
  );

  const checkedCount = scopedItems.filter((i) => i.checked).length;
  const pct = scopedItems.length > 0 ? Math.round((checkedCount / scopedItems.length) * 100) : 0;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    try {
      await apiRequest('/api/packing', {
        method: 'POST',
        body: JSON.stringify({
          label: label.trim(),
          scope,
          owner: owner.trim(),
          category,
          qty: qty.trim() || '1',
        }),
      });
      setLabel('');
      setQty('1');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd dodawania', 'error');
    }
  }

  async function toggleItem(item: PackingItem) {
    try {
      await apiRequest(`/api/packing/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ checked: !item.checked }),
      });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd', 'error');
    }
  }

  async function deleteItem(item: PackingItem) {
    try {
      await apiRequest(`/api/packing/${item.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania', 'error');
    }
  }

  async function clearChecked() {
    try {
      await apiRequest('/api/packing/clear-checked', {
        method: 'POST',
        body: JSON.stringify({ scope }),
      });
      onToast('Usunięto spakowane pozycje', 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd czyszczenia', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Lista pakowania
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Rzeczy wspólne dla całej ekipy oraz checklista indywidualna
          </p>
        </div>

        <div className="flex rounded-lg border border-line bg-surface-card p-1 sm:inline-flex">
          <button
            type="button"
            onClick={() => {
              setScope('shared');
              setCatFilter('Wszystkie');
            }}
            className={`min-h-11 flex-1 rounded-md px-3 text-xs font-medium transition-colors duration-150 sm:flex-none md:min-h-8 ${
              scope === 'shared'
                ? 'bg-surface-raised text-fg-primary shadow-inset-top'
                : 'text-fg-muted hover:text-fg-primary'
            }`}
          >
            Wspólna <span className="ml-1 font-mono tabular">{items.filter((i) => i.scope === 'shared').length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScope('personal');
              setCatFilter('Wszystkie');
            }}
            className={`min-h-11 flex-1 rounded-md px-3 text-xs font-medium transition-colors duration-150 sm:flex-none md:min-h-8 ${
              scope === 'personal'
                ? 'bg-surface-raised text-fg-primary shadow-inset-top'
                : 'text-fg-muted hover:text-fg-primary'
            }`}
          >
            Indywidualna <span className="ml-1 font-mono tabular">{items.filter((i) => i.scope === 'personal').length}</span>
          </button>
        </div>
      </header>

      {/* Progress */}
      <div className="rounded-xl border border-line bg-surface-card p-5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-fg-secondary tabular">
            Spakowano <span className="font-mono text-fg-primary">{checkedCount}</span> z{' '}
            <span className="font-mono text-fg-primary">{scopedItems.length}</span>
          </span>
          <div className="flex items-center gap-4">
            <span className="font-mono font-medium text-fg-primary tabular">{pct}%</span>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={clearChecked}
                className="inline-flex min-h-11 items-center text-fg-muted transition-colors duration-150 hover:text-negative md:min-h-0"
              >
                Usuń zaznaczone
              </button>
            )}
          </div>
        </div>
        <LedBar pct={pct} segments={12} className="mt-3" label="Postęp pakowania" />
      </div>

      {/* Add row — 1 column on phones (<768px) */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-2.5 rounded-xl border border-line bg-surface-card p-4 md:grid-cols-[1fr_88px_136px_136px_auto] md:gap-2"
      >
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={scope === 'shared' ? 'Nazwa rzeczy wspólnej' : 'Nazwa rzeczy'}
          className="h-11 rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:h-9"
        />
        <input
          type="text"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder="Ilość"
          className="h-11 rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:h-9"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-11 rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-secondary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:h-9"
        >
          {PACKING_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="text"
          list="packing-crew-list"
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          placeholder="Osoba"
          className="h-11 rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:h-9"
        />
        <datalist id="packing-crew-list">
          {participants.map((p) => (
            <option key={p.id} value={p.name} />
          ))}
        </datalist>
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9"
        >
          Dodaj
        </button>
      </form>

      {/* Category filter */}
      <div className="flex flex-wrap gap-1.5">
        {['Wszystkie', ...PACKING_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`min-h-11 shrink-0 rounded-md border px-3 text-xs transition-colors duration-150 md:min-h-7 md:px-2.5 ${
              catFilter === cat
                ? 'border-line-strong bg-surface-raised text-fg-primary'
                : 'border-line text-fg-muted hover:text-fg-primary'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Checklist */}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center text-sm text-fg-muted">
          Brak rzeczy na tej liście
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface-card divide-y divide-line">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-surface-raised/40"
            >
              <button
                type="button"
                onClick={() => toggleItem(item)}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-150 sm:h-4 sm:w-4 ${
                    item.checked
                      ? 'border-accent bg-accent text-surface-deep'
                      : 'border-line-strong bg-surface-page'
                  }`}
                >
                  {item.checked && <Check className="h-3.5 w-3.5 sm:h-3 sm:w-3" strokeWidth={2} />}
                </span>
                <span
                  className={`text-sm leading-snug ${
                    item.checked ? 'text-fg-muted line-through' : 'text-fg-primary'
                  }`}
                >
                  {item.label}
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-2 text-xs text-fg-muted sm:gap-3">
                <span className="hidden sm:inline">{item.category}</span>
                {item.owner && <span className="hidden text-fg-secondary sm:inline">{item.owner}</span>}
                <span className="font-mono tabular">{item.qty}</span>
                <button
                  type="button"
                  onClick={() => deleteItem(item)}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7 md:rounded-md"
                  aria-label="Usuń"
                >
                  <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
