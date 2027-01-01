import type { HTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';

export type BvSurfaceVariant =
  | 'quiet'
  | 'surface'
  | 'inset'
  | 'raised'
  | 'feature'
  | 'operational'
  | 'warning'
  | 'critical';

export type BvSurfaceDensity = 'none' | 'compact' | 'comfortable' | 'spacious';

interface SurfaceStyleProps {
  variant?: BvSurfaceVariant;
  density?: BvSurfaceDensity;
  interactive?: boolean;
}

function surfaceClassNames({
  variant = 'surface',
  density = 'comfortable',
  interactive = false,
}: SurfaceStyleProps) {
  return cn(
    'bv-surface',
    `bv-surface--${variant}`,
    `bv-surface--${density}`,
    interactive && 'bv-surface--interactive'
  );
}

export interface BvSurfaceProps
  extends HTMLAttributes<HTMLDivElement>,
    SurfaceStyleProps {
  children: ReactNode;
}

export function BvSurface({
  children,
  variant = 'surface',
  density = 'comfortable',
  interactive = false,
  className,
  ...rest
}: BvSurfaceProps) {
  return (
    <div
      {...rest}
      data-bv-surface="true"
      data-bv-variant={variant}
      data-bv-interactive={interactive ? 'true' : undefined}
      className={cn(surfaceClassNames({ variant, density, interactive }), className)}
    >
      {children}
    </div>
  );
}

export interface BvCardProps extends BvSurfaceProps {}

export function BvCard({ className, ...props }: BvCardProps) {
  return (
    <BvSurface
      {...props}
      data-bv-card="true"
      className={cn('bv-card', className)}
    />
  );
}

export interface BvModuleFrameProps extends HTMLAttributes<HTMLDivElement> {
  moduleId: string;
}

export function BvModuleFrame({
  moduleId,
  children,
  className,
  ...rest
}: BvModuleFrameProps) {
  return (
    <div
      {...rest}
      data-bv-module-root="true"
      data-bv-module-id={moduleId}
      className={cn('bv-module-root min-w-0', className)}
    >
      {children}
    </div>
  );
}

export interface BvSectionProps
  extends HTMLAttributes<HTMLElement>,
    SurfaceStyleProps {
  title?: string;
  kicker?: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  children?: ReactNode;
  surface?: boolean;
}

export function BvSection({
  title,
  kicker,
  description,
  icon: Icon,
  actions,
  children,
  surface = true,
  variant = 'surface',
  density = 'comfortable',
  interactive = false,
  className,
  ...rest
}: BvSectionProps) {
  const hasHeading = Boolean(title || kicker || description || Icon || actions);
  return (
    <section
      {...rest}
      data-bv-section="true"
      data-bv-variant={surface ? variant : 'quiet'}
      className={cn(
        surface ? surfaceClassNames({ variant, density, interactive }) : 'bv-section--open',
        'bv-section',
        className
      )}
    >
      {hasHeading && (
        <header className="bv-section__header">
          <div className="bv-section__identity">
            {Icon && (
              <span className="bv-section__icon" aria-hidden="true">
                <Icon />
              </span>
            )}
            <div className="bv-section__titles">
              {kicker && <div className="bv-section__kicker">{kicker}</div>}
              {title && <h2 className="bv-section__title">{title}</h2>}
              {description && <p className="bv-section__description">{description}</p>}
            </div>
          </div>
          {actions && <div className="bv-section__actions">{actions}</div>}
        </header>
      )}
      {children && <div className="bv-section__content">{children}</div>}
    </section>
  );
}

export type BvMetricTone = 'default' | 'info' | 'gold' | 'operational' | 'warning' | 'critical';

export interface BvMetricProps extends SurfaceStyleProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  detail?: ReactNode;
  tone?: BvMetricTone;
  valueStyle?: 'led' | 'plain';
  surface?: boolean;
  align?: 'left' | 'right';
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
}

const METRIC_TONE_CLASS: Record<BvMetricTone, string> = {
  default: 'bv-metric--default',
  info: 'bv-metric--info',
  gold: 'bv-metric--gold',
  operational: 'bv-metric--operational',
  warning: 'bv-metric--warning',
  critical: 'bv-metric--critical',
};

export function BvMetric({
  label,
  value,
  icon: Icon,
  detail,
  tone = 'default',
  valueStyle = 'led',
  surface = false,
  align = 'left',
  variant = 'quiet',
  density = 'compact',
  className,
  labelClassName,
  valueClassName,
}: BvMetricProps) {
  return (
    <div
      data-bv-metric
      data-bv-variant={surface ? variant : 'quiet'}
      className={cn(
        surfaceClassNames({ variant: surface ? variant : 'quiet', density }),
        'bv-metric',
        METRIC_TONE_CLASS[tone],
        align === 'right' && 'bv-metric--align-right',
        className
      )}
    >
      {Icon && (
        <span className="bv-metric__icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <span className={cn('bv-metric__label', labelClassName)}>{label}</span>
      <div className={cn('bv-metric__value', valueStyle === 'led' && 'bv-led-value', valueClassName)}>
        {value}
      </div>
      {detail && <div className="bv-metric__detail">{detail}</div>}
    </div>
  );
}

export interface BvListItemProps extends HTMLAttributes<HTMLDivElement> {
  icon?: LucideIcon;
  label: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
}

export function BvListItem({
  icon: Icon,
  label,
  description,
  trailing,
  selected = false,
  disabled = false,
  className,
  ...rest
}: BvListItemProps) {
  return (
    <div
      {...rest}
      data-bv-list-item="true"
      data-selected={selected ? 'true' : undefined}
      data-disabled={disabled ? 'true' : undefined}
      className={cn('bv-list-item', selected && 'bv-list-item--selected', disabled && 'bv-list-item--disabled', className)}
    >
      {Icon && (
        <span className="bv-list-item__icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <span className="bv-list-item__body">
        <span className="bv-list-item__label">{label}</span>
        {description && <span className="bv-list-item__description">{description}</span>}
      </span>
      {trailing && <span className="bv-list-item__trailing">{trailing}</span>}
    </div>
  );
}

export interface BvSurfaceGridProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  columns?: 1 | 2 | 3 | 4;
  gap?: 'tight' | 'normal' | 'relaxed';
}

export function BvSurfaceGrid({
  children,
  columns = 2,
  gap = 'normal',
  className,
  ...rest
}: BvSurfaceGridProps) {
  return (
    <div
      {...rest}
      data-bv-surface-grid="true"
      data-columns={columns}
      data-gap={gap}
      className={cn('bv-surface-grid', className)}
    >
      {children}
    </div>
  );
}
