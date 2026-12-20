import { roundMoney } from '../../lib/interest';

export interface BulkSavingsRow {
  meetingDate: string; // YYYY-MM-10
  amount: number;
}

export interface BulkSavingsPreview {
  rows: BulkSavingsRow[];
  monthCount: number;
  fullMonths: number;
  remainder: number;
  fromDate: string | null;
  toDate: string | null;
  totalAmount: number;
}

const MAX_BULK_MONTHS = 120;

/**
 * Splits a member's bulk/opening savings amount by the chit's monthly saving
 * amount, generating entries on the 10th of each month ending at `uptoYearMonth`.
 * Any remainder (when bulkAmount is not an exact multiple) is placed on the
 * earliest month so the most recent months stay at full chit saving amount.
 */
export function buildBulkSavingsSchedule(
  bulkAmount: number,
  perMonthAmount: number,
  uptoYearMonth: string,
): BulkSavingsPreview {
  const total = roundMoney(Math.max(0, Number(bulkAmount) || 0));
  const monthly = roundMoney(Math.max(0, Number(perMonthAmount) || 0));

  const ymMatch = uptoYearMonth.trim().match(/^(\d{4})-(\d{2})$/);
  if (total <= 0 || monthly <= 0 || !ymMatch) {
    return {
      rows: [],
      monthCount: 0,
      fullMonths: 0,
      remainder: 0,
      fromDate: null,
      toDate: null,
      totalAmount: 0,
    };
  }

  const endYear = Number.parseInt(ymMatch[1], 10);
  const endMonthIndex = Number.parseInt(ymMatch[2], 10) - 1; // 0-based
  if (endMonthIndex < 0 || endMonthIndex > 11) {
    return {
      rows: [],
      monthCount: 0,
      fullMonths: 0,
      remainder: 0,
      fromDate: null,
      toDate: null,
      totalAmount: 0,
    };
  }

  const fullMonths = Math.floor(total / monthly);
  const remainder = roundMoney(total - fullMonths * monthly);
  const rawMonthCount = fullMonths + (remainder > 0.01 ? 1 : 0);

  if (rawMonthCount > MAX_BULK_MONTHS) {
    // Cap cleanly for safety while preserving total
    return {
      rows: [],
      monthCount: rawMonthCount,
      fullMonths,
      remainder,
      fromDate: null,
      toDate: null,
      totalAmount: total,
    };
  }

  const amounts: number[] = [];
  if (remainder > 0.01) {
    amounts.push(remainder);
  }
  for (let i = 0; i < fullMonths; i += 1) {
    amounts.push(monthly);
  }

  const rows: BulkSavingsRow[] = amounts.map((amount, idx) => {
    const offsetBack = amounts.length - 1 - idx;
    const d = new Date(endYear, endMonthIndex - offsetBack, 10);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return {
      meetingDate: `${yyyy}-${mm}-10`,
      amount: roundMoney(amount),
    };
  });

  return {
    rows,
    monthCount: rows.length,
    fullMonths,
    remainder: remainder > 0.01 ? remainder : 0,
    fromDate: rows[0]?.meetingDate ?? null,
    toDate: rows[rows.length - 1]?.meetingDate ?? null,
    totalAmount: roundMoney(rows.reduce((sum, r) => sum + r.amount, 0)),
  };
}

