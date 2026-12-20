const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an amount as Indian Rupees using en-IN digit grouping (e.g., ₹1,84,500).
 */
export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return showDecimals
    ? inrPreciseFormatter.format(safe)
    : inrFormatter.format(Math.round(safe));
}

/**
 * Formats any ISO date string (YYYY-MM-DD or timestamp) strictly as dd/mm/yyyy.
 */
export function formatShortDate(isoDate: string, _lang: 'ta' | 'en' = 'ta'): string {
  void _lang;
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Returns the next monthly auction date (always the 10th of every month).
 * Returns YYYY-MM-DD format so it works directly with <input type="date">.
 */
export function getNextAuctionDate(reference: Date = new Date()): string {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  const day = reference.getDate();

  const target =
    day <= 10 ? new Date(year, month, 10) : new Date(year, month + 1, 10);

  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Returns recent 10th-of-month auction dates (newest first) for quick selection.
 */
export function getRecentAuctionDates(count = 4, reference: Date = new Date()): string[] {
  const dates: string[] = [];
  const baseYear = reference.getFullYear();
  const baseMonth = reference.getMonth() + (reference.getDate() >= 10 ? 0 : -1);

  for (let i = 0; i < count; i += 1) {
    const d = new Date(baseYear, baseMonth - i, 10);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-10`);
  }
  return dates;
}

const TAMIL_CHAR_RE = /[\u0B80-\u0BFF]/;

/**
 * Splits mixed database text such as "மல்லிகை மகளிர் குழு (Malligai Women SHG)"
 * so English mode shows pure English and Tamil mode shows Tamil (without duplicate parentheticals).
 */
export function localizeMixedText(
  value: string | null | undefined,
  lang: 'ta' | 'en',
  fallback = '',
): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;

  const match = trimmed.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (match) {
    const first = match[1].trim();
    const second = match[2].trim();
    const firstHasTamil = TAMIL_CHAR_RE.test(first);
    const secondHasTamil = TAMIL_CHAR_RE.test(second);

    if (lang === 'en') {
      if (!secondHasTamil) return second;
      if (!firstHasTamil) return first;
    } else {
      if (firstHasTamil) return first;
      if (secondHasTamil) return second;
    }
  }

  if (lang === 'en' && TAMIL_CHAR_RE.test(trimmed)) {
    const stripped = trimmed
      .replace(/[\u0B80-\u0BFF]+/g, '')
      .replace(/[()]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return stripped || fallback;
  }

  return trimmed;
}
