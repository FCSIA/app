import {
  daysUntil,
  durationLabel,
  resolvedBlockTitle,
  resolvedDayBlocks,
  schoolDayLabel,
  schoolDayProgress,
  secondsUntil,
  type ScheduleDay,
} from "./schedule-day";
import { formatClockTime } from "~/apps/shared/school-time";

export type HomeDaySummary = {
  label?: string;
  title: string;
  detail?: string;
  countdown?: string;
};

/** Home leads with a destination and its time. Countdown copy is secondary. */
export function studentHomeDay(
  today: ScheduleDay,
  upcoming: ScheduleDay | null | undefined,
  now: Date,
  use24HourTime = false,
): HomeDaySummary | undefined {
  const clock = (time: string) => formatClockTime(time, use24HourTime);
  const { current, next } = schoolDayProgress(today, now);
  if (current) {
    const minutesLeft = Math.ceil(secondsUntil(current.endTime, now) / 60);
    return {
      label: "Now",
      title: resolvedBlockTitle(current),
      detail: `${clock(current.startTime)} – ${clock(current.endTime)}`,
      countdown: `${durationLabel(minutesLeft)} left`,
    };
  }
  if (next) {
    const minutesUntil = Math.ceil(secondsUntil(next.startTime, now) / 60);
    return {
      label: "Up next",
      title: resolvedBlockTitle(next),
      detail: `Starts at ${clock(next.startTime)}`,
      countdown: minutesUntil <= 120 ? `In ${durationLabel(minutesUntil)}` : undefined,
    };
  }
  if (upcoming === null) return { title: "No school coming up soon" };
  if (!upcoming) return undefined;

  const first = resolvedDayBlocks(upcoming)[0];
  const daysAway = daysUntil(upcoming.dateKey, now);
  return {
    label: "Next school day",
    title: schoolDayLabel(upcoming.dateKey, now),
    detail: first ? `${resolvedBlockTitle(first)} · ${clock(first.startTime)}` : undefined,
    countdown: daysAway > 1 ? `In ${daysAway} days` : undefined,
  };
}

/** Staff see the bell schedule times without a personal class assignment. */
export function staffHomeDay(
  today: ScheduleDay,
  upcoming: ScheduleDay | null | undefined,
  now: Date,
  use24HourTime = false,
): HomeDaySummary | undefined {
  const clock = (time: string) => formatClockTime(time, use24HourTime);
  const { current, next, passing } = schoolDayProgress(today, now);
  if (current || next) {
    const firstBell = !current && !passing;
    const bell = current?.endTime ?? next!.startTime;
    return { label: "School day", title: `${firstBell ? "First bell" : "Next bell"} at ${clock(bell)}` };
  }
  if (upcoming === null) return { title: "No school coming up soon" };
  if (!upcoming) return undefined;

  const first = resolvedDayBlocks(upcoming)[0];
  const daysAway = daysUntil(upcoming.dateKey, now);
  return {
    label: "Next school day",
    title: schoolDayLabel(upcoming.dateKey, now),
    detail: first ? `First bell at ${clock(first.startTime)}` : undefined,
    countdown: daysAway > 1 ? `In ${daysAway} days` : undefined,
  };
}
