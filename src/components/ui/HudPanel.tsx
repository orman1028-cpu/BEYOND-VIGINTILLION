import type { ReactNode } from 'react';
import { BvSection, type BvSurfaceVariant } from './SurfaceKit';
import { cn } from '../../lib/cn';
import { StatusLED, type StatusLEDTone } from './StatusLED';

interface HudPanelProps {
  children: ReactNode;
  kicker?: string;
  title?: string;
  subtitle?: string;
  status?: { tone: StatusLEDTone; label: string; live?: boolean };
  actions?: ReactNode;
  variant?: 'default' | 'gold' | 'operational' | 'warning' | 'critical';
  brackets?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
}

const VARIANT: Record<NonNullable<HudPanelProps['variant']>, BvSurfaceVariant> = {
  default: 'surface',
  gold: 'feature',
  operational: 'operational',
  warning: 'warning',
  critical: 'critical',
};

const DENSITY = {
  none: 'none',
  sm: 'compact',
  md: 'comfortable',
  lg: 'spacious',
} as const;

export function HudPanel({
  children,
  kicker,
  title,
  subtitle,
  status,
  actions,
  variant = 'default',
  brackets = false,
  padding = 'md',
  className = '',
}: HudPanelProps) {
  const headerActions = (
    <>
      {status && <StatusLED tone={status.tone} label={status.label} live={status.live} boxed={false} />}
      {actions}
    </>
  );

  return (
    <BvSection
      kicker={kicker}
      title={title}
      description={subtitle}
      actions={status || actions ? headerActions : undefined}
      variant={VARIANT[variant]}
      density={DENSITY[padding]}
      className={cn('hud-panel', className)}
      data-hud-panel
      data-brackets={brackets ? 'true' : undefined}
    >
      {children}
    </BvSection>
  );
}
