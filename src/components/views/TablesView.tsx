import { useMemo, useState } from 'react';
import {
  Plus,
  Download,
  Columns3,
  Trash2,
  ArrowUpDown,
  Search,
  Table2,
  ShoppingBag,
  Car,
  BedDouble,
  Wallet,
  ArrowLeft,
  ArrowRight,
  X,
} from 'lucide-react';
import type { ColumnType, CustomTable, Participant, TableColumn, TableRowData } from '../../types';
import { apiRequest, formatPln } from '../../lib/client';
import { TABLE_TEMPLATES, type TableTemplate } from '../../lib/tableTemplates';
import { Modal } from '../ui/Modal';

const COLUMN_TYPE_LABELS: Record<ColumnType, string> = {
  text: 'Tekst',
  number: 'Liczba',
  currency: 'Kwota PLN',
  checkbox: 'Checkbox',
  status: 'Status',
  date: 'Data',
  person: 'Osoba',
};

function tableIcon(icon: string) {
  switch (icon) {
    case 'shopping':
      return <ShoppingBag className="h-4 w-4" strokeWidth={1.5} />;
    case 'car':
      return <Car className="h-4 w-4" strokeWidth={1.5} />;
    case 'bed':
      return <BedDouble className="h-4 w-4" strokeWidth={1.5} />;
    case 'wallet':
      return <Wallet className="h-4 w-4" strokeWidth={1.5} />;
    default:
      return <Table2 className="h-4 w-4" strokeWidth={1.5} />;
  }
}

