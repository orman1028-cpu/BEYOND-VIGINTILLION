import { AlertTriangle, CheckCircle2, Info, Minus, OctagonAlert } from 'lucide-react';

export type StatusLEDTone = 'operational' | 'warning' | 'critical' | 'info' | 'neutral';

interface StatusLEDProps {
  tone: StatusLEDTone;
  label: string;
  live?: boolean;
  showIcon?: boolean;
  size?: 'xs' | 'sm';
  boxed?: boolean;
  className?: string;
}

const TONE_VARS: Record<
  StatusLEDTone,
  { color: string; bg: string; border: string; Icon: typeof CheckCircle2 }
> = {
  operational: {
    color: 'var(--led-operational)',
    bg: 'var(--led-operational-bg)',
    border: 'var(--led-operational-border)',
    Icon: CheckCircle2,
  },
  warning: {
    color: 'var(--led-warning)',
    bg: 'var(--led-warning-bg)',
    border: 'var(--led-warning-border)',
    Icon: AlertTriangle,
  },
  critical: {
    color: 'var(--led-critical)',
    bg: 'var(--led-critical-bg)',
    border: 'var(--led-critical-border)',
    Icon: OctagonAlert,
  },
  info: {
    color: 'var(--led-info)',
    bg: 'var(--led-info-bg)',
    border: 'var(--led-info-border)',
    Icon: Info,
  },
  neutral: {
    color: 'var(--led-neutral)',
    bg: 'var(--led-neutral-bg)',
    border: 'var(--led-neutral-border)',
    Icon: Minus,
  },
};

export function StatusLED({
  tone,
  label,
  live = false,
  showIcon = false,
  size = 'xs',
  boxed = true,
  className = '',
}: StatusLEDProps) {
  const { color, bg, border, Icon } = TONE_VARS[tone];
  const textSize = size === 'sm' ? 'text-[11px] tracking-[0.04em] uppercase' : 'text-[10px] tracking-[0.04em] uppercase';

  return (
    <span
      role={live ? 'status' : undefined}
      data-status-led-tone={tone}
      style={{
        color,
        ...(boxed ? { backgroundColor: bg, borderColor: border } : {}),
      }}
      className={`inline-flex items-center gap-2 font-sans font-medium whitespace-nowrap tabular-nums rounded-full ${textSize} ${
        boxed ? 'border px-2.5 py-1' : ''
      } ${className}`}
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: color }}
        className="h-1.5 w-1.5 rounded-full shrink-0"
      />
      {(showIcon || tone !== 'neutral') && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}
