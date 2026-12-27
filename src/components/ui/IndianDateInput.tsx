import { useRef } from 'react';
import { CalendarDays } from 'lucide-react';

interface IndianDateInputProps {
  value: string; // YYYY-MM-DD (or YYYY-MM)
  onChange: (isoDate: string) => void;
  disabled?: boolean;
  snapToTenth?: boolean;
  placeholder?: string;
  className?: string;
}

function toYearMonth(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}` : '';
}

function formatMonthWithTenth(iso: string): string {
  const ym = toYearMonth(iso);
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return '';
  const d = new Date(y, m - 1, 10);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/**
 * Month & Year selector used across the entire app (no day selection needed).
 * Every selected month automatically maps to the 10th (e.g. 2026-12-10) and
 * displays cleanly as "10 Dec 2026".
 */
export function IndianDateInput({
  value,
  onChange,
  disabled = false,
  placeholder = 'MMM YYYY',
  className = '',
}: IndianDateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const ymValue = toYearMonth(value);
  const display = formatMonthWithTenth(value);

  const handleOpen = () => {
    if (disabled) return;
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback to focus below
      }
    }
    el.focus();
  };

  const handleChange = (rawYm: string) => {
    if (!rawYm) {
      onChange('');
      return;
    }
    const m = rawYm.match(/^(\d{4})-(\d{2})/);
    if (m) {
      onChange(`${m[1]}-${m[2]}-10`);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border border-surface-border bg-white px-3 text-left text-sm font-semibold tabular-nums text-ink-primary transition-colors hover:border-brand-border disabled:bg-surface-muted disabled:text-ink-secondary"
      >
        <span className={display ? 'text-ink-primary' : 'text-ink-muted'}>
          {display || placeholder}
        </span>
        <CalendarDays className="h-4 w-4 shrink-0 text-brand dark:text-brand-dark" aria-hidden="true" />
      </button>

      <input
        ref={inputRef}
        type="month"
        disabled={disabled}
        value={ymValue}
        onChange={(e) => handleChange(e.target.value)}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
    </div>
  );
}
