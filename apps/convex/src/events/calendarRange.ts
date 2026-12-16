// Two days covers a full school day across DST. Longer events keep their
// original duration and use a separate index range, as do pre-backfill rows.
export const SHORT_SPAN_MS = 2 * 86_400_000;
export function calendarSpan({ startAt, endAt }: { startAt: number; endAt?: number }) {
  return { startAt, endAt, shortSpan: (endAt ?? startAt) - startAt <= SHORT_SPAN_MS };
}

export function overlapsCalendarRange(
  entry: { startAt: number; endAt?: number }, start: number, end: number,
) {
  return entry.startAt <= end && (entry.startAt >= start || (entry.endAt ?? entry.startAt) > start);
}
