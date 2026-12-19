import React from 'react';
import { Check } from 'lucide-react';

interface AnimatedCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  tabIndex?: number;
  className?: string;
}

/**
 * Tactile checklist checkbox adapted from 21st.dev's Checkbox Todo List (id 29294)
 * using Assignable's Cobalt Light + Graphite Dark CSS tokens.
 */
export const AnimatedCheckbox: React.FC<AnimatedCheckboxProps> = ({
  checked,
  onToggle,
  ariaLabel,
  size = 'md',
  tabIndex,
  className = '',
}) => {
  const sizeClass = size === 'sm' ? 'w-4 h-4 rounded-[5px]' : 'w-[17px] h-[17px] rounded-[5px]';

  return (
    <button
      type="button"
      role="checkbox"
      tabIndex={tabIndex}
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={`inline-flex items-center justify-center shrink-0 border active:scale-[0.9] transition-[background-color,border-color,transform] duration-150 ease-craft ${sizeClass} ${
        checked
          ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--accent-highlight)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
      } ${className}`}
    >
      <Check
        className={`w-3 h-3 transition-[transform,opacity] duration-150 ease-craft ${
          checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
        }`}
        strokeWidth={2.5}
      />
    </button>
  );
};

interface AnimatedStrikeTextProps {
  text: string;
  completed: boolean;
  className?: string;
}

/**
 * Multi-line-safe animated strike-through text transition adapted from 21st.dev (id 29294).
 */
export const AnimatedStrikeText: React.FC<AnimatedStrikeTextProps> = ({
  text,
  completed,
  className = '',
}) => (
  <span
    className={`strike-animate ${
      completed
        ? 'strike-animate-done text-[var(--text-muted)]'
        : 'text-[var(--text-primary)]'
    } ${className}`}
  >
    {text}
  </span>
);

interface ChecklistCounterPillProps {
  completed: number;
  total: number;
  suffix?: string;
  className?: string;
}

export const ChecklistCounterPill: React.FC<ChecklistCounterPillProps> = ({
  completed,
  total,
  suffix = 'done',
  className = '',
}) => {
  const allDone = total > 0 && completed === total;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-mono tabular font-medium transition-colors duration-200 ease-craft ${
        allDone
          ? 'border-[var(--positive-border)] bg-[var(--positive-tint)] text-[var(--positive)]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)]'
      } ${className}`}
    >
      <span>
        {completed}/{total}
      </span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
};
