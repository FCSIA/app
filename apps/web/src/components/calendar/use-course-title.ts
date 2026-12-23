'use client';
import { useMemo } from 'react';
import { useQuery } from '@/lib/convex-react';
import { useCurrentUser } from '@/lib/auth';
import { api } from '~/apps/convex/src/_generated/api';
import { splitCourseFromTitle } from '~/apps/shared/calendar-course';
import { isStudent } from '~/apps/shared/roles';

/** Splits "Essay [P2-AP Biology-LEE]" into the assignment and the class as it's named on the student's schedule. */
export function useCourseTitle() {
  const user = useCurrentUser();
  const schedule = useQuery(
    api.schedule.dashboard.get,
    isStudent(user) ? {} : 'skip',
  )?.mySchedule;
  return useMemo(() => {
    const classNames = (schedule?.entries ?? []).map((entry) => entry.className);
    return (entry: { source: string; title: string }) =>
      entry.source === 'EXTERNAL'
        ? splitCourseFromTitle(entry.title, classNames)
        : { title: entry.title, course: null };
  }, [schedule]);
}
