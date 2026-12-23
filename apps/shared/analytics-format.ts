const countFormat = new Intl.NumberFormat('en-US');
const percentFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const formatCount = (value: number) => countFormat.format(value);
export const formatPercent = (value: number) => percentFormat.format(value);
export const formatRatio = (part: number, whole: number) => (whole > 0 ? formatPercent(part / whole) : '—');
/** Averages under ten keep a decimal, where rounding would hide the difference. */
export const formatAverage = (value: number) => (value >= 10 ? formatCount(Math.round(value)) : value.toFixed(1));

// Day keys are calendar dates; formatting them in UTC keeps the date as written.
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);
export const formatDay = (day: string) => dayFormat.format(dayDate(day));
export const formatLongDay = (day: string) => longDayFormat.format(dayDate(day));

/** Every calendar day from the first to the last, so a chart can leave gaps for uncounted ones. */
export function daysInRange({ fromDay, toDay }: { fromDay: string; toDay: string }): string[] {
  const days: string[] = [];
  for (let time = dayDate(fromDay).getTime(); time <= dayDate(toDay).getTime(); time += 86_400_000) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}
