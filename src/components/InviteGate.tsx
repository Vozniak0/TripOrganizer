import { useState } from 'react';
import { Lock } from 'lucide-react';

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/join\/([^/?#\s]+)/);
  if (match) return match[1];
  return trimmed;
}

export function InviteGate() {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = extractToken(value);
    if (!token) {
      setError('Wklej link zaproszenia lub kod z grupy');
      return;
    }
    window.location.href = `/join/${encodeURIComponent(token)}`;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4 py-12">
      <div className="view-enter w-full max-w-md rounded-2xl border border-line-strong bg-surface-card p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-raised text-fg-secondary">
            <Lock className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="font-display text-lg font-medium text-fg-primary">
              Prywatny wyjazd
            </h1>
            <p className="text-xs text-fg-muted">Dostęp przez link zaproszenia</p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-fg-secondary">
          Otwórz pełny link zaproszenia wysłany przez organizatora albo wklej go poniżej, aby uzyskać dostęp na tym urządzeniu.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <div>
            <label htmlFor="invite-input" className="mb-1.5 block text-xs text-fg-secondary">
              Link lub kod zaproszenia
            </label>
            <input
              id="invite-input"
              type="text"
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError('');
              }}
              placeholder="https://.../join/..."
              className="min-h-11 w-full rounded-lg border border-line bg-surface-page px-3 text-base text-fg-primary placeholder:text-fg-muted outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-10 md:text-sm"
            />
            {error && <p className="mt-1.5 text-xs text-negative">{error}</p>}
          </div>

          <button
            type="submit"
            className="min-h-11 w-full rounded-lg bg-fg-primary text-sm font-medium text-surface-deep transition-colors duration-150 hover:bg-white active:scale-[0.98] md:min-h-10"
          >
            Wejdź do wyjazdu
          </button>
        </form>
      </div>
    </div>
  );
}
