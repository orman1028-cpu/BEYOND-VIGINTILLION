import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BvMetric, type BvMetricTone } from './SurfaceKit';
import { InfoPopover } from './Tooltip';

export type MetricTone = 'default' | 'gold' | 'operational' | 'warning' | 'critical' | 'info';

interface TelemetryMetricProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  sublabel?: ReactNode;
  delta?: string;
  tone?: MetricTone;
  align?: 'left' | 'right';
  compact?: boolean;
  boxed?: boolean;
  infoPopover?: {
    title: string;
    description: string;
    bullets?: readonly string[];
  };
  className?: string;
}

const METRIC_TONE: Record<MetricTone, BvMetricTone> = {
  default: 'default',
  gold: 'gold',
  operational: 'operational',
  warning: 'warning',
  critical: 'critical',
  info: 'info',
};

export function TelemetryMetric({
  label,
  value,
  icon,
  sublabel,
  delta,
  tone = 'default',
  align = 'left',
  compact = false,
  boxed = true,
  infoPopover,
  className = '',
}: TelemetryMetricProps) {
  const valueClass = compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl';
  return (
    <div className={`min-w-0 ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}>
      <BvMetric
        label={label}
        value={value}
        icon={icon}
        detail={
          <>
            {delta && <span className="mr-2" data-bv-delta>{delta}</span>}
            {sublabel}
          </>
        }
        tone={METRIC_TONE[tone]}
        valueStyle="led"
        surface={boxed}
        variant={boxed ? 'surface' : 'quiet'}
        density={compact ? 'compact' : 'comfortable'}
        align={align}
        valueClassName={valueClass}
      />
      {infoPopover && (
        <div className="mt-1">
          <InfoPopover
            title={infoPopover.title}
            description={infoPopover.description}
            bullets={infoPopover.bullets}
            align={align === 'right' ? 'right' : 'left'}
          />
        </div>
      )}
    </div>
  );
}
