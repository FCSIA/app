import { router, useLocalSearchParams } from "expo-router";
import { EventsView } from "@/features/calendar/EventsView";
import { MonthView } from "@/features/calendar/MonthView";
import { MyWeekView } from "@/features/calendar/MyWeekView";
import { StaffDayView } from "@/features/calendar/staff-day-view";
import { FriendsView } from "@/features/friends/friends-view";
import { useLiveCurrentUser } from "@/lib/auth";
import { hasAnyRole, STUDENT_ROLES } from "~/apps/shared/roles";

const VIEWS = {
  schedule: { value: "schedule", label: "Schedule" },
  friends: { value: "friends", label: "Friends" },
  month: { value: "month", label: "Calendar" },
  events: { value: "events", label: "Events" },
} as const;

type CalendarView = keyof typeof VIEWS;

const STUDENT_VIEWS = [VIEWS.schedule, VIEWS.friends, VIEWS.month, VIEWS.events];
const STAFF_VIEWS = [VIEWS.month, VIEWS.schedule, VIEWS.events];

/** One tab for everything with a time on it. The title drops down to the other views. */
export default function CalendarScreen() {
  // The view lives in the address, so links and the title agree.
  const params = useLocalSearchParams<{ view?: string }>();
  const isStudent = hasAnyRole(useLiveCurrentUser(), STUDENT_ROLES);
  const options = isStudent ? STUDENT_VIEWS : STAFF_VIEWS;
  const view: CalendarView = options.find(({ value }) => value === params.view)?.value ?? options[0]!.value;
  const menu = { label: "Switch view", options, value: view, onChange: (next: CalendarView) => router.setParams({ view: next }) };

  if (view === "friends") return <FriendsView menu={menu} />;
  if (view === "month") return <MonthView menu={menu} />;
  if (view === "events") return <EventsView menu={menu} />;
  return isStudent ? <MyWeekView menu={menu} /> : <StaffDayView menu={menu} />;
}