interface TablesViewProps {
  tables: CustomTable[];
  participants: Participant[];
  onRefresh: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function TablesView({ tables, participants, onRefresh, onToast }: TablesViewProps) {
  const [activeId, setActiveId] = useState<number | null>(tables[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [sortColId, setSortColId] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [newTableModal, setNewTableModal] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableDesc, setNewTableDesc] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('shopping');

  const [colsModal, setColsModal] = useState(false);
  const [draftCols, setDraftCols] = useState<TableColumn[]>([]);
  const [confirmDeleteTable, setConfirmDeleteTable] = useState(false);
  const [mobileView, setMobileView] = useState<'cards' | 'grid'>('cards');

  const activeTable = useMemo(() => {
    if (tables.length === 0) return null;
    return tables.find((t) => t.id === activeId) || tables[0];
  }, [tables, activeId]);

  const displayedRows = useMemo(() => {
    if (!activeTable) return [];
    const q = search.trim().toLowerCase();
    let list = activeTable.rows.filter((r) => {
      if (!q) return true;
      return activeTable.columns.some((c) => {
        const val = r[c.id];
        return val !== undefined && val !== null && String(val).toLowerCase().includes(q);
      });
    });

    if (sortColId) {
      const col = activeTable.columns.find((c) => c.id === sortColId);
      if (col) {
        list = [...list].sort((a, b) => {
          const av = a[col.id];
          const bv = b[col.id];
          let cmp = 0;
          if (col.type === 'number' || col.type === 'currency') {
            cmp = (Number(av) || 0) - (Number(bv) || 0);
          } else if (col.type === 'checkbox') {
            cmp = (av ? 1 : 0) - (bv ? 1 : 0);
          } else {
            cmp = String(av ?? '').localeCompare(String(bv ?? ''), 'pl-PL');
          }
          return sortDir === 'asc' ? cmp : -cmp;
        });
      }
    }
    return list;
  }, [activeTable, search, sortColId, sortDir]);

  async function persistTable(tableId: number, patch: Partial<CustomTable>) {
    try {
      await apiRequest(`/api/tables/${tableId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd zapisu tabeli', 'error');
    }
  }

  function handleCellChange(rowId: string, colId: string, value: string | number | boolean) {
    if (!activeTable) return;
    const nextRows = activeTable.rows.map((r) => (r.id === rowId ? { ...r, [colId]: value } : r));
    persistTable(activeTable.id, { rows: nextRows });
  }

  function handleAddRow() {
    if (!activeTable) return;
    const newRow: TableRowData = { id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` };
    for (const c of activeTable.columns) {
      if (c.type === 'checkbox') newRow[c.id] = false;
      else if (c.type === 'number' || c.type === 'currency') newRow[c.id] = 0;
      else if (c.type === 'status') newRow[c.id] = c.options?.[0] || '';
      else newRow[c.id] = '';
    }
    persistTable(activeTable.id, { rows: [...activeTable.rows, newRow] });
  }

  function handleDeleteRow(rowId: string) {
    if (!activeTable) return;
    persistTable(activeTable.id, { rows: activeTable.rows.filter((r) => r.id !== rowId) });
  }

  function handleSort(colId: string) {
    if (sortColId === colId) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColId(colId);
      setSortDir('asc');
    }
  }

  async function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    const tpl: TableTemplate =
      TABLE_TEMPLATES.find((t) => t.id === selectedTemplateId) || TABLE_TEMPLATES[0];
    const name = newTableName.trim() || tpl.name;
    try {
      const created = await apiRequest<CustomTable>('/api/tables', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: newTableDesc.trim() || tpl.description,
          icon: tpl.icon,
          columns: tpl.columns,
          rows: tpl.rows.map((r, i) => ({ ...r, id: `r_${Date.now()}_${i}` })),
        }),
      });
      setActiveId(created.id);
      setNewTableModal(false);
      setNewTableName('');
      setNewTableDesc('');
      onToast(`Utworzono tabelę: ${name}`, 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd tworzenia tabeli', 'error');
    }
  }

  async function handleDeleteActiveTable() {
    if (!activeTable) return;
    try {
      await apiRequest(`/api/tables/${activeTable.id}`, { method: 'DELETE' });
      setConfirmDeleteTable(false);
      setActiveId(null);
      onToast(`Usunięto tabelę: ${activeTable.name}`, 'info');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd usuwania tabeli', 'error');
    }
  }

  function openColsManager() {
    if (!activeTable) return;
    setDraftCols(activeTable.columns.map((c) => ({ ...c, options: c.options ? [...c.options] : undefined })));
    setColsModal(true);
  }

  function addDraftColumn() {
    setDraftCols((prev) => [
      ...prev,
      { id: `col_${Date.now()}`, label: 'Nowa kolumna', type: 'text' },
    ]);
  }

  function updateDraftColumn(idx: number, patch: Partial<TableColumn>) {
    setDraftCols((prev) =>
      prev.map((c, i) => {
        if (i !== idx) return c;
        const next = { ...c, ...patch };
        if (next.type === 'status' && (!next.options || next.options.length === 0)) {
          next.options = ['Do zrobienia', 'W trakcie', 'Gotowe'];
        }
        return next;
      }),
    );
  }

  function moveDraftColumn(idx: number, delta: number) {
    const target = idx + delta;
    if (target < 0 || target >= draftCols.length) return;
    const copy = [...draftCols];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setDraftCols(copy);
  }

  async function saveDraftColumns() {
    if (!activeTable) return;
    const clean = draftCols
      .map((c) => ({
        ...c,
        label: c.label.trim() || 'Kolumna',
        options:
          c.type === 'status'
            ? (c.options || []).map((o) => o.trim()).filter(Boolean)
            : undefined,
      }))
      .filter(Boolean);
    if (clean.length === 0) {
      onToast('Tabela musi mieć przynajmniej jedną kolumnę', 'error');
      return;
    }
    await persistTable(activeTable.id, { columns: clean });
    setColsModal(false);
    onToast('Zapisano układ kolumn', 'success');
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-fg-primary">
            Tabele
          </h1>
          <p className="mt-1.5 text-sm text-fg-secondary">
            Edycja inline, sortowanie, sumowanie kolumn, gotowe szablony i eksport CSV
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewTableModal(true)}
          className="min-h-11 w-full rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-9 md:w-auto"
        >
          Nowa tabela
        </button>
      </header>

      {tables.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {tables.map((tb) => {
            const active = activeTable?.id === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => {
                  setActiveId(tb.id);
                  setSortColId(null);
                  setSearch('');
                  setConfirmDeleteTable(false);
                }}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 md:min-h-9 ${
                  active
                    ? 'border-line-strong bg-surface-raised text-fg-primary shadow-inset-top'
                    : 'border-line bg-surface-card text-fg-secondary hover:text-fg-primary'
                }`}
              >
                <span className="text-fg-muted">{tableIcon(tb.icon)}</span>
                <span>{tb.name}</span>
                <span className="font-mono text-fg-muted tabular">{tb.rows.length}</span>
              </button>
            );
          })}
        </div>
      )}

      {!activeTable ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface-card p-10 text-center">
          <p className="text-sm text-fg-secondary">Brak tabel</p>
          <button
            type="button"
            onClick={() => setNewTableModal(true)}
            className="mt-4 min-h-11 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary md:min-h-9"
          >
            Utwórz tabelę
          </button>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-surface-card">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-medium text-fg-primary">{activeTable.name}</h2>
              {activeTable.description && (
                <p className="mt-0.5 text-xs text-fg-muted">{activeTable.description}</p>
              )}
            </div>

            <div className="flex w-full flex-col gap-2.5 md:w-auto md:flex-row md:flex-wrap md:items-center lg:flex-nowrap">
              <div className="relative w-full md:w-48 md:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtruj wiersze"
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-page pl-9 pr-3 text-sm text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-8 md:pl-8 md:pr-2.5 md:text-xs"
                />
              </div>

              <div className="flex w-full rounded-lg border border-line bg-surface-page p-1 md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileView('cards')}
                  className={`min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors duration-150 ${
                    mobileView === 'cards' ? 'bg-surface-raised text-fg-primary shadow-inset-top' : 'text-fg-muted'
                  }`}
                >
                  Karty
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView('grid')}
                  className={`min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors duration-150 ${
                    mobileView === 'grid' ? 'bg-surface-raised text-fg-primary shadow-inset-top' : 'text-fg-muted'
                  }`}
                >
                  Tabela
                </button>
              </div>

              <div className="flex w-full items-center gap-2 md:w-auto">
                <button
                  type="button"
                  onClick={openColsManager}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-raised px-3 text-xs font-medium text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary md:min-h-8 md:flex-none md:font-normal"
                >
                  <Columns3 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                  Kolumny
                </button>

                <a
                  href={`/api/tables/${activeTable.id}/csv`}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-raised px-3 text-xs font-medium text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary md:min-h-8 md:flex-none md:font-normal"
                >
                  <Download className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                  CSV
                </a>

                {confirmDeleteTable ? (
                  <div className="inline-flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTable(false)}
                      className="min-h-11 rounded-lg border border-line px-3 text-xs text-fg-secondary md:min-h-8 md:px-2.5"
                    >
                      Anuluj
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteActiveTable}
                      className="min-h-11 rounded-lg bg-negative px-3 text-xs font-semibold text-surface-deep active:scale-[0.98] md:min-h-8"
                    >
                      Usuń
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTable(true)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-raised text-fg-muted transition-colors duration-150 hover:border-negative/40 hover:text-negative md:h-8 md:w-8"
                    title="Usuń tabelę"
                    aria-label="Usuń tabelę"
                  >
                    <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Cards View */}
          {mobileView === 'cards' && (
            <div className="space-y-3 bg-surface-deep/50 p-3 md:hidden">
              {displayedRows.map((row, rowIdx) => (
                <div
                  key={row.id}
                  className="space-y-3 rounded-xl border border-line bg-surface-card p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                    <span className="font-mono text-xs font-medium text-fg-secondary tabular">
                      #{String(rowIdx + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(row.id)}
                      className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-line bg-surface-page px-3 text-xs text-fg-muted transition-colors duration-150 hover:border-negative/40 hover:text-negative"
                      aria-label="Usuń wiersz"
                    >
                      <X className="h-4 w-4" strokeWidth={1.5} />
                      Usuń
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {activeTable.columns.map((col) => {
                      const val = row[col.id];
                      if (col.type === 'checkbox') {
                        return (
                          <label
                            key={col.id}
                            className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary"
                          >
                            <span>{col.label}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => handleCellChange(row.id, col.id, e.target.checked)}
                              className="h-5 w-5 rounded border-line bg-surface-card accent-[#c6f432]"
                            />
                          </label>
                        );
                      }
                      if (col.type === 'status') {
                        return (
                          <div key={col.id} className="space-y-1">
                            <span className="block text-xs text-fg-muted">{col.label}</span>
                            <select
                              value={String(val ?? '')}
                              onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                              className="h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
                            >
                              <option value="">—</option>
                              {(col.options || []).map((opt) => (
                                <option key={opt} value={opt} className="bg-surface-card text-fg-primary">
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }
                      if (col.type === 'number' || col.type === 'currency') {
                        return (
                          <div key={col.id} className="space-y-1">
                            <span className="block text-xs text-fg-muted">{col.label}</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              step={col.type === 'currency' ? '0.01' : 'any'}
                              defaultValue={val === null || val === undefined ? '' : String(val)}
                              key={`m-${row.id}-${col.id}-${String(val ?? '')}`}
                              onBlur={(e) => {
                                const parsed = e.target.value === '' ? 0 : Number(e.target.value);
                                if (Number.isFinite(parsed) && parsed !== Number(val ?? 0)) {
                                  handleCellChange(row.id, col.id, parsed);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-fg-primary tabular outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
                            />
                          </div>
                        );
                      }
                      if (col.type === 'date') {
                        return (
                          <div key={col.id} className="space-y-1">
                            <span className="block text-xs text-fg-muted">{col.label}</span>
                            <input
                              type="date"
                              value={String(val ?? '')}
                              onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                              className="h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-fg-primary tabular outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
                            />
                          </div>
                        );
                      }
                      return (
                        <div key={col.id} className="space-y-1">
                          <span className="block text-xs text-fg-muted">{col.label}</span>
                          <input
                            type="text"
                            list={col.type === 'person' ? `crew-list-${activeTable.id}` : undefined}
                            defaultValue={String(val ?? '')}
                            key={`m-${row.id}-${col.id}-${String(val ?? '')}`}
                            onBlur={(e) => {
                              if (e.target.value !== String(val ?? '')) {
                                handleCellChange(row.id, col.id, e.target.value);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            }}
                            placeholder="—"
                            className="h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 text-fg-primary placeholder:text-fg-muted outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {displayedRows.length === 0 && (
                <div className="rounded-xl border border-dashed border-line-strong bg-surface-card px-4 py-8 text-center text-sm text-fg-muted">
                  Brak wierszy
                </div>
              )}
              {displayedRows.length > 0 && (
                <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface-card px-3.5 py-3 text-xs tabular">
                  <span className="text-fg-muted">Podsumowanie · {displayedRows.length} wierszy</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {activeTable.columns
                      .filter((c) => c.type === 'currency' || c.type === 'number' || c.type === 'checkbox')
                      .map((col) => {
                        if (col.type === 'checkbox') {
                          const checkedCount = displayedRows.filter((r) => Boolean(r[col.id])).length;
                          return (
                            <span key={col.id} className="text-fg-secondary">
                              {col.label}: <span className="font-mono text-fg-primary">{checkedCount}/{displayedRows.length}</span>
                            </span>
                          );
                        }
                        const sum = displayedRows.reduce((acc, r) => acc + (Number(r[col.id]) || 0), 0);
                        return (
                          <span key={col.id} className="text-fg-secondary">
                            {col.label}:{' '}
                            <span className="font-mono text-fg-primary">
                              {col.type === 'currency' ? formatPln(sum) : sum}
                            </span>
                          </span>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Grid */}
          <div className={`overflow-x-auto ${mobileView === 'cards' ? 'hidden md:block' : 'block'}`}>
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-deep">
                  {activeTable.columns.map((col) => {
                    const numeric = col.type === 'number' || col.type === 'currency';
                    return (
                      <th
                        key={col.id}
                        className={`whitespace-nowrap px-3 py-2.5 font-medium text-fg-muted ${
                          numeric ? 'text-right' : col.type === 'checkbox' ? 'text-center' : 'text-left'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.id)}
                          className="inline-flex items-center gap-1.5 transition-colors duration-150 hover:text-fg-primary"
                        >
                          <span>{col.label}</span>
                          <ArrowUpDown
                            className={`h-3 w-3 ${
                              sortColId === col.id ? 'text-accent' : 'text-fg-muted/60'
                            }`}
                            strokeWidth={1.5}
                          />
                        </button>
                      </th>
                    );
                  })}
                  <th className="w-10 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {displayedRows.map((row) => (
                  <tr
                    key={row.id}
                    className="align-middle transition-colors duration-150 hover:bg-surface-raised/40 md:h-10"
                  >
                    {activeTable.columns.map((col) => {
                      const val = row[col.id];
                      if (col.type === 'checkbox') {
                        return (
                          <td key={col.id} className="px-3 py-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => handleCellChange(row.id, col.id, e.target.checked)}
                              className="h-4 w-4 cursor-pointer rounded border-line bg-surface-page accent-[#c6f432]"
                            />
                          </td>
                        );
                      }
                      if (col.type === 'status') {
                        const options = col.options || [];
                        return (
                          <td key={col.id} className="px-2 py-1">
                            <select
                              value={String(val ?? '')}
                              onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                              className="h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-xs text-fg-primary outline-none transition-colors duration-150 hover:bg-surface-page focus:border-line-strong focus:bg-surface-page focus-visible:ring-1 focus-visible:ring-accent"
                            >
                              <option value="">—</option>
                              {options.map((opt) => (
                                <option key={opt} value={opt} className="bg-surface-card text-fg-primary">
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </td>
                        );
                      }
                      if (col.type === 'person') {
                        return (
                          <td key={col.id} className="px-2 py-1">
                            <input
                              type="text"
                              list={`crew-list-${activeTable.id}`}
                              defaultValue={String(val ?? '')}
                              key={`${row.id}-${col.id}-${String(val ?? '')}`}
                              onBlur={(e) => {
                                if (e.target.value !== String(val ?? '')) {
                                  handleCellChange(row.id, col.id, e.target.value);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              placeholder="Osoba"
                              className="h-8 w-full min-w-28 rounded-md border border-transparent bg-transparent px-2 text-xs text-fg-primary placeholder:text-fg-muted outline-none transition-colors duration-150 hover:bg-surface-page focus:border-line-strong focus:bg-surface-page focus-visible:ring-1 focus-visible:ring-accent"
                            />
                          </td>
                        );
                      }
                      if (col.type === 'number' || col.type === 'currency') {
                        return (
                          <td key={col.id} className="px-2 py-1">
                            <input
                              type="number"
                              step={col.type === 'currency' ? '0.01' : 'any'}
                              defaultValue={val === null || val === undefined ? '' : String(val)}
                              key={`${row.id}-${col.id}-${String(val ?? '')}`}
                              onBlur={(e) => {
                                const parsed = e.target.value === '' ? 0 : Number(e.target.value);
                                if (Number.isFinite(parsed) && parsed !== Number(val ?? 0)) {
                                  handleCellChange(row.id, col.id, parsed);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="h-8 w-full min-w-24 rounded-md border border-transparent bg-transparent px-2 text-right font-mono text-xs text-fg-primary tabular outline-none transition-colors duration-150 hover:bg-surface-page focus:border-line-strong focus:bg-surface-page focus-visible:ring-1 focus-visible:ring-accent"
                            />
                          </td>
                        );
                      }
                      if (col.type === 'date') {
                        return (
                          <td key={col.id} className="px-2 py-1">
                            <input
                              type="date"
                              value={String(val ?? '')}
                              onChange={(e) => handleCellChange(row.id, col.id, e.target.value)}
                              className="h-8 rounded-md border border-transparent bg-transparent px-2 font-mono text-xs text-fg-secondary tabular outline-none transition-colors duration-150 hover:bg-surface-page focus:border-line-strong focus:bg-surface-page focus-visible:ring-1 focus-visible:ring-accent"
                            />
                          </td>
                        );
                      }
                      return (
                        <td key={col.id} className="px-2 py-1">
                          <input
                            type="text"
                            defaultValue={String(val ?? '')}
                            key={`${row.id}-${col.id}-${String(val ?? '')}`}
                            onBlur={(e) => {
                              if (e.target.value !== String(val ?? '')) {
                                handleCellChange(row.id, col.id, e.target.value);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            }}
                            placeholder="—"
                            className="h-8 w-full min-w-36 rounded-md border border-transparent bg-transparent px-2 text-xs text-fg-primary placeholder:text-fg-muted outline-none transition-colors duration-150 hover:bg-surface-page focus:border-line-strong focus:bg-surface-page focus-visible:ring-1 focus-visible:ring-accent"
                          />
                        </td>
                      );
                    })}
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-negative-soft hover:text-negative md:h-7 md:w-7"
                        aria-label="Usuń wiersz"
                      >
                        <X className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                      </button>
                    </td>
                  </tr>
                ))}

                {displayedRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={activeTable.columns.length + 1}
                      className="px-4 py-8 text-center text-xs text-fg-muted"
                    >
                      Brak wierszy
                    </td>
                  </tr>
                )}
              </tbody>

              <tfoot>
                <tr className="border-t border-line bg-surface-deep font-mono text-xs tabular">
                  {activeTable.columns.map((col, idx) => {
                    if (col.type === 'currency') {
                      const sum = displayedRows.reduce((acc, r) => acc + (Number(r[col.id]) || 0), 0);
                      return (
                        <td key={col.id} className="px-4 py-2.5 text-right font-medium text-fg-primary">
                          {formatPln(sum)}
                        </td>
                      );
                    }
                    if (col.type === 'number') {
                      const sum = displayedRows.reduce((acc, r) => acc + (Number(r[col.id]) || 0), 0);
                      return (
                        <td key={col.id} className="px-4 py-2.5 text-right text-fg-secondary">
                          {sum}
                        </td>
                      );
                    }
                    if (col.type === 'checkbox') {
                      const checkedCount = displayedRows.filter((r) => Boolean(r[col.id])).length;
                      return (
                        <td key={col.id} className="px-3 py-2.5 text-center text-fg-secondary">
                          {checkedCount}/{displayedRows.length}
                        </td>
                      );
                    }
                    return (
                      <td key={col.id} className="px-4 py-2.5 font-sans text-fg-muted">
                        {idx === 0 ? `${displayedRows.length} wierszy` : ''}
                      </td>
                    );
                  })}
                  <td />
                </tr>
              </tfoot>
            </table>
            <datalist id={`crew-list-${activeTable.id}`}>
              {participants.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          </div>

          <div className="border-t border-line bg-surface-deep/50 px-4 py-3">
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-raised px-3 text-sm font-medium text-fg-primary transition-colors duration-150 hover:bg-surface-hover md:min-h-8 md:w-auto md:text-xs"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Dodaj wiersz
            </button>
          </div>
        </section>
      )}

      <Modal
        open={newTableModal}
        onClose={() => setNewTableModal(false)}
        title="Nowa tabela"
        subtitle="Wybierz szablon lub utwórz własny arkusz"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreateTable} className="space-y-4">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {TABLE_TEMPLATES.map((tpl) => {
              const selected = selectedTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    if (!newTableName.trim()) setNewTableName(tpl.id === 'blank' ? '' : tpl.name);
                  }}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors duration-150 ${
                    selected
                      ? 'border-accent-line bg-accent-soft'
                      : 'border-line bg-surface-page hover:border-line-strong'
                  }`}
                >
                  <div className="mt-0.5 text-fg-secondary">{tableIcon(tpl.icon)}</div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-fg-primary">{tpl.name}</div>
                    <div className="mt-0.5 text-xs leading-snug text-fg-muted">
                      {tpl.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Nazwa</label>
            <input
              type="text"
              required
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="Lista zakupów"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Opis</label>
            <input
              type="text"
              value={newTableDesc}
              onChange={(e) => setNewTableDesc(e.target.value)}
              placeholder="Opcjonalny opis"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewTableModal(false)}
              className="min-h-11 flex-1 rounded-lg border border-line bg-surface-raised px-4 text-sm text-fg-secondary hover:text-fg-primary md:min-h-9 md:flex-none"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="min-h-11 flex-1 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep hover:bg-white md:min-h-9 md:flex-none"
            >
              Utwórz
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={colsModal}
        onClose={() => setColsModal(false)}
        title="Kolumny"
        subtitle="Zmiana nazw, typów, kolejności oraz opcji statusu"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          {draftCols.map((col, idx) => (
            <div key={col.id} className="space-y-2 rounded-xl border border-line bg-surface-page p-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={col.label}
                  onChange={(e) => updateDraftColumn(idx, { label: e.target.value })}
                  className="h-8 min-w-36 flex-1 rounded-lg border border-line bg-surface-card px-2.5 text-xs text-fg-primary outline-none focus:border-line-strong"
                  placeholder="Nazwa kolumny"
                />
                <select
                  value={col.type}
                  onChange={(e) => updateDraftColumn(idx, { type: e.target.value as ColumnType })}
                  className="h-8 rounded-lg border border-line bg-surface-card px-2.5 text-xs text-fg-secondary outline-none focus:border-line-strong"
                >
                  {(Object.keys(COLUMN_TYPE_LABELS) as ColumnType[]).map((t) => (
                    <option key={t} value={t}>
                      {COLUMN_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveDraftColumn(idx, -1)}
                    disabled={idx === 0}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-line text-fg-muted hover:text-fg-primary disabled:opacity-30 md:h-8 md:w-8"
                    title="W lewo"
                    aria-label="Przesuń w lewo"
                  >
                    <ArrowLeft className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveDraftColumn(idx, 1)}
                    disabled={idx === draftCols.length - 1}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-line text-fg-muted hover:text-fg-primary disabled:opacity-30 md:h-8 md:w-8"
                    title="W prawo"
                    aria-label="Przesuń w prawo"
                  >
                    <ArrowRight className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftCols((prev) => prev.filter((_, i) => i !== idx))}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-line text-fg-muted hover:border-negative/40 hover:text-negative md:h-8 md:w-8"
                    title="Usuń kolumnę"
                    aria-label="Usuń kolumnę"
                  >
                    <Trash2 className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
              {col.type === 'status' && (
                <input
                  type="text"
                  value={(col.options || []).join(', ')}
                  onChange={(e) =>
                    updateDraftColumn(idx, {
                      options: e.target.value.split(','),
                    })
                  }
                  placeholder="Opcje oddzielone przecinkiem"
                  className="h-8 w-full rounded-lg border border-line bg-surface-card px-2.5 text-xs text-fg-secondary outline-none focus:border-line-strong"
                />
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={addDraftColumn}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-sm font-medium text-fg-secondary transition-colors duration-150 hover:text-fg-primary md:min-h-9 md:text-xs"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            Dodaj kolumnę
          </button>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setColsModal(false)}
              className="min-h-11 flex-1 rounded-lg border border-line bg-surface-raised px-4 text-sm text-fg-secondary hover:text-fg-primary md:min-h-9 md:flex-none"
            >
              Anuluj
            </button>
            <button
              type="button"
              onClick={saveDraftColumns}
              className="min-h-11 flex-1 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep hover:bg-white md:min-h-9 md:flex-none"
            >
              Zapisz
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
