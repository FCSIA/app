import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useCurrentUser } from "@/lib/auth";
import { useQuery } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import { isStudent } from "~/apps/shared/roles";
import { classLockFor, type ClassLock } from "~/apps/shared/snake/class-lock";
import { schoolClockMinutes, schoolDateKey } from "~/apps/shared/school-time";

/** The class period Snake is closed for right now, if any. */
export function useClassLock(): ClassLock | null {
  const user = useCurrentUser();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setNow(Date.now());
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  const dateKey = schoolDateKey(now);
  const day = useQuery(api.schedule.dashboard.getDay, user ? { dateKey } : "skip");
  if (!user || !day) return null;
  return classLockFor(day.blocks, schoolClockMinutes(now), dateKey, !isStudent(user));
}
