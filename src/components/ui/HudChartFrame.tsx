import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BvSection } from './SurfaceKit';
import { cn } from '../../lib/cn';
import { StatusLED, type StatusLEDTone } from './StatusLED';

interface HudChartFrameProps {
  title: string;
  kicker?: string;
  subtitle?: string;
  icon?: LucideIcon;
  readout?: ReactNode;
  status?: { tone: StatusLEDTone; label: string; live?: boolean };
  legend?: ReactNode;
  footer?: ReactNode;
  brackets?: boolean;
  children: ReactNode;
  className?: string;
}

export function HudChartFrame({
  title,
  kicker,
  subtitle,
  icon,
  readout,
  status,
  legend,
  footer,
  brackets = false,
  children,
  className = '',
}: HudChartFrameProps) {
  const actions = (
    <>
      {status && <StatusLED tone={status.tone} label={status.label} live={status.live} boxed={false} />}
      {readout && <span className="bv-led-value bv-chart-readout">{readout}</span>}
    </>
  );

  return (
    <BvSection
      title={title}
      kicker={kicker}
      description={subtitle}
      icon={icon}
      actions={status || readout ? actions : undefined}
      variant="surface"
      density="comfortable"
      className={cn('hud-panel', className)}
      data-hud-chart-frame
      data-brackets={brackets ? 'true' : undefined}
    >
      {legend && <div className="bv-chart-legend">{legend}</div>}
      <div className="min-w-0">{children}</div>
      {footer && <footer className="bv-chart-footer">{footer}</footer>}
    </BvSection>
  );
}
