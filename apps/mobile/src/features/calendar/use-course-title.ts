import { useMemo } from "react";
import { useLiveCurrentUser } from "@/lib/auth";
import { useQuery } from "@/lib/convex-react";
import { calendarQueries } from "@/lib/tab-queries";
import { splitCourseFromTitle } from "~/apps/shared/calendar-course";
import { isStudent } from "~/apps/shared/roles";

/** Splits "Essay [P2-AP Biology-LEE]" into the assignment and the class as it's named on the student's schedule. */
export function useCourseTitle() {
  const user = useLiveCurrentUser();
  const { query, args } = calendarQueries.mySchedule();
  const schedule = useQuery(query, isStudent(user) ? args : "skip")?.mySchedule;
  return useMemo(() => {
    const classNames = (schedule?.entries ?? []).map((entry) => entry.className);
    return (entry: { source: string; title: string }) =>
      entry.source === "EXTERNAL" ? splitCourseFromTitle(entry.title, classNames) : { title: entry.title, course: null };
  }, [schedule]);
}
