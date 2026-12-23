import type { FunctionReturnType } from "convex/server";
import { format } from "date-fns";
import { api } from "~/apps/convex/src/_generated/api";
import { DAY_MS } from "@/lib/time-window";
import { clockMinutes, formatClockTime, schoolClockMinutes, schoolDateKey, weekdayForDateKey } from "~/apps/shared/school-time";

export type ScheduleDay = FunctionReturnType<typeof api.schedule.dashboard.getDay>;
export type ScheduleBlock = ScheduleDay["blocks"][number];

/** The weekday `skip` school days after the next one: Monday follows Friday. */
export function nextSchoolDateKey(dateKey: string, skip = 0) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  for (let left = skip + 1; left > 0;) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (weekdayForDateKey(dateKeyOf(date))) left -= 1;
  }
  return dateKeyOf(date);
}

function dateKeyOf(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Whole days from today at the school to `dateKey`. */
export function daysUntil(dateKey: string, now: Date) {
  return Math.round((Date.parse(dateKey) - Date.parse(schoolDateKey(now))) / DAY_MS);
}

/** "Today", "Tomorrow", "Monday", or "Monday, Jan 4" once it is a week or more away. */
export function schoolDayLabel(dateKey: string, now: Date) {
  const days = daysUntil(dateKey, now);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return format(new Date(`${dateKey}T12:00:00`), days < 7 ? "EEEE" : "EEEE, MMM d");
}

/** "45 min", "2 hr", "1 hr 5 min". */
export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} hr` : null, rest || !hours ? `${rest} min` : null].filter(Boolean).join(" ");
}

/** Seconds until a school wall-clock time today; negative once it has passed. */
export function secondsUntil(time: string, now: Date) {
  return (clockMinutes(time) - schoolClockMinutes(now)) * 60 - now.getSeconds();
}

/** A live countdown: "4:05" under an hour, "1 hr 12 min" above it. */
export function countdownLabel(seconds: number) {
  const left = Math.max(0, seconds);
  if (left >= 3600) return durationLabel(Math.ceil(left / 60));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** When to set off so a walk ends before the bell, or how late it would be. */
export function walkTiming(walkMinutes: number, startTime: string, now: Date, use24HourTime = false) {
  const spare = secondsUntil(startTime, now) - walkMinutes * 60;
  if (spare >= 60) {
    const leave = clockMinutes(startTime) - walkMinutes;
    const time = `${String(Math.floor(leave / 60)).padStart(2, "0")}:${String(leave % 60).padStart(2, "0")}`;
    return { onTime: true, text: `Leave by ${formatClockTime(time, use24HourTime)}` };
  }
  if (spare >= 0) return { onTime: true, text: "Leave now to be on time" };
  return { onTime: false, text: `Leave now, about ${Math.ceil(-spare / 60)} min late` };
}

/** "8:10 – 8:55", short enough for one line of a class list. */
export function compactClockRange(start: string, end: string, use24HourTime = false) {
  return [start, end].map((time) => formatClockTime(time, use24HourTime).replace(/ [AP]M$/, "")).join(" – ");
}

/** The blocks to show: a custom "Lunch" block is dropped once the canonical lunch exists. */
export function resolvedDayBlocks(day: ScheduleDay) {
  const hasCanonicalLunch = day.blocks.some((block) => block.kind === "LUNCH");
  return day.blocks
    .filter(
      (block) =>
        !(
          hasCanonicalLunch &&
          block.kind === "CUSTOM" &&
          block.label.trim().toLowerCase() === "lunch"
        ),
    )
    .sort((left, right) => clockMinutes(left.startTime) - clockMinutes(right.startTime));
}

export function resolvedBlockTitle(block: ScheduleBlock) {
  if (block.kind === "LUNCH") return "Lunch";
  return block.entry?.className ?? block.displayLabel ?? block.label;
}

export type SchoolDayProgress = {
  /** The class happening now. */
  current?: ScheduleBlock;
  /** The first class still to come. */
  next?: ScheduleBlock;
  /** Between two classes, with the next one to get to. */
  passing: boolean;
  /** Nothing is left today, or there was no school. */
  finished: boolean;
  minutes: number;
};

/** Where the clock is in today's classes, on the school's own time. */
export function schoolDayProgress(today: ScheduleDay, now: Date): SchoolDayProgress {
  const minutes = schoolClockMinutes(now);
  const blocks = resolvedDayBlocks(today);
  const current = blocks.find((block) => clockMinutes(block.startTime) <= minutes && minutes < clockMinutes(block.endTime));
  const next = blocks.find((block) => clockMinutes(block.startTime) > minutes);
  const passing = !current && !!next && next !== blocks[0];
  return { current, next, passing, finished: !current && !next, minutes };
}

/** Pinned unread announcements first, then the rest of the unread feed. */
export function mergePinnedAnnouncements<Item extends { _id: string; isRead?: boolean }>(
  unread: Item[] | undefined,
  pinned: Item[],
) {
  if (!unread) return undefined;
  return [
    ...pinned.filter((item) => !item.isRead),
    ...unread.filter((item) => !pinned.some((pin) => pin._id === item._id)),
  ];
}
