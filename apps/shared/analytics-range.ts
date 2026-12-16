export const maxAnalyticsRangeDays = 180;
export const analyticsPresets = [30, 90, maxAnalyticsRangeDays] as const;

function offsetDay(key: string, days: number) {
  const date = new Date(key + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Both endpoints are included. Rollups end yesterday, push health includes today. */
export function analyticsRanges(today: string, days: typeof analyticsPresets[number]) {
  const ending = (toDay: string, length: number) => ({
    fromDay: offsetDay(toDay, 1 - length),
    toDay,
  });
  const lookahead = 21;
  return {
    completed: ending(offsetDay(today, -1), days),
    push: ending(today, days),
    flex: ending(offsetDay(today, lookahead - 1), Math.min(days + lookahead, maxAnalyticsRangeDays)),
  };
}
