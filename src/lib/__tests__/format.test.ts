import { describe, expect, it } from 'vitest';
import { formatINR, localizeMixedText } from '../format';

describe('format helpers', () => {
  it('formats Indian Rupee grouping using en-IN', () => {
    expect(formatINR(184500)).toBe('₹1,84,500');
    expect(formatINR(500)).toBe('₹500');
    expect(formatINR(1250000)).toBe('₹12,50,000');
  });

  it('separates mixed Tamil/English database strings cleanly', () => {
    const raw = 'மல்லிகை மகளிர் சுயஉதவி குழு (Malligai Women SHG)';
    expect(localizeMixedText(raw, 'en')).toBe('Malligai Women SHG');
    expect(localizeMixedText(raw, 'ta')).toBe('மல்லிகை மகளிர் சுயஉதவி குழு');
    expect(localizeMixedText('அலங்காநல்லூர் (Alanganallur)', 'en')).toBe('Alanganallur');
    expect(localizeMixedText('Plain English', 'en')).toBe('Plain English');
  });
});

