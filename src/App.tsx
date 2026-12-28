import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard,
  Wallet,
  StickyNote,
  Table2,
  CalendarClock,
  BarChart3,
  CheckSquare,
  Users,
  Share2,
  Menu,
  X,
  RefreshCw,
} from 'lucide-react';
import type { AppState, ViewId } from './types';
import { ApiError, apiRequest } from './lib/client';
import { InviteGate } from './components/InviteGate';
import { DashboardView } from './components/views/DashboardView';
import { ExpensesView } from './components/views/ExpensesView';
import { NotesView } from './components/views/NotesView';
import { TablesView } from './components/views/TablesView';
import { ScheduleView } from './components/views/ScheduleView';
import { PollsView } from './components/views/PollsView';
import { PackingView } from './components/views/PackingView';
import { CrewView } from './components/views/CrewView';
import { SettingsShareModal } from './components/SettingsShareModal';
import { ToastContainer, type ToastItem } from './components/ui/Toast';

interface NavItem {
  id: ViewId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  group: 'main' | 'extra';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Przegląd', shortLabel: 'Start', icon: LayoutDashboard, group: 'main' },
  { id: 'expenses', label: 'Wydatki', shortLabel: 'Wydatki', icon: Wallet, group: 'main' },
  { id: 'notes', label: 'Notatki', shortLabel: 'Notatki', icon: StickyNote, group: 'main' },
  { id: 'tables', label: 'Tabele', shortLabel: 'Tabele', icon: Table2, group: 'main' },
  { id: 'schedule', label: 'Harmonogram', shortLabel: 'Plan', icon: CalendarClock, group: 'extra' },
  { id: 'polls', label: 'Ankiety', shortLabel: 'Ankiety', icon: BarChart3, group: 'extra' },
  { id: 'packing', label: 'Lista pakowania', shortLabel: 'Pakowanie', icon: CheckSquare, group: 'extra' },
  { id: 'crew', label: 'Ekipa', shortLabel: 'Ekipa', icon: Users, group: 'extra' },
];

function BrandMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2" y="10" width="3" height="7" rx="1" fill="#e8ecea" />
      <rect x="8.5" y="4" width="3" height="13" rx="1" fill="#c6f432" />
      <rect x="15" y="7" width="3" height="10" rx="1" fill="#e8ecea" />
    </svg>
  );
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [role, setRole] = useState<'admin' | 'member'>('member');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [liveConnected, setLiveConnected] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'trip' | 'share' | 'data'>('trip');
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);

  const pushToast = useCallback((message: string, kind: 'success' | 'error' | 'info' = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    if (kind !== 'error') {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    }
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const [status, data] = await Promise.all([
        apiRequest<{ authenticated: boolean; role: 'admin' | 'member' | null }>('/api/auth/status'),
        apiRequest<AppState>('/api/state'),
      ]);
      if (status.role) setRole(status.role);
      setState(data);
      setUnauthorized(false);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUnauthorized(true);
        setLoadError(null);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Brak połączenia z serwerem');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('update', () => fetchState());
    es.onerror = () => setLiveConnected(false);
    es.onopen = () => setLiveConnected(true);
    return () => es.close();
  }, [fetchState]);

  useEffect(() => {
    if (!moreDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [moreDrawerOpen]);

  function openSettings(tab: 'trip' | 'share' | 'data' = 'trip') {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }

  function navigate(view: ViewId) {
    setActiveView(view);
    setMoreDrawerOpen(false);
    window.scrollTo({ top: 0 });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-page text-fg-secondary">
        <div
          className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-accent"
          role="status"
          aria-label="Ładowanie"
        />
        <span className="text-xs text-fg-muted">Ładowanie wyjazdu</span>
      </div>
    );
  }

  if (unauthorized) {
    return <InviteGate />;
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface-page px-6 text-center">
        <div className="w-full max-w-md rounded-2xl border border-line-strong bg-surface-card p-6">
          <h1 className="font-display text-lg font-medium text-fg-primary">Brak połączenia z serwerem</h1>
          <p className="mt-2 text-sm text-fg-secondary">
            {loadError || 'Uruchom backend poleceniem npm start'}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchState();
            }}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white md:min-h-9"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
            Spróbuj ponownie
          </button>
        </div>
      </div>
    );
  }

  const openPollsCount = state.polls.filter((p) => !p.closed).length;

  function getCountMeta(id: ViewId): { count: number; label: string } | null {
    if (id === 'expenses' && state && state.settlementSummary.transfers.length > 0) {
      const c = state.settlementSummary.transfers.length;
      return { count: c, label: `${c} otwarte przelewy` };
    }
    if (id === 'polls' && openPollsCount > 0) {
      return { count: openPollsCount, label: `${openPollsCount} aktywne ankiety` };
    }
    return null;
  }

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-surface-page text-fg-primary">
      {/* Skip link for keyboard navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-surface-deep"
      >
        Przejdź do treści
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface-deep lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded-lg"
          >
            <BrandMark />
            <span className="font-display text-base font-medium leading-none text-fg-primary">
              Wypad
            </span>
          </button>

          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            title={liveConnected ? 'Synchronizacja na żywo aktywna' : 'Brak synchronizacji na żywo'}
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                liveConnected ? 'bg-accent' : 'bg-fg-muted'
              }`}
              aria-hidden="true"
            />
            {liveConnected ? 'Live' : 'Offline'}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div>
            <div className="mb-2 px-2.5 text-xs text-fg-muted">Główne</div>
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.filter((n) => n.group === 'main').map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                const meta = getCountMeta(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={`relative flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-sm transition-colors duration-150 ${
                      active
                        ? 'bg-surface-raised font-medium text-fg-primary shadow-inset-top'
                        : 'text-fg-secondary hover:bg-surface-card hover:text-fg-primary'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-fg-primary' : 'text-fg-muted'}`}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                    </span>
                    {meta !== null && (
                      <span
                        className={`shrink-0 font-mono text-xs tabular ${
                          active ? 'text-accent' : 'text-fg-muted'
                        }`}
                      >
                        {meta.count}
                        <span className="sr-only"> ({meta.label})</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 px-2.5 text-xs text-fg-muted">Organizacja</div>
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.filter((n) => n.group === 'extra').map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                const meta = getCountMeta(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={`relative flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-sm transition-colors duration-150 ${
                      active
                        ? 'bg-surface-raised font-medium text-fg-primary shadow-inset-top'
                        : 'text-fg-secondary hover:bg-surface-card hover:text-fg-primary'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-fg-primary' : 'text-fg-muted'}`}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                    </span>
                    {meta !== null && (
                      <span
                        className={`shrink-0 font-mono text-xs tabular ${
                          active ? 'text-accent' : 'text-fg-muted'
                        }`}
                      >
                        {meta.count}
                        <span className="sr-only"> ({meta.label})</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-line p-3">
          <button
            type="button"
            onClick={() => openSettings('share')}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface-card text-xs font-medium text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary"
          >
            <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            Udostępnij
          </button>
        </div>
      </aside>

      {/* Mobile header with hamburger menu */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface-deep/95 backdrop-blur-sm lg:hidden">
        <div className="flex h-16 items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMoreDrawerOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-card text-fg-primary transition-colors duration-150 active:scale-[0.97]"
              aria-label="Otwórz menu nawigacji"
              aria-expanded={moreDrawerOpen}
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <BrandMark />
              <div className="min-w-0">
                <div className="font-display text-base font-medium leading-none text-fg-primary">
                  Wypad
                </div>
                <div className="mt-1 truncate text-xs leading-none text-fg-muted">
                  {activeNavItem.label}
                </div>
              </div>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface-card px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                liveConnected ? 'text-fg-secondary' : 'text-fg-muted'
              }`}
              title={liveConnected ? 'Synchronizacja na żywo aktywna' : 'Brak synchronizacji na żywo'}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${liveConnected ? 'bg-accent' : 'bg-fg-muted'}`}
                aria-hidden="true"
              />
              {liveConnected ? 'Live' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={() => openSettings('share')}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface-card text-fg-secondary active:scale-[0.97]"
              aria-label="Udostępnij"
              title={role === 'admin' ? 'Udostępnij i ustawienia' : 'Udostępnij'}
            >
              <Share2 className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main id="main-content" tabIndex={-1} className="min-h-screen pb-12 outline-none lg:ml-60">
        <div key={activeView} className="view-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={navigate}
              onOpenSettings={openSettings}
            />
          )}
          {activeView === 'expenses' && (
            <ExpensesView
              expenses={state.expenses}
              expenseAudit={state.expenseAudit || []}
              settlementMarks={state.settlementMarks}
              settlementSummary={state.settlementSummary}
              participants={state.participants}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
          {activeView === 'notes' && (
            <NotesView
              notes={state.notes}
              participants={state.participants}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
          {activeView === 'tables' && (
            <TablesView
              tables={state.tables}
              participants={state.participants}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
          {activeView === 'schedule' && (
            <ScheduleView
              items={state.scheduleItems}
              defaultDate={state.tripMeta.start_date}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
          {activeView === 'polls' && (
            <PollsView
              polls={state.polls}
              participants={state.participants}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
          {activeView === 'packing' && (
            <PackingView
              items={state.packingItems}
              participants={state.participants}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
          {activeView === 'crew' && (
            <CrewView
              participants={state.participants}
              balances={state.settlementSummary.balances}
              onRefresh={fetchState}
              onToast={pushToast}
            />
          )}
        </div>
      </main>

      {/* Mobile navigation drawer */}
      {moreDrawerOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex justify-start overflow-hidden bg-black/75 backdrop-blur-[2px] touch-none lg:hidden"
            onClick={() => setMoreDrawerOpen(false)}
          >
            <nav
              role="dialog"
              aria-modal="true"
              aria-label="Menu nawigacji"
              className="safe-pb flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto overscroll-contain touch-auto border-r border-line-strong bg-surface-deep p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-5 flex items-center justify-between border-b border-line pb-4">
                <div className="flex items-center gap-2.5">
                  <BrandMark />
                  <div className="min-w-0">
                    <div className="font-display text-base font-medium leading-none text-fg-primary">
                      Wypad
                    </div>
                    <div className="mt-1 max-w-40 truncate text-xs text-fg-muted">
                      {state.tripMeta.title}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreDrawerOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface-card text-fg-muted"
                  aria-label="Zamknij menu"
                >
                  <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 space-y-6">
                <div>
                  <div className="mb-2 px-3 text-xs text-fg-muted">Główne</div>
                  <div className="flex flex-col gap-1.5">
                    {NAV_ITEMS.filter((n) => n.group === 'main').map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      const meta = getCountMeta(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => navigate(item.id)}
                          className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-base transition-colors duration-150 active:scale-[0.98] ${
                            active
                              ? 'bg-surface-raised font-medium text-fg-primary shadow-inset-top'
                              : 'text-fg-secondary hover:bg-surface-card hover:text-fg-primary'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon
                              className={`h-5 w-5 shrink-0 ${active ? 'text-accent' : 'text-fg-muted'}`}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {meta !== null && (
                            <span className={`shrink-0 font-mono text-xs tabular ${active ? 'text-accent' : 'text-fg-muted'}`}>
                              {meta.count}
                              <span className="sr-only"> ({meta.label})</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 px-3 text-xs text-fg-muted">Organizacja</div>
                  <div className="flex flex-col gap-1.5">
                    {NAV_ITEMS.filter((n) => n.group === 'extra').map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      const meta = getCountMeta(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => navigate(item.id)}
                          className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-base transition-colors duration-150 active:scale-[0.98] ${
                            active
                              ? 'bg-surface-raised font-medium text-fg-primary shadow-inset-top'
                              : 'text-fg-secondary hover:bg-surface-card hover:text-fg-primary'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon
                              className={`h-5 w-5 shrink-0 ${active ? 'text-accent' : 'text-fg-muted'}`}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {meta !== null && (
                            <span className={`shrink-0 font-mono text-xs tabular ${active ? 'text-accent' : 'text-fg-muted'}`}>
                              {meta.count}
                              <span className="sr-only"> ({meta.label})</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-6 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setMoreDrawerOpen(false);
                    openSettings('share');
                  }}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface-card text-sm font-medium text-fg-primary"
                >
                  <Share2 className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} aria-hidden="true" />
                  {role === 'admin' ? 'Udostępnij i ustawienia' : 'Udostępnij'}
                </button>
              </div>
            </nav>
          </div>,
          document.body,
        )}

      <SettingsShareModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        tripMeta={state.tripMeta}
        isAdmin={role === 'admin'}
        initialTab={role === 'admin' ? settingsTab : 'share'}
        onUpdated={fetchState}
        onToast={pushToast}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
