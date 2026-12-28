import { useEffect, useRef, useState } from 'react';
import { Copy, Check, Download, Upload, RotateCcw, Trash2, LogOut, RefreshCw } from 'lucide-react';
import { Modal } from './ui/Modal';
import { apiRequest } from '../lib/client';
import type { NetworkInfo, TripMeta } from '../types';

interface SettingsShareModalProps {
  open: boolean;
  onClose: () => void;
  tripMeta: TripMeta;
  isAdmin: boolean;
  initialTab?: 'trip' | 'share' | 'data';
  onUpdated: () => void;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

export function SettingsShareModal({
  open,
  onClose,
  tripMeta,
  isAdmin,
  initialTab = 'share',
  onUpdated,
  onToast,
}: SettingsShareModalProps) {
  const effectiveInitial = !isAdmin ? 'share' : initialTab;
  const [tab, setTab] = useState<'trip' | 'share' | 'data'>(effectiveInitial);
  const [form, setForm] = useState({
    title: tripMeta.title,
    location: tripMeta.location,
    start_date: tripMeta.start_date,
    end_date: tripMeta.end_date,
    description: tripMeta.description,
    accent_label: tripMeta.accent_label,
  });
  const [saving, setSaving] = useState(false);
  const [network, setNetwork] = useState<NetworkInfo | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotating, setRotating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    data: Record<string, unknown>;
    summary: string;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setTab(!isAdmin ? 'share' : initialTab);
      setForm({
        title: tripMeta.title,
        location: tripMeta.location,
        start_date: tripMeta.start_date,
        end_date: tripMeta.end_date,
        description: tripMeta.description,
        accent_label: tripMeta.accent_label,
      });
      setConfirmClear(false);
      setConfirmReset(false);
      setConfirmRotate(false);
      setPendingImport(null);
      setImportError(null);
      apiRequest<NetworkInfo>('/api/network')
        .then(setNetwork)
        .catch(() => setNetwork(null));
    }
    wasOpenRef.current = open;
  }, [open, isAdmin, initialTab, tripMeta]);

  async function saveTrip(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/trip', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      onToast('Zapisano ustawienia wyjazdu', 'success');
      onUpdated();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Nie udało się zapisać', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      onToast('Skopiowano link do schowka', 'success');
      setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      onToast('Nie udało się skopiować', 'error');
    }
  }

  async function handleResetSeed() {
    try {
      await apiRequest('/api/admin/seed', { method: 'POST' });
      onToast('Przywrócono dane przykładowe', 'success');
      onUpdated();
      setConfirmReset(false);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd resetu', 'error');
    }
  }

  async function handleClearAll() {
    try {
      await apiRequest('/api/admin/clear', { method: 'POST' });
      onToast('Wyczyszczono dane wyjazdu', 'info');
      onUpdated();
      setConfirmClear(false);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd czyszczenia', 'error');
    }
  }

  async function handleRotateInvite() {
    setRotating(true);
    try {
      const updated = await apiRequest<{ inviteUrl: string; qrSvg: string }>('/api/admin/rotate-invite', {
        method: 'POST',
      });
      setNetwork((prev) => (prev ? { ...prev, inviteUrl: updated.inviteUrl, qrSvg: updated.qrSvg } : prev));
      setConfirmRotate(false);
      onToast('Wygenerowano nowy link uczestnika', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd rotacji linku', 'error');
    } finally {
      setRotating(false);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      window.location.href = '/';
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Błąd wylogowania', 'error');
    }
  }

  function summarizeImportPayload(data: Record<string, unknown>): string {
    const countArr = (val: unknown) => (Array.isArray(val) ? val.length : 0);
    const parts: string[] = [];
    const ppl = countArr(data.participants);
    const exp = countArr(data.expenses);
    const notes = countArr(data.notes);
    const tables = countArr(data.tables) || countArr(data.customTables);
    const sched = countArr(data.scheduleItems);
    const polls = countArr(data.polls);
    const pack = countArr(data.packingItems);
    if (ppl > 0) parts.push(`${ppl} os.`);
    if (exp > 0) parts.push(`${exp} wydatków`);
    if (notes > 0) parts.push(`${notes} notatek`);
    if (tables > 0) parts.push(`${tables} tabel`);
    if (sched > 0) parts.push(`${sched} pkt planu`);
    if (polls > 0) parts.push(`${polls} ankiet`);
    if (pack > 0) parts.push(`${pack} rzeczy`);
    return parts.length > 0 ? parts.join(', ') : 'same ustawienia wyjazdu';
  }

  async function handleImportFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setPendingImport(null);
    if (file.size > 5 * 1024 * 1024) {
      setImportError('Plik jest za duży (maks. 5 MB).');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setImportError('Plik JSON musi zawierać obiekt kopii zapasowej.');
        return;
      }
      const recognized = [
        'tripMeta',
        'participants',
        'expenses',
        'settlementMarks',
        'notes',
        'tables',
        'customTables',
        'scheduleItems',
        'polls',
        'packingItems',
        'activity',
        'expenseAudit',
      ];
      if (!recognized.some((k) => k in parsed)) {
        setImportError('Nie rozpoznano struktury kopii zapasowej Wypad.');
        return;
      }
      setPendingImport({
        fileName: file.name,
        data: parsed as Record<string, unknown>,
        summary: summarizeImportPayload(parsed as Record<string, unknown>),
      });
    } catch {
      setImportError('Nie udało się odczytać pliku JSON. Sprawdź poprawność składni.');
    }
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;
    setImporting(true);
    setImportError(null);
    try {
      await apiRequest('/api/admin/import', {
        method: 'POST',
        body: JSON.stringify(pendingImport.data),
      });
      onToast(`Zaimportowano dane: ${pendingImport.fileName}`, 'success');
      setPendingImport(null);
      onUpdated();
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Nie udało się zaimportować pliku.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isAdmin ? 'Udostępnij i ustawienia' : 'Udostępnij'}
      subtitle={
        isAdmin
          ? 'Link zaproszenia, kod QR, szczegóły wyjazdu oraz kopia zapasowa'
          : 'Link zaproszenia i kod QR do udostępnienia znajomym'
      }
      maxWidthClass="max-w-2xl"
    >
      {isAdmin && (
        <div className="mb-5 flex gap-1 rounded-lg border border-line bg-surface-page p-1">
          {[
            { id: 'trip', label: 'Szczegóły' },
            { id: 'share', label: 'Link i QR' },
            { id: 'data', label: 'Dane' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'trip' | 'share' | 'data')}
              className={`min-h-11 flex-1 rounded-md px-3 text-xs font-medium transition-colors duration-150 md:min-h-8 ${
                tab === item.id
                  ? 'bg-surface-raised text-fg-primary shadow-inset-top'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'trip' && (
        <form onSubmit={saveTrip} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs text-fg-secondary">Nazwa wyjazdu</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Etykieta</label>
              <input
                type="text"
                value={form.accent_label}
                onChange={(e) => setForm({ ...form, accent_label: e.target.value })}
                placeholder="Wypad 2026"
                className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Miejsce</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="Giżycko, ul. Żeglarska 14"
              className="h-9 w-full rounded-lg border border-line bg-surface-page px-3 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Start</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-xs text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:h-9"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-fg-secondary">Powrót</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-surface-page px-3 font-mono text-xs text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:h-9"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-fg-secondary">Opis</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-line bg-surface-page px-3 py-2 text-sm text-fg-primary outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 flex-1 rounded-lg border border-line bg-surface-raised px-4 text-sm font-medium text-fg-secondary transition-colors duration-150 hover:text-fg-primary md:min-h-9 md:flex-none"
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 flex-1 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] disabled:opacity-60 md:min-h-9 md:flex-none"
            >
              {saving ? 'Zapisywanie' : 'Zapisz'}
            </button>
          </div>
        </form>
      )}

      {tab === 'share' && (
        <div className="space-y-5">
          <p className="text-[13px] leading-relaxed text-fg-secondary">
            Wyślij ten link zaproszenia znajomym albo daj do zeskanowania kod QR. Każda osoba z linkiem wejdzie na wyjazd bez zakładania konta.
          </p>

          {network ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-[160px_minmax(0,1fr)] md:items-start">
              <div
                className="mx-auto flex h-36 w-36 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-page p-3 sm:h-40 sm:w-40 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: network.qrSvg }}
              />
              <div className="min-w-0 space-y-2.5">
                <div className="text-xs text-fg-muted">Link zaproszenia</div>
                <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface-page px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:py-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-primary tabular">
                    {network.inviteUrl || network.primaryUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyUrl(network.inviteUrl || network.primaryUrl)}
                    className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-md border border-line bg-surface-raised px-3 text-xs text-fg-secondary transition-colors duration-150 hover:text-fg-primary sm:min-h-8 sm:w-auto sm:px-2.5"
                  >
                    {copiedUrl === (network.inviteUrl || network.primaryUrl) ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-positive" strokeWidth={1.5} />
                        Skopiowano
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Kopiuj
                      </>
                    )}
                  </button>
                </div>
                {isAdmin && network.adminInviteUrl && (
                  <div className="space-y-1.5 pt-2">
                    <div className="text-xs text-fg-muted">Link organizatora (poufny)</div>
                    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-accent-line bg-accent-soft px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:py-2">
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-primary tabular">
                        {network.adminInviteUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyUrl(network.adminInviteUrl!)}
                        className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-md border border-line bg-surface-raised px-3 text-xs text-fg-secondary transition-colors duration-150 hover:text-fg-primary sm:min-h-8 sm:w-auto sm:px-2.5"
                      >
                        {copiedUrl === network.adminInviteUrl ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-positive" strokeWidth={1.5} />
                            Skopiowano
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Kopiuj
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
                <p className="text-xs text-fg-muted leading-relaxed">
                  {isAdmin
                    ? 'Link uczestnika nie daje dostępu do ustawień wyjazdu ani czyszczenia danych.'
                    : 'Masz dostęp uczestnika. Ustawienia wyjazdu może zmieniać wyłącznie organizator.'}
                </p>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
                  {isAdmin && (
                    confirmRotate ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmRotate(false)}
                          className="min-h-11 flex-1 rounded-lg border border-line px-3 text-xs text-fg-secondary md:min-h-8 md:flex-none"
                        >
                          Anuluj
                        </button>
                        <button
                          type="button"
                          disabled={rotating}
                          onClick={handleRotateInvite}
                          className="min-h-11 flex-1 rounded-lg bg-fg-primary px-3 text-xs font-medium text-surface-deep disabled:opacity-60 md:min-h-8 md:flex-none"
                        >
                          {rotating ? 'Generowanie...' : 'Potwierdź nowy link'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRotate(true)}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-raised px-3 text-xs text-fg-primary transition-colors duration-150 hover:bg-surface-hover sm:w-auto md:min-h-8"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-fg-secondary" strokeWidth={1.5} />
                        Nowy link uczestnika
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-page px-3 text-xs text-fg-secondary transition-colors duration-150 hover:border-negative/40 hover:text-negative sm:w-auto md:min-h-8"
                  >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Wyloguj urządzenie
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-line bg-surface-page p-6 text-center text-sm text-fg-muted">
              Ładowanie linku zaproszenia
            </div>
          )}
        </div>
      )}

      {tab === 'data' && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-page p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-fg-primary">Eksport kopii zapasowej</div>
              <p className="mt-0.5 text-xs text-fg-muted">
                Plik JSON ze wszystkimi modułami wyjazdu
              </p>
            </div>
            <a
              href="/api/export"
              download="wypad-backup.json"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-3.5 text-xs font-medium text-fg-primary transition-colors duration-150 hover:bg-surface-hover active:scale-[0.98] md:min-h-9"
            >
              <Download className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} aria-hidden="true" />
              Pobierz JSON
            </a>
          </div>

          <div className="space-y-3 rounded-xl border border-line bg-surface-page p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-medium text-fg-primary">Import danych z JSON</div>
                <p className="mt-0.5 text-xs text-fg-muted">
                  Zastępuje obecne wpisy danymi z pliku kopii zapasowej (maks. 5 MB)
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={handleImportFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-3.5 text-xs font-medium text-fg-primary transition-colors duration-150 hover:bg-surface-hover active:scale-[0.98] md:min-h-9"
              >
                <Upload className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} aria-hidden="true" />
                Wybierz plik JSON
              </button>
            </div>

            {importError && (
              <p role="alert" className="rounded-lg border border-negative/30 bg-negative-soft px-3 py-2 text-xs text-negative">
                {importError}
              </p>
            )}

            {pendingImport && (
              <div className="flex flex-col gap-3 rounded-lg border border-negative/30 bg-negative-soft p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-fg-primary">
                    {pendingImport.fileName}
                  </div>
                  <p className="mt-0.5 text-xs text-fg-secondary">
                    Zawartość: {pendingImport.summary}. Import nadpisze obecne dane.
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => setPendingImport(null)}
                    className="min-h-11 flex-1 rounded-lg border border-line bg-surface-card px-3 text-xs text-fg-secondary hover:text-fg-primary disabled:opacity-60 md:min-h-9 md:flex-none"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleConfirmImport}
                    className="min-h-11 flex-1 rounded-lg bg-negative px-3 text-xs font-semibold text-surface-deep active:scale-[0.98] disabled:opacity-60 md:min-h-9 md:flex-none"
                  >
                    {importing ? 'Importowanie...' : 'Importuj i zastąp'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-page p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-fg-primary">Reset do pustego szablonu</div>
              <p className="mt-0.5 text-xs text-fg-muted">
                Zastępuje obecne wpisy czystym wyjazdem startowym
              </p>
            </div>
            {confirmReset ? (
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-11 flex-1 rounded-lg border border-line px-3 text-xs text-fg-secondary hover:text-fg-primary md:min-h-9 md:flex-none"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={handleResetSeed}
                  className="min-h-11 flex-1 rounded-lg bg-fg-primary px-3 text-xs font-medium text-surface-deep md:min-h-9 md:flex-none"
                >
                  Potwierdź
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-3.5 text-xs font-medium text-fg-primary transition-colors duration-150 hover:bg-surface-hover md:min-h-9"
              >
                <RotateCcw className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} />
                Przywróć
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-negative/25 bg-negative-soft p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-fg-primary">Wyczyść wyjazd</div>
              <p className="mt-0.5 text-xs text-fg-secondary">
                Usuwa wszystkie wpisy i zostawia pustą tablicę
              </p>
            </div>
            {confirmClear ? (
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-11 flex-1 rounded-lg border border-line px-3 text-xs text-fg-secondary hover:text-fg-primary md:min-h-9 md:flex-none"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="min-h-11 flex-1 rounded-lg bg-negative px-3 text-xs font-semibold text-surface-deep active:scale-[0.98] md:min-h-9 md:flex-none"
                >
                  Usuń wszystko
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-negative/40 bg-surface-card px-3.5 text-xs font-medium text-negative transition-colors duration-150 hover:bg-negative hover:text-surface-deep active:scale-[0.98] md:min-h-9"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                Wyczyść
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
