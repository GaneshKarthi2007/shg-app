import { describe, expect, it } from 'vitest';
import {
  formatINR,
  formatShortDate,
  getNextAuctionDate,
  localizeMixedText,
} from '../format';

describe('format helpers', () => {
  it('formats Indian Rupee grouping using en-IN', () => {
    expect(formatINR(184500)).toBe('₹1,84,500');
    expect(formatINR(500)).toBe('₹500');
    expect(formatINR(1250000)).toBe('₹12,50,000');
  });

  it('formats dates strictly as dd/mm/yyyy', () => {
    expect(formatShortDate('2026-12-10')).toBe('10/12/2026');
    expect(formatShortDate('2026-01-05')).toBe('05/01/2026');
  });

  it('always picks the 10th of the month as auction date', () => {
    expect(getNextAuctionDate(new Date(2026, 11, 5))).toBe('2026-12-10');
    expect(getNextAuctionDate(new Date(2026, 11, 10))).toBe('2026-12-10');
    expect(getNextAuctionDate(new Date(2026, 11, 15))).toBe('2027-01-10');
  });

  it('separates mixed Tamil/English database strings cleanly', () => {
    const raw = 'மல்லிகை மகளிர் சுயஉதவி குழு (Malligai Women SHG)';
    expect(localizeMixedText(raw, 'en')).toBe('Malligai Women SHG');
    expect(localizeMixedText(raw, 'ta')).toBe('மல்லிகை மகளிர் சுயஉதவி குழு');
    expect(localizeMixedText('அலங்காநல்லூர் (Alanganallur)', 'en')).toBe('Alanganallur');
    expect(localizeMixedText('Plain English', 'en')).toBe('Plain English');
  });
});

