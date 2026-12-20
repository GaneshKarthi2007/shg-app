import { describe, expect, it } from 'vitest';
import { buildBulkSavingsSchedule } from '../bulkLogic';

describe('buildBulkSavingsSchedule', () => {
  it('splits an exact multiple across monthly 10th auction dates', () => {
    const res = buildBulkSavingsSchedule(1500, 500, '2026-12');
    expect(res.monthCount).toBe(3);
    expect(res.fullMonths).toBe(3);
    expect(res.remainder).toBe(0);
    expect(res.fromDate).toBe('2026-10-10');
    expect(res.toDate).toBe('2026-12-10');
    expect(res.totalAmount).toBe(1500);
    expect(res.rows).toEqual([
      { meetingDate: '2026-10-10', amount: 500 },
      { meetingDate: '2026-11-10', amount: 500 },
      { meetingDate: '2026-12-10', amount: 500 },
    ]);
  });

  it('crosses year boundaries cleanly and places remainder on earliest month', () => {
    const res = buildBulkSavingsSchedule(1250, 500, '2026-01');
    expect(res.monthCount).toBe(3);
    expect(res.fullMonths).toBe(2);
    expect(res.remainder).toBe(250);
    expect(res.rows).toEqual([
      { meetingDate: '2025-11-10', amount: 250 },
      { meetingDate: '2025-12-10', amount: 500 },
      { meetingDate: '2026-01-10', amount: 500 },
    ]);
    expect(res.totalAmount).toBe(1250);
  });

  it('returns empty rows for zero or invalid inputs', () => {
    expect(buildBulkSavingsSchedule(0, 500, '2026-12').rows).toEqual([]);
    expect(buildBulkSavingsSchedule(1000, 0, '2026-12').rows).toEqual([]);
    expect(buildBulkSavingsSchedule(1000, 500, '').rows).toEqual([]);
  });
});

