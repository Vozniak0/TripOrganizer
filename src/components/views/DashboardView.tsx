import { SkipForward } from 'lucide-react';
import type { AppState, ViewId } from '../../types';
import {
  formatDatePl,
  formatPlnFromGrosz,
  formatRelativeTime,
  getTripCountdown,
  initials,
} from '../../lib/client';

interface DashboardViewProps {
  state: AppState;
  onNavigate: (view: ViewId) => void;
  onOpenSettings: (tab?: 'trip' | 'share' | 'data') => void;
  onNextTrack: () => void;
}

export function DashboardView({
  state,
  onNavigate,
  onOpenSettings,
  onNextTrack,
}: DashboardViewProps) {
  const { tripMeta, participants, tracks, settlementSummary, packingItems, scheduleItems, polls, activity } = state;
  const countdown = getTripCountdown(tripMeta.start_date, tripMeta.end_date);
  const nowPlaying = tracks.find((t) => t.status === 'playing');
  const queuedCount = tracks.filter((t) => t.status === 'queued').length;
  const sharedPacking = packingItems.filter((i) => i.scope === 'shared');
  const packedSharedCount = sharedPacking.filter((i) => i.checked).length;
  const packedPct = sharedPacking.length > 0 ? Math.round((packedSharedCount / sharedPacking.length) * 100) : 0;
  const activePoll = polls.find((p) => !p.closed);
  const nextEvents = scheduleItems.slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col gap-5 border-b border-line pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-muted">
            {tripMeta.start_date && (
              <span className="tabular">
                {formatDatePl(tripMeta.start_date)}
                {tripMeta.end_date && tripMeta.end_date !== tripMeta.start_date
                  ? ` – ${formatDatePl(tripMeta.end_date)}`
                  : ''}
              </span>
            )}
            {tripMeta.start_date && tripMeta.location && <span className="text-line-strong">·</span>}
            {tripMeta.location && <span>{tripMeta.location}</span>}
          </div>

          <h1 className="font-display text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-fg-primary sm:text-[36px]">
            {tripMeta.title}
          </h1>

          {tripMeta.description && (
            <p className="max-w-xl text-sm leading-relaxed text-fg-secondary">
              {tripMeta.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('music')}
            className="h-9 rounded-lg bg-fg-primary px-4 text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98]"
          >
            Wrzuć utwór
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="h-9 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-fg-primary shadow-inset-top transition-colors duration-150 hover:bg-surface-hover active:scale-[0.98]"
          >
            Dodaj wydatek
          </button>
          <button
            type="button"
            onClick={() => onOpenSettings('share')}
            className="h-9 rounded-lg px-3 text-sm text-fg-secondary transition-colors duration-150 hover:text-fg-primary"
          >
            Udostępnij
          </button>
        </div>
      </header>

      {/* Compact stat row — numbers only, one height */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface-card p-4 text-left transition-colors duration-150 hover:border-line-strong sm:p-5"
        >
          <span className="text-xs text-fg-muted">{countdown.label}</span>
          <span
            className={`mt-2.5 font-display text-2xl font-medium leading-none tabular sm:mt-3 sm:text-[28px] ${
              countdown.state === 'ongoing' ? 'text-accent' : 'text-fg-primary'
            }`}
          >
            {countdown.value}
          </span>
          <span className="mt-2 text-xs text-fg-muted tabular sm:mt-2.5">
            {participants.length} osób w ekipie
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface-card p-4 text-left transition-colors duration-150 hover:border-line-strong sm:p-5"
        >
          <span className="text-xs text-fg-muted">Wydatki razem</span>
          <span className="mt-2.5 truncate font-mono text-lg font-medium leading-none tracking-[-0.01em] text-fg-primary tabular sm:mt-3 sm:text-[26px]">
            {formatPlnFromGrosz(settlementSummary.totalGrosz)}
          </span>
          <span className="mt-2 truncate text-xs text-fg-muted tabular sm:mt-2.5">
            {settlementSummary.transfers.length === 0
              ? 'Rozliczone'
              : `${settlementSummary.transfers.length} przelewów`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('music')}
          className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface-card p-4 text-left transition-colors duration-150 hover:border-line-strong sm:p-5"
        >
          <span className="text-xs text-fg-muted">W kolejce</span>
          <span className="mt-2.5 font-mono text-2xl font-medium leading-none text-fg-primary tabular sm:mt-3 sm:text-[28px]">
            {queuedCount}
          </span>
          <span className="mt-2 truncate text-xs text-fg-muted sm:mt-2.5">
            {nowPlaying ? nowPlaying.title : 'Brak utworu'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('packing')}
          className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface-card p-4 text-left transition-colors duration-150 hover:border-line-strong sm:p-5"
        >
          <span className="text-xs text-fg-muted">Spakowane wspólne</span>
          <span className="mt-2.5 font-mono text-2xl font-medium leading-none text-fg-primary tabular sm:mt-3 sm:text-[28px]">
            {packedPct}%
          </span>
          <span className="mt-2 text-xs text-fg-muted tabular sm:mt-2.5">
            {packedSharedCount} z {sharedPacking.length} rzeczy
          </span>
        </button>
      </section>

      {/* Asymmetric 2:1 main content */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Now Playing moment card */}
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-3.5 items-end gap-0.5">
                  <span className="meter-bar meter-1 h-3.5 w-0.5 rounded-sm bg-accent" />
                  <span className="meter-bar meter-2 h-3.5 w-0.5 rounded-sm bg-accent" />
                  <span className="meter-bar meter-3 h-3.5 w-0.5 rounded-sm bg-accent" />
                </div>
                <span className="text-xs font-medium text-fg-secondary">Teraz gra</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('music')}
                className="text-xs text-fg-muted transition-colors duration-150 hover:text-fg-primary"
              >
                Otwórz kolejkę
              </button>
            </div>

            {nowPlaying ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-xl font-medium text-fg-primary">
                    {nowPlaying.title}
                  </h2>
                  <p className="mt-1 truncate text-sm text-fg-secondary">
                    {nowPlaying.artist || 'Nieznany wykonawca'}
                    <span className="mx-2 text-fg-muted">·</span>
                    <span className="text-fg-muted">dodał(a) {nowPlaying.added_by}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNextTrack}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-3.5 text-xs font-medium text-fg-primary shadow-inset-top transition-colors duration-150 hover:bg-surface-hover active:scale-[0.98]"
                >
                  <SkipForward className="h-4 w-4 text-fg-secondary" strokeWidth={1.5} />
                  Następny
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 text-sm text-fg-secondary">
                <span>Kolejka jest pusta</span>
                <button
                  type="button"
                  onClick={() => onNavigate('music')}
                  className="h-8 rounded-lg border border-line-strong bg-surface-raised px-3 text-xs font-medium text-fg-primary"
                >
                  Dodaj utwór
                </button>
              </div>
            )}
          </section>

          {/* Settlements table-style block */}
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-fg-primary">Kto komu ile</h2>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="text-xs text-fg-muted transition-colors duration-150 hover:text-fg-primary"
              >
                Wszystkie wydatki
              </button>
            </div>
            {settlementSummary.transfers.length > 0 ? (
              <div className="divide-y divide-line">
                {settlementSummary.transfers.slice(0, 5).map((tr, i) => (
                  <div
                    key={`${tr.fromName}-${tr.toName}-${i}`}
                    className="flex h-11 items-center justify-between gap-4 text-sm"
                  >
                    <div className="truncate text-fg-secondary">
                      <span className="font-medium text-fg-primary">{tr.fromName}</span>
                      <span className="mx-2 text-fg-muted">→</span>
                      <span className="text-fg-primary">{tr.toName}</span>
                    </div>
                    <span className="shrink-0 font-mono text-sm text-fg-primary tabular">
                      {formatPlnFromGrosz(tr.amountGrosz)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-positive">Wszyscy są rozliczeni na zero</p>
            )}
          </section>

          {/* Schedule preview */}
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-fg-primary">Najbliższy plan</h2>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs text-fg-muted transition-colors duration-150 hover:text-fg-primary"
              >
                Pełny harmonogram
              </button>
            </div>
            {nextEvents.length > 0 ? (
              <div className="divide-y divide-line">
                {nextEvents.map((ev) => (
                  <div key={ev.id} className="flex items-baseline gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="w-24 shrink-0 font-mono text-xs text-fg-muted tabular">
                      <span className="text-fg-primary">{ev.time_start}</span>
                      <span className="ml-2">{formatDatePl(ev.day_date)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-fg-primary">{ev.title}</div>
                      {ev.location && (
                        <div className="mt-0.5 truncate text-xs text-fg-muted">{ev.location}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-fg-muted">Brak punktów w harmonogramie</p>
            )}
          </section>
        </div>

        {/* Narrower right column */}
        <div className="space-y-6">
          {/* Active Poll */}
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-fg-primary">Aktywna ankieta</h2>
              <button
                type="button"
                onClick={() => onNavigate('polls')}
                className="text-xs text-fg-muted transition-colors duration-150 hover:text-fg-primary"
              >
                Głosuj
              </button>
            </div>
            {activePoll ? (
              <div className="space-y-4">
                <p className="text-sm leading-snug text-fg-primary">{activePoll.question}</p>
                <div className="space-y-3">
                  {activePoll.options.map((opt) => {
                    const count = activePoll.counts[opt.id] || 0;
                    const pct =
                      activePoll.totalVotes > 0
                        ? Math.round((count / activePoll.totalVotes) * 100)
                        : 0;
                    const maxCount = Math.max(
                      0,
                      ...activePoll.options.map((o) => activePoll.counts[o.id] || 0),
                    );
                    const isLead = maxCount > 0 && count === maxCount;
                    return (
                      <div key={opt.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={isLead ? 'truncate text-fg-primary' : 'truncate text-fg-secondary'}>
                            {opt.label}
                          </span>
                          <span className="shrink-0 font-mono text-fg-muted tabular">{pct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-sm bg-surface-raised">
                          <div
                            className={`bar-fill h-full w-full rounded-sm ${
                              isLead ? 'bg-accent' : 'bg-fg-muted/50'
                            }`}
                            style={{ transform: `scaleX(${pct / 100})` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="text-xs text-fg-muted tabular">
                  {activePoll.totalVotes} głosów · {activePoll.uniqueVoters} osób
                </div>
              </div>
            ) : (
              <p className="text-sm text-fg-muted">Brak aktywnych ankiet</p>
            )}
          </section>

          {/* Crew list compact */}
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-fg-primary">Ekipa</h2>
              <button
                type="button"
                onClick={() => onNavigate('crew')}
                className="text-xs text-fg-muted transition-colors duration-150 hover:text-fg-primary"
              >
                Zarządzaj
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {participants.map((p) => (
                <div
                  key={p.id}
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-line bg-surface-page px-2.5 text-xs text-fg-secondary"
                >
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded text-[10px] font-medium text-surface-deep"
                    style={{ backgroundColor: p.color }}
                  >
                    {initials(p.name).slice(0, 1)}
                  </span>
                  <span className="text-fg-primary">{p.name}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Recent Activity */}
          <section className="rounded-xl border border-line bg-surface-card p-5">
            <h2 className="mb-4 text-sm font-medium text-fg-primary">Ostatnia aktywność</h2>
            {activity.length > 0 ? (
              <div className="divide-y divide-line">
                {activity.slice(0, 8).map((item) => (
                  <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-[13px] leading-snug text-fg-secondary">{item.summary}</p>
                    <p className="mt-1 font-mono text-xs text-fg-muted tabular">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-fg-muted">Brak aktywności</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
