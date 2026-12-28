interface LedBarProps {
  pct: number;
  segments?: number;
  active?: boolean;
  label?: string;
  className?: string;
}

export function LedBar({ pct, segments = 10, active = true, label, className = '' }: LedBarProps) {
  const clamped = Math.max(0, Math.min(100, pct));
  const litCount = Math.round((clamped / 100) * segments);

  return (
    <div
      className={`flex gap-1 ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }).map((_, i) => {
        const isOn = i < litCount;
        return (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-[2px] transition-colors duration-200 ${
              isOn
                ? active
                  ? 'bg-accent'
                  : 'bg-fg-muted/70'
                : 'bg-surface-raised'
            }`}
          />
        );
      })}
    </div>
  );
}
