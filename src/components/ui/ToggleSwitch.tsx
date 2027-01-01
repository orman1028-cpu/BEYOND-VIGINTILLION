interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  id?: string;
  testId?: string;
  showStateText?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  id,
  testId,
  showStateText = true,
}: ToggleSwitchProps) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <button
        id={id}
        type="button"
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
          checked
            ? 'border-[var(--accent-gold)] bg-[color-mix(in_srgb,var(--accent-gold)_25%,transparent)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 transform transition-transform duration-150 ${
            checked
              ? 'translate-x-5 bg-[var(--accent-gold-bright)]'
              : 'translate-x-1 bg-[var(--text-muted)]'
          }`}
        />
      </button>
      {showStateText && (
        <span className="w-7 text-xs font-mono tabular-nums text-neutral-300">
          {checked ? 'On' : 'Off'}
        </span>
      )}
    </div>
  );
}
