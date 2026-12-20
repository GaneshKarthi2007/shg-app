import { useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatShortDate } from '../../lib/format';

interface IndianDateInputProps {
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  disabled?: boolean;
  snapToTenth?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * Displays dates strictly in Indian format (dd/mm/yyyy) on every phone & browser,
 * while opening the native calendar picker when tapped.
 * Optionally snaps any chosen date to the 10th of the selected month.
 */
export function IndianDateInput({
  value,
  onChange,
  disabled = false,
  snapToTenth = false,
  placeholder = 'dd/mm/yyyy',
  className = '',
}: IndianDateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleOpen = () => {
    if (disabled) return;
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback to focus/click below
      }
    }
    el.focus();
  };

  const handleChange = (raw: string) => {
    if (!raw) {
      onChange('');
      return;
    }
    if (snapToTenth) {
      const m = raw.match(/^(\d{4})-(\d{2})-/);
      if (m) {
        onChange(`${m[1]}-${m[2]}-10`);
        return;
      }
    }
    onChange(raw);
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-surface-border bg-white px-3 text-left text-sm font-semibold tabular-nums text-ink-primary transition-colors hover:border-brand-border disabled:bg-surface-muted disabled:text-ink-secondary"
      >
        <span className={value ? 'text-ink-primary' : 'text-ink-muted'}>
          {value ? formatShortDate(value) : placeholder}
        </span>
        <CalendarDays className="h-4 w-4 shrink-0 text-brand dark:text-brand-dark" aria-hidden="true" />
      </button>

      <input
        ref={inputRef}
        type="date"
        disabled={disabled}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
    </div>
  );
}

