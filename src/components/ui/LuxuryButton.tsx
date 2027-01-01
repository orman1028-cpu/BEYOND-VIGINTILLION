import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const luxuryButtonVariants = cva(
  'bv-button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[8px] border-0 bg-white/[0.025] font-normal tracking-[0.005em] text-center text-[var(--text-primary)] shadow-none max-w-full min-w-0 transition-[transform,background-color,color,opacity] duration-160 ease-[cubic-bezier(0.22,1,0.36,1)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap select-none',
  {
    variants: {
      variant: {
        gold: 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] font-semibold hover:bg-[var(--accent-gold-bright)]',
        obsidian: 'bg-white/[0.04] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-white/[0.08] hover:border-[var(--border-gold)]',
        outline: 'bg-transparent border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--control-hover)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]',
        ghost: 'bg-transparent text-[var(--text-secondary)] hover:bg-white/[0.05] hover:text-[var(--text-primary)]',
        emerald: 'bg-[#D4AF37]/12 border border-[#735D24] text-[#E8C875] hover:bg-[#D4AF37]/20',
        danger: 'bg-[#1C1C1E] border border-[#FFFFFF]/45 text-[#FFFFFF] font-semibold hover:bg-[#27272A] hover:border-[#FFFFFF]',
      },
      size: {
        xs: 'min-h-9 px-2.5 py-1.5 text-xs',
        sm: 'min-h-10 px-3.5 py-2 text-xs',
        md: 'min-h-11 px-4.5 py-2.5 text-sm',
        lg: 'min-h-12 px-6 py-3 text-sm',
      },
    },
    defaultVariants: {
      variant: 'outline',
      size: 'md',
    },
  }
);

export interface LuxuryButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof luxuryButtonVariants> {}

export const LuxuryButton = forwardRef<HTMLButtonElement, LuxuryButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-bv-control="button"
      data-bv-size={size ?? 'md'}
      data-bv-variant={variant ?? 'outline'}
      className={cn(luxuryButtonVariants({ variant, size }), className)}
      {...props}
    />
  )
);

LuxuryButton.displayName = 'LuxuryButton';

export { luxuryButtonVariants };
