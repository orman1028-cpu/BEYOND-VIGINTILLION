interface HairlineDividerProps {
  variant?: 'subtle' | 'gold';
  className?: string;
}

export function HairlineDivider({ variant = 'subtle', className = '' }: HairlineDividerProps) {
  if (variant === 'gold') {
    return <div role="separator" className={`hud-hairline ${className}`} />;
  }
  return (
    <div
      role="separator"
      style={{ backgroundColor: 'var(--border-subtle)' }}
      className={`h-px w-full ${className}`}
    />
  );
}
