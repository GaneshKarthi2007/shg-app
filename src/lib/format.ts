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
  return showDecimals ? inrPreciseFormatter.format(safe) : inrFormatter.format(Math.round(safe));
}

export function formatShortDate(isoDate: string, lang: 'ta' | 'en' = 'ta'): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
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

