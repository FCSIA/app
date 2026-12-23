import { AppHeader, type HeaderMenu } from "@/components/app-header";
import { Screen } from "@/components/screen";
import { ClassList, SchoolDayCard } from "@/features/dashboard/school-day-card";
import { useSchoolDays } from "@/features/dashboard/use-school-days";
import { useLiveCurrentUser } from "@/lib/auth";
import { useMinute } from "@/lib/use-minute";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";

/** The bell times staff work to: today's, or the next school day's once today is over. */
export function StaffDayView({ menu }: { menu: HeaderMenu }) {
  const user = useLiveCurrentUser();
  const now = useMinute();
  const days = useSchoolDays(now);
  const refreshControl = usePullToRefresh();
  const day = days.finished ? days.upcoming : days.today;

  return (
    <Screen header={<AppHeader menu={menu} />} refreshControl={refreshControl}>
      {user ? <SchoolDayCard user={user} days={days} /> : null}
      {user && day?.blocks.length ? <ClassList user={user} day={day} now={now} /> : null}
    </Screen>
  );
}
