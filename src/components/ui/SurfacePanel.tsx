import type { ReactNode } from 'react';
import { BvSurface } from './SurfaceKit';
import { cn } from '../../lib/cn';

interface SurfacePanelProps {
  children: ReactNode;
  tone?: 'surface' | 'inset' | 'elevated';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
}

const DENSITY = {
  none: 'none',
  sm: 'compact',
  md: 'comfortable',
  lg: 'spacious',
} as const;

export function SurfacePanel({
  children,
  tone = 'surface',
  padding = 'md',
  className = '',
}: SurfacePanelProps) {
  const variant = tone === 'elevated' ? 'raised' : tone;
  return (
    <BvSurface variant={variant} density={DENSITY[padding]} data-tone={tone} className={cn("bv-panel", className)}>
      {children}
    </BvSurface>
  );
}
