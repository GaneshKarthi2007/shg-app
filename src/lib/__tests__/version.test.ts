import { describe, expect, it } from 'vitest';
import { compareSemver, shouldForceRelogin } from '../version';

describe('compareSemver', () => {
  it('detects newer versions correctly', () => {
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('1.1.0', '1.0.9')).toBe(1);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1);
  });

  it('returns 0 for equal versions and -1 for older versions', () => {
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.1')).toBe(-1);
    expect(compareSemver('0.9.9', '1.0.0')).toBe(-1);
  });
});

describe('shouldForceRelogin', () => {
  it('forces login on first launch or whenever app version changes', () => {
    expect(shouldForceRelogin(null, '1.0.1')).toBe(true);
    expect(shouldForceRelogin('', '1.0.1')).toBe(true);
    expect(shouldForceRelogin('1.0.0', '1.0.1')).toBe(true);
    expect(shouldForceRelogin('1.0.1', '1.0.1')).toBe(false);
  });
});

