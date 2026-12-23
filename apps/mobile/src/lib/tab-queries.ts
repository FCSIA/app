import type { FunctionArgs, FunctionReference } from "convex/server";
import { schoolDateKey } from "~/apps/shared/school-time";
import { api } from "~/apps/convex/src/_generated/api";
import { calendarQueryRange } from "~/apps/shared/calendar-date";
import { isStudent, isSuperAdmin } from "~/apps/shared/roles";
import {
  CALENDAR_SOURCES,
  monthRange,
  upcomingCalendarWindow,
  type CalendarSource,
} from "./calendar-window";
import type { KeepAliveEntry } from "./convex-react";
import { getAppPersona } from "./persona";
import { DAY_MS, floorToResolution } from "./time-window";

/**
 * The queries each tab subscribes to, declared once. Screens read them from
 * here, and the tab prewarm starts the same ones, so a different argument in
 * one place cannot leave the other warming a subscription nobody uses.
 */

/** The main pages with queries worth starting early. */
export type PrewarmTab =
  | "dashboard"
  | "calendar"
  | "clubs"
  | "notifications";

type Viewer = { roles?: readonly string[] | null };

function descriptor<Query extends FunctionReference<"query">>(
  query: Query,
  args: FunctionArgs<Query>,
) {
  return { query, args };
}

export type DashboardInputs = {
  announcementNow: number;
  upcomingWindow: ReturnType<typeof upcomingCalendarWindow>;
  at: Date;
};

export function currentDashboardInputs(at = new Date()): DashboardInputs {
  return {
    announcementNow: floorToResolution(DAY_MS, at.getTime()),
    upcomingWindow: upcomingCalendarWindow(at),
    at,
  };
}

/** What Home shows everyone. Classes are not here: they live in the Schedule tab. */
export function homeQueries(inputs: DashboardInputs) {
  return {
    needsYou: descriptor(api.dashboard.needsYou.list, {}),
    inbox: notificationsQueries.inbox(),
    unreadAnnouncements: descriptor(api.announcements.feed.list, {
      unreadOnly: true,
      now: inputs.announcementNow,
    }),
    pinnedAnnouncements: descriptor(api.announcements.feed.listPinned, {
      limit: 20,
      now: inputs.announcementNow,
    }),
    upcomingEvents: descriptor(api.events.calendar.list, inputs.upcomingWindow),
    myClubs: descriptor(api.clubs.management.getMyClubs, { includeActivity: true }),
    flexFridays: descriptor(api.flexFriday.fridays.list, {}),
  };
}

/** A student's own Flex Friday picks, on top of what everyone sees. */
export const studentFlexQueries = {
  registrations: () => descriptor(api.flexFriday.registration.getMyRegistrations, {}),
  assignments: () => descriptor(api.flexFriday.registration.getMyAssignments, {}),
  credits: () => descriptor(api.flexFriday.credits.getMyCredits, {}),
};

export const calendarQueries = {
  schoolDay: (at: Date) => descriptor(api.schedule.dashboard.getDay, { dateKey: schoolDateKey(at) }),
  mySchedule: () => descriptor(api.schedule.dashboard.get, {}),
  courseCatalog: () => descriptor(api.courses.catalog.list, { limit: 500 }),
  month: (offset: number, sources: readonly CalendarSource[]) => {
    const month = monthRange(offset);
    return descriptor(api.events.calendar.list, {
      ...calendarQueryRange(month.start.getTime(), month.end.getTime()),
      sources: [...sources],
    });
  },
  pendingInvites: () => descriptor(api.events.calendar.listPendingInvites, {}),
  externalCalendars: () => descriptor(api.events.externalCalendars.listMine, {}),
};

export const clubsQueries = {
  all: () => descriptor(api.clubs.management.getAll, {}),
  mine: () => descriptor(api.clubs.management.getMyClubs, {}),
};

export const notificationsQueries = {
  inbox: () => descriptor(api.notifications.inbox.list, { limit: 50 }),
};

/** What a tab asks for on mount. */
export function prewarmEntries(
  tab: PrewarmTab,
  user: Viewer,
  at = new Date(),
): KeepAliveEntry[] {
  switch (tab) {
    case "dashboard":
      return [
        calendarQueries.schoolDay(at),
        ...Object.values(homeQueries(currentDashboardInputs(at))),
        ...(getAppPersona(user) === "student" ? [studentFlexQueries.registrations(), studentFlexQueries.assignments(), studentFlexQueries.credits()] : []),
      ];

    // Students land on their week, everyone else on the month grid; the screen
    // decides with the role check, not the persona.
    case "calendar":
      return isStudent(user)
        ? [calendarQueries.schoolDay(at), calendarQueries.mySchedule(), calendarQueries.courseCatalog()]
        : [
            calendarQueries.month(0, CALENDAR_SOURCES),
            calendarQueries.pendingInvites(),
            calendarQueries.externalCalendars(),
          ];

    case "clubs":
      return isSuperAdmin(user)
        ? [clubsQueries.all()]
        : [clubsQueries.all(), clubsQueries.mine()];

    case "notifications":
      return [notificationsQueries.inbox()];
  }
}
