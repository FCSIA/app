import { describe, expect, it } from 'vitest';
import { daysInRange, formatAverage, formatDay, formatRatio } from './analytics-format';

describe('analytics formatting', () => {
  it('lists every day in a range, across a clock change', () => {
    expect(daysInRange({ fromDay: '2026-10-31', toDay: '2026-11-02' })).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
    expect(daysInRange({ fromDay: '2026-11-02', toDay: '2026-11-01' })).toEqual([]);
  });

  it('writes days, shares and averages', () => {
    expect(formatDay('2026-11-01')).toBe('Nov 1');
    expect(formatRatio(1, 4)).toBe('25%');
    expect(formatRatio(0, 0)).toBe('—');
    expect(formatAverage(2.25)).toBe('2.3');
    expect(formatAverage(12.4)).toBe('12');
  });
});
