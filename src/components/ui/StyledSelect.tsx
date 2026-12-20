import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface StyledSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

interface StyledSelectProps<T extends string = string> {
  value: T;
  options: StyledSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * Custom styled dropdown matching the app's emerald card design in Light & Dark mode.
 */
export function StyledSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
}: StyledSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
          open
            ? 'border-brand bg-brand-light/40 ring-2 ring-brand/20'
            : 'border-surface-border bg-surface-bg/50 hover:border-brand-border'
        } disabled:opacity-60`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {selected?.icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand dark:text-brand-dark">
              {selected.icon}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink-primary">
              {selected?.label}
            </p>
            {selected?.description && (
              <p className="truncate text-[11px] text-ink-muted">
                {selected.description}
              </p>
            )}
          </div>
        </div>

        <ChevronDown
          className={`h-5 w-5 shrink-0 text-ink-secondary transition-transform duration-200 ${
            open ? 'rotate-180 text-brand dark:text-brand-dark' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-surface-border bg-surface-card p-1.5 shadow-xl"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-brand-light text-brand-dark'
                      : 'text-ink-primary hover:bg-surface-muted'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {opt.icon && (
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          isSelected
                            ? 'bg-brand text-white'
                            : 'bg-surface-muted text-ink-secondary'
                        }`}
                      >
                        {opt.icon}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{opt.label}</p>
                      {opt.description && (
                        <p className="truncate text-[11px] opacity-80">{opt.description}</p>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-brand dark:text-brand-dark" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

