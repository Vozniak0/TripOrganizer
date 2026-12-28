import type { Participant } from '../../types';

interface PersonPickerProps {
  label?: string;
  value: string;
  onChange: (val: string) => void;
  participants: Participant[];
  placeholder?: string;
  required?: boolean;
}

export function PersonPicker({
  label,
  value,
  onChange,
  participants,
  placeholder = 'Imię',
  required = false,
}: PersonPickerProps) {
  return (
    <div className="space-y-2">
      {label && (
        <label className="block text-xs font-medium text-fg-secondary">
          {label}
          {required && <span className="ml-1 text-accent">*</span>}
        </label>
      )}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="min-h-11 w-full rounded-lg border border-line bg-surface-page px-3 text-base text-fg-primary placeholder:text-fg-muted outline-none transition-colors duration-150 focus:border-line-strong focus-visible:ring-1 focus-visible:ring-accent md:min-h-9 md:text-sm"
      />
      {participants.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {participants.map((p) => {
            const active = value.trim().toLowerCase() === p.name.toLowerCase();
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange(p.name)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors duration-150 active:scale-[0.98] md:min-h-7 md:px-2.5 md:text-xs ${
                  active
                    ? 'border-accent-line bg-accent-soft text-fg-primary'
                    : 'border-line bg-surface-page text-fg-secondary hover:border-line-strong hover:text-fg-primary'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                {p.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
