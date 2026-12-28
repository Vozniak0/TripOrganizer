import { X } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  kind: 'success' | 'error' | 'info';
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-20 right-4 z-[60] flex max-w-sm flex-col gap-2 sm:bottom-6 sm:right-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="view-enter flex items-center gap-3 rounded-lg border border-line-strong bg-surface-raised px-3.5 py-2.5 text-[13px] text-fg-primary"
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              t.kind === 'error'
                ? 'bg-negative'
                : t.kind === 'success'
                  ? 'bg-positive'
                  : 'bg-fg-muted'
            }`}
          />
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-fg-muted transition-colors duration-150 hover:text-fg-primary"
            aria-label="Zamknij powiadomienie"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      ))}
    </div>
  );
}
