import React from 'react';
import { Clock } from 'lucide-react';

export type TimerRootVariant = 'default' | 'active' | 'positive' | 'outline';
export type TimerSize = 'sm' | 'md' | 'lg';

interface TimerRootProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: TimerRootVariant;
  size?: TimerSize;
}

const ROOT_VARIANT_CLASSES: Record<TimerRootVariant, string> = {
  default:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)] shadow-[var(--surface-highlight)]',
  active:
    'bg-[var(--bg-surface)] text-[var(--accent-ink)] border-[var(--accent-border)] shadow-[var(--surface-highlight)]',
  positive:
    'bg-[var(--positive-tint)] text-[var(--positive)] border-[var(--positive-border)] shadow-[var(--surface-highlight)]',
  outline:
    'bg-[var(--bg-page)] text-[var(--text-primary)] border-[var(--border-hairline)]',
};

const ROOT_SIZE_CLASSES: Record<TimerSize, string> = {
  sm: 'h-7 px-2.5 gap-1.5 text-xs',
  md: 'h-8 px-3 gap-2 text-sm',
  lg: 'h-9 px-3.5 gap-2 text-base',
};

const ICON_SIZE_CLASSES: Record<TimerSize, string> = {
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-4 h-4',
};

const DISPLAY_SIZE_CLASSES: Record<TimerSize, string> = {
  sm: 'text-xs',
  md: 'text-base',
  lg: 'text-lg',
};

/**
 * Compound timer primitives adapted from 21st.dev's cult-ui Timer (id 19154)
 * and mapped onto Assignable's Cobalt Light + Graphite Dark tokens.
 */
export const TimerRoot = React.forwardRef<HTMLDivElement, TimerRootProps>(
  (
    { variant = 'default', size = 'md', className = '', children, ...props },
    ref,
  ) => (
    <div
      ref={ref}
      role="timer"
      aria-live="polite"
      aria-atomic="true"
      className={`inline-flex items-center rounded-full border font-medium transition-colors duration-150 ease-craft ${ROOT_VARIANT_CLASSES[variant]} ${ROOT_SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </div>
  ),
);
TimerRoot.displayName = 'TimerRoot';

interface TimerIconProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: TimerSize;
  running?: boolean;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number | string }>;
}

export const TimerIcon = React.forwardRef<HTMLDivElement, TimerIconProps>(
  (
    {
      size = 'md',
      running = false,
      icon: Icon = Clock,
      className = '',
      ...props
    },
    ref,
  ) => (
    <div
      ref={ref}
      className={`relative inline-flex items-center justify-center shrink-0 ${ICON_SIZE_CLASSES[size]} ${
        running ? 'motion-safe:animate-[spin_6s_linear_infinite]' : ''
      } ${className}`}
      aria-hidden="true"
      {...props}
    >
      <Icon className="w-full h-full" strokeWidth={1.65} />
    </div>
  ),
);
TimerIcon.displayName = 'TimerIcon';

interface TimerDisplayProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: TimerSize;
  time: string;
  label?: string;
}

export const TimerDisplay = React.forwardRef<HTMLDivElement, TimerDisplayProps>(
  ({ size = 'md', time, label, className = '', ...props }, ref) => (
    <div
      ref={ref}
      aria-label={label ?? `Timer: ${time}`}
      className={`font-mono tabular font-semibold tracking-tight leading-none ${DISPLAY_SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {time}
    </div>
  ),
);
TimerDisplay.displayName = 'TimerDisplay';
