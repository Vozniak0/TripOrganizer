import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Music2,
  Wallet,
  StickyNote,
  Table2,
  CalendarClock,
  BarChart3,
  CheckSquare,
  Users,
  Settings,
  Wifi,
  MoreHorizontal,
  X,
  RefreshCw,
} from 'lucide-react';
import type { AppState, ViewId } from './types';
import { ApiError, apiRequest } from './lib/client';
import { InviteGate } from './components/InviteGate';
import { DashboardView } from './components/views/DashboardView';
import { MusicView } from './components/views/MusicView';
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
  { id: 'music', label: 'Kolejka muzyczna', shortLabel: 'Muzyka', icon: Music2, group: 'main' },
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
      <rect x="2" y="10" width="3" height="7" rx="1" fill="#ededed" />
      <rect x="8.5" y="4" width="3" height="13" rx="1" fill="#b2e62e" />
      <rect x="15" y="7" width="3" height="10" rx="1" fill="#ededed" />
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
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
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

  function openSettings(tab: 'trip' | 'share' | 'data' = 'trip') {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }

  function navigate(view: ViewId) {
    setActiveView(view);
    setMoreDrawerOpen(false);
    window.scrollTo({ top: 0 });
  }

  async function handleNextTrack() {
    try {
      await apiRequest('/api/tracks/next', { method: 'POST' });
      fetchState();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Błąd przełączania', 'error');
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-page text-fg-secondary">
        <div className="flex h-5 items-end gap-1">
          <span className="meter-bar meter-1 h-5 w-1 rounded-sm bg-fg-muted" />
          <span className="meter-bar meter-2 h-5 w-1 rounded-sm bg-accent" />
          <span className="meter-bar meter-3 h-5 w-1 rounded-sm bg-fg-muted" />
        </div>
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
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
            Spróbuj ponownie
          </button>
        </div>
      </div>
    );
  }

  const queuedCount = state.tracks.filter((t) => t.status === 'queued').length;
  const openPollsCount = state.polls.filter((p) => !p.closed).length;
  const nowPlaying = state.tracks.find((t) => t.status === 'playing');

  function getCount(id: ViewId): number | null {
    if (id === 'music' && queuedCount > 0) return queuedCount;
    if (id === 'expenses' && state && state.settlementSummary.transfers.length > 0) {
      return state.settlementSummary.transfers.length;
    }
    if (id === 'polls' && openPollsCount > 0) return openPollsCount;
    return null;
  }

  const mobilePrimaryNav: ViewId[] = ['dashboard', 'music', 'expenses', 'notes'];

  return (
    <div className="min-h-screen bg-surface-page text-fg-primary">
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
            title={liveConnected ? 'Synchronizacja na żywo aktywna' : 'Brak połączenia SSE'}
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                liveConnected ? 'bg-accent' : 'bg-fg-muted'
              }`}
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
                const count = getCount(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`relative flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
                      active
                        ? 'bg-surface-raised font-medium text-fg-primary shadow-inset-top'
                        : 'text-fg-secondary hover:bg-surface-card hover:text-fg-primary'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-fg-primary' : 'text-fg-muted'}`}
                          strokeWidth={1.5}
                        />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {count !== null && (
                      <span
                        className={`font-mono text-xs tabular ${
                          active ? 'text-accent' : 'text-fg-muted'
                        }`}
                      >
                        {count}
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
                const count = getCount(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`relative flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
                      active
                        ? 'bg-surface-raised font-medium text-fg-primary shadow-inset-top'
                        : 'text-fg-secondary hover:bg-surface-card hover:text-fg-primary'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-fg-primary' : 'text-fg-muted'}`}
                          strokeWidth={1.5}
                        />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {count !== null && (
                      <span
                        className={`font-mono text-xs tabular ${
                          active ? 'text-accent' : 'text-fg-muted'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-line p-3 space-y-2">
          {nowPlaying && (
            <button
              type="button"
              onClick={() => navigate('music')}
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface-card px-3 py-2 text-left transition-colors duration-150 hover:border-line-strong"
            >
              <div className="flex h-3.5 shrink-0 items-end gap-0.5">
                <span className="meter-bar meter-1 h-3.5 w-0.5 rounded-sm bg-accent" />
                <span className="meter-bar meter-2 h-3.5 w-0.5 rounded-sm bg-accent" />
                <span className="meter-bar meter-3 h-3.5 w-0.5 rounded-sm bg-accent" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-fg-primary">{nowPlaying.title}</div>
                <div className="truncate text-xs text-fg-muted">
                  {nowPlaying.artist || 'Teraz gra'}
                </div>
              </div>
            </button>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => openSettings('share')}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-card text-xs text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary"
            >
              <Wifi className="h-3.5 w-3.5" strokeWidth={1.5} />
              Link
            </button>
            <button
              type="button"
              onClick={() => openSettings('trip')}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-card text-xs text-fg-secondary transition-colors duration-150 hover:border-line-strong hover:text-fg-primary"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
              Opcje
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile header + top navigation */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface-deep/95 backdrop-blur-sm lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex min-w-0 items-center gap-2.5"
          >
            <BrandMark />
            <div className="min-w-0 text-left">
              <div className="font-display text-sm font-medium leading-none text-fg-primary">
                Wypad
              </div>
              <div className="mt-1 truncate text-xs leading-none text-fg-muted">
                {state.tripMeta.title}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${liveConnected ? 'bg-accent' : 'bg-fg-muted'}`}
              title={liveConnected ? 'Live' : 'Offline'}
            />
            <button
              type="button"
              onClick={() => openSettings('share')}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-card text-fg-secondary active:scale-[0.97]"
              aria-label="Udostępnij w Wi-Fi"
            >
              <Wifi className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => openSettings('trip')}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-card text-fg-secondary active:scale-[0.97]"
              aria-label="Ustawienia"
            >
              <Settings className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <nav className="border-t border-line px-2 py-1.5">
          <div className="grid grid-cols-5 gap-1">
            {mobilePrimaryNav.map((id) => {
              const item = NAV_ITEMS.find((n) => n.id === id)!;
              const Icon = item.icon;
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(id)}
                  className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] transition-colors duration-150 ${
                    active ? 'bg-surface-raised font-medium text-fg-primary' : 'text-fg-muted'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] ${active ? 'text-accent' : 'text-fg-muted'}`}
                    strokeWidth={1.5}
                  />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMoreDrawerOpen(true)}
              className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] transition-colors duration-150 ${
                !mobilePrimaryNav.includes(activeView)
                  ? 'bg-surface-raised font-medium text-fg-primary'
                  : 'text-fg-muted'
              }`}
            >
              <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.5} />
              <span>Więcej</span>
            </button>
          </div>
        </nav>
      </header>

      {/* Main content */}
      <main className="min-h-screen pb-12 lg:ml-60">
        <div key={activeView} className="view-enter mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={navigate}
              onOpenSettings={openSettings}
              onNextTrack={handleNextTrack}
            />
          )}
          {activeView === 'music' && (
            <MusicView
              tracks={state.tracks}
              participants={state.participants}
              onRefresh={fetchState}
              onToast={pushToast}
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

      {/* Mobile more drawer */}
      {moreDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMoreDrawerOpen(false)}
        >
          <div
            className="safe-pb w-full rounded-t-2xl border-t border-line-strong bg-surface-card p-5 pt-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-base font-medium text-fg-primary">Moduły</span>
              <button
                type="button"
                onClick={() => setMoreDrawerOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-fg-muted"
                aria-label="Zamknij"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.filter((n) => !mobilePrimaryNav.includes(n.id)).map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex h-12 items-center gap-2.5 rounded-lg border px-3 text-sm transition-colors duration-150 active:scale-[0.98] ${
                      active
                        ? 'border-line-strong bg-surface-raised font-medium text-fg-primary'
                        : 'border-line bg-surface-page text-fg-secondary'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-fg-muted'}`}
                      strokeWidth={1.5}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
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
