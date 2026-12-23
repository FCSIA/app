import { useMemo } from "react";
import { useQueries } from "convex/react";
import { nextSchoolDateKey, schoolDayProgress, type ScheduleDay } from "@/features/dashboard/schedule-day";
import { useQuery } from "@/lib/convex-react";
import { useOfflineValue } from "@/lib/offline-cache";
import { api } from "~/apps/convex/src/_generated/api";
import { schoolDateKey } from "~/apps/shared/school-time";

/** How many school days to look past a break for the next one with classes. */
const MAX_DAYS_AHEAD = 15;

export type SchoolDays = {
  /** Undefined while loading, or offline with nothing saved. */
  today: ScheduleDay | undefined;
  /** The next day with classes, once today has none left. Null when none is near. */
  upcoming: ScheduleDay | null | undefined;
  finished: boolean;
  isOffline: boolean;
  isStale: boolean;
};

/** Today's classes, then the next school day's once today is over. */
export function useSchoolDays(now: Date): SchoolDays {
  const todayKey = schoolDateKey(now);
  const today = useOfflineValue("dashboard-school-day", useQuery(api.schedule.dashboard.getDay, { dateKey: todayKey }));
  const finished = today.value ? schoolDayProgress(today.value, now).finished : false;

  const tomorrow = useQuery(
    api.schedule.dashboard.getDay,
    finished ? { dateKey: nextSchoolDateKey(todayKey, 0) } : "skip",
  );
  // During a break, look through the following days all at once instead of one by one.
  const lookPastBreak = finished && tomorrow?.blocks.length === 0;
  const later = useQueries(
    useMemo(() => {
      if (!lookPastBreak) return {};
      return Object.fromEntries(
        Array.from({ length: MAX_DAYS_AHEAD - 1 }, (_, index) => {
          const dateKey = nextSchoolDateKey(todayKey, index + 1);
          return [dateKey, { query: api.schedule.dashboard.getDay, args: { dateKey } }];
        }),
      );
    }, [lookPastBreak, todayKey]),
  );
  const nextDay = lookPastBreak ? firstDayWithClasses(Object.keys(later).sort().map((key) => later[key])) : tomorrow;
  const upcoming = useOfflineValue("dashboard-next-school-day", nextDay ?? undefined);

  return {
    today: today.value ?? undefined,
    upcoming: nextDay === null ? null : (upcoming.value ?? undefined),
    finished,
    isOffline: today.isOffline,
    isStale: today.isStale,
  };
}

/** The first day with classes, null when none has any, or undefined while an earlier day is still loading. */
function firstDayWithClasses(days: (ScheduleDay | Error | undefined)[]): ScheduleDay | null | undefined {
  for (const day of days) {
    if (day === undefined) return undefined;
    if (!(day instanceof Error) && day.blocks.length > 0) return day;
  }
  return days.length ? null : undefined;
}
