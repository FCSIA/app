"use client";

import { isStudent } from "~/apps/shared/roles";
import { useEffect, useState } from "react";
import { api } from "~/apps/convex/src/_generated/api";
import { useQuery } from "@/lib/convex-react";
import { useCurrentUser } from "@/lib/auth";
import { calendarDate } from "@/components/calendar/calendar-date";
import { schoolDateKey } from "~/apps/shared/school-time";
import { classLockFor, type ClassLock } from "~/apps/shared/snake/class-lock";

export type { ClassLock };

/** School-zone wall clock, refreshed on each minute boundary and when the tab returns. */
function useSchoolMinute() {
  const [now, setNow] = useState(() => calendarDate());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setNow(calendarDate());
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    const onVisible = () => { if (!document.hidden) setNow(calendarDate()); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}

/** The class period Snake is closed for right now, if any. */
export function useClassLock(): ClassLock | null {
  const user = useCurrentUser();
  const now = useSchoolMinute();
  const dateKey = schoolDateKey(now);
  const day = useQuery(api.schedule.dashboard.getDay, user ? { dateKey } : "skip");
  if (!user || !day) return null;

  return classLockFor(day.blocks, now.getHours() * 60 + now.getMinutes(), dateKey, !isStudent(user));
}
