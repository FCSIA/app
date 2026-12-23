import { format } from "date-fns";

/** "now", "5m ago", "3h ago", "2d ago", then the date. */
export function relativeTime(value?: string | number | null, now = Date.now()) {
  if (!value) return "";
  const minutes = Math.floor((now - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / (24 * 60))}d ago`;
  return shortDate(value);
}

/** How long ago, as short as it goes beside a name: "12h", "3d". */
export function timeAgo(value?: string | number | null, now = Date.now()) {
  return relativeTime(value, now).replace(" ago", "");
}

export function shortDate(value?: string | number | null) {
  if (!value) return "";
  return format(new Date(value), "MMM d");
}

type Moment = string | number | Date | null | undefined;

/** Writes times on a 12- or 24-hour clock. */
export function clockFormat(use24HourTime: boolean) {
  const pattern = use24HourTime ? "HH:mm" : "h:mm a";
  const time = (value: Moment) => (value ? format(new Date(value), pattern) : "");
  return {
    use24HourTime,
    /** The date-fns pattern, for a time inside a longer date. */
    pattern,
    time,
    range: (start: Moment, end?: Moment) => (start && end ? `${time(start)}–${time(end)}` : time(start)),
  };
}
