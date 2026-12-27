import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Bell, RefreshCw, Search } from "lucide-react-native";
import { format, startOfDay } from "date-fns";
import type { FunctionReturnType } from "convex/server";
import { pickNavigationLoadingFact } from "@ia/fun-facts";
import { AppHeader } from "@/components/app-header";
import { Screen } from "@/components/screen";
import { Avatar, ClubAvatar, Empty, IconButton, LoadingFact, PressableScale, RowGroup, ScreenLoader, Section, SkeletonRows } from "@/components/ui";
import { useAnnouncementFeedClock } from "@/features/announcements/use-announcement-feed-clock";
import { flexSummary, nextFriday } from "@/features/dashboard/flex-summary";
import { resolveHomeLayout, type HomeWidgetId } from "@/features/dashboard/home-layout";
import { AnnouncementsWidget, ComingUpWidget, DateMark, HomeRow, HomeSurface, SectionLink } from "@/features/dashboard/home-ui";
import { NeedsYouWidget, useNeedsYou } from "@/features/dashboard/needs-you";
import { mergePinnedAnnouncements } from "@/features/dashboard/schedule-day";
import { HomeSchoolDayCard, SchoolDayCard } from "@/features/dashboard/school-day-card";
import { Shortcuts } from "@/features/dashboard/shortcuts";
import { useSchoolDays } from "@/features/dashboard/use-school-days";
import { fridayAudience } from "@/features/flex-friday/friday-audience";
import { NOTIFICATION_INSET, NotificationRow, useNotificationClubs } from "@/features/notifications/notification-row";
import { OnboardingCard } from "@/features/onboarding/onboarding";
import { useCurrentUser, useLiveCurrentUser, type AppUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { openAppHref } from "@/lib/deep-links";
import { getAppPersona } from "@/lib/persona";
import { currentDashboardInputs, homeQueries, studentFlexQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { radii, rowInset, spacing } from "@/lib/tokens";
import { useMinute } from "@/lib/use-minute";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";
import { api } from "~/apps/convex/src/_generated/api";
import { isUpcomingCalendarEntry } from "~/apps/shared/calendar-date";
import { homeInboxEntries } from "~/apps/shared/notification-inbox";
import { formatClockTime } from "~/apps/shared/school-time";

export default function HomeScreen() {
  const cachedUser = useCurrentUser();
  const liveUser = useLiveCurrentUser();
  const user = liveUser === undefined ? cachedUser : liveUser;
  if (getAppPersona(user) === "unknown") return <ScreenLoader />;
  return <Home user={user!} />;
}

/**
 * Where the day stands and the pages people reach for, then what wants their
 * attention: things to answer, what came in, their clubs, the news and what is
 * ahead. A section with nothing in it is left out. The full class list lives in
 * the Schedule tab.
 */
function Home({ user }: { user: AppUser }) {
  const now = useMinute();
  const days = useSchoolDays(now);
  const refreshControl = usePullToRefresh();
  const isStudent = getAppPersona(user) === "student";
  const announcementNow = useAnnouncementFeedClock();
  const dayStart = startOfDay(now).getTime();
  const upcomingWindow = useMemo(() => currentDashboardInputs(new Date(dayStart)).upcomingWindow, [dayStart]);
  const queries = homeQueries({ announcementNow, upcomingWindow, at: now });

  const needsYou = useNeedsYou();
  const inbox = useQuery(queries.inbox.query, queries.inbox.args);
  const unread = useQuery(queries.unreadAnnouncements.query, queries.unreadAnnouncements.args);
  const pinned = useQuery(queries.pinnedAnnouncements.query, queries.pinnedAnnouncements.args);
  const upcoming = useQuery(queries.upcomingEvents.query, queries.upcomingEvents.args);
  const myClubs = useQuery(queries.myClubs.query, queries.myClubs.args);
  const flexFridays = useQuery(queries.flexFridays.query, queries.flexFridays.args);

  const loading = [needsYou, inbox, unread, myClubs].some((data) => data === undefined);
  const newEntries = homeInboxEntries(inbox ?? [], needsYou?.items.map((item) => item.href));
  const announcements = unread ? mergePinnedAnnouncements(unread, pinned ?? []) : undefined;
  const friday = nextFriday(flexFridays ?? []);
  const layout = resolveHomeLayout(user.dashboardLayout);
  const showsFlex = !!friday && layout.includes("flex-friday");
  // Flex Friday has its own section, so it is not listed again under what is coming up.
  const entries = upcoming?.filter((entry) =>
    isUpcomingCalendarEntry(entry, upcomingWindow, now.getTime()) && !(showsFlex && entry.source === "FLEX_FRIDAY"));

  const widgets: Record<HomeWidgetId, React.ReactNode> = {
    "my-clubs": <ClubsWidget key="my-clubs" clubs={myClubs?.clubs} isStudent={isStudent} />,
    announcements: <AnnouncementsWidget key="announcements" cards={announcements} />,
    "flex-friday": friday ? (
      isStudent ? <StudentFlex key="flex-friday" user={user} friday={friday} /> : <StaffFlex key="flex-friday" friday={friday} />
    ) : null,
    calendar: <ComingUpWidget key="calendar" entries={entries} />,
    "fun-fact": <FunFact key="fun-fact" />,
  };
  const caughtUp = !needsYou?.items.length && !newEntries.length && !announcements?.length && !entries?.length && !friday && !myClubs?.clubs.some((club) => club.unreadChannels);

  return (
    <Screen header={<HomeHeader user={user} now={now} />} refreshControl={refreshControl} contentContainerStyle={{ gap: spacing.xl }}>
      {isStudent ? (
        <HomeSchoolDayCard user={user} days={days} now={now} onPress={() => router.navigate("/calendar?view=schedule")} />
      ) : (
        <PressableScale accessibilityHint="Opens the bell schedule" onPress={() => router.navigate("/calendar?view=schedule")}>
          <SchoolDayCard user={user} days={days} />
        </PressableScale>
      )}
      {isStudent ? <Shortcuts /> : null}
      {loading ? (
        <SkeletonRows count={3} />
      ) : (
        <>
          <OnboardingCard />
          <NeedsYouWidget />
          <NewWidget entries={newEntries} />
          {caughtUp ? <Empty phoenix title="You’re all caught up" /> : null}
          {layout.map((id) => widgets[id])}
        </>
      )}
    </Screen>
  );
}

/** Your photo as the way to your profile, today's date, search and the inbox. */
function HomeHeader({ user, now }: { user: AppUser; now: Date }) {
  const { color } = useTheme();
  const unread = useQuery(api.notifications.inbox.unreadCount, {})?.count ?? 0;
  return (
    <AppHeader
      leading={
        <PressableScale accessibilityLabel="Open your profile" hitSlop={6} onPress={() => router.navigate("/profile")}>
          <Avatar person={user} size={40} />
        </PressableScale>
      }
      title={format(now, "EEEE, MMM d")}
      action={
        <>
          <IconButton icon={Search} label="Search the app" variant="ghost" onPress={() => router.push("/search")} />
          <View>
            <IconButton icon={Bell} label={unread ? `Notifications, ${unread} unread` : "Notifications"} variant="ghost" onPress={() => router.navigate("/notifications")} />
            {unread ? <View pointerEvents="none" style={{ position: "absolute", top: 8, right: 9, width: 8, height: 8, borderRadius: radii.pill, backgroundColor: color("primary") }} /> : null}
          </View>
        </>
      }
    />
  );
}

/** Unread notifications, so nobody has to go looking for them. */
function NewWidget({ entries }: { entries: ReturnType<typeof homeInboxEntries<FunctionReturnType<typeof api.notifications.inbox.list>[number]>> }) {
  const clubs = useNotificationClubs();
  const markRead = useMutation(api.notifications.inbox.markRead);
  if (!entries.length) return null;
  return (
    <Section
      title="New"
      action={<SectionLink label="See all notifications" onPress={() => router.navigate("/notifications")} />}
    >
      <RowGroup inset={rowInset(NOTIFICATION_INSET)}>
        {entries.slice(0, 4).map((entry) => (
          <NotificationRow
            key={entry.item.id}
            entry={entry}
            isNew
            clubs={clubs}
            onPress={() => {
              void markRead({ ids: entry.ids });
              openAppHref(entry.item.href);
            }}
          />
        ))}
      </RowGroup>
    </Section>
  );
}

type MyClubs = FunctionReturnType<typeof api.clubs.management.getMyClubs>["clubs"];

/** This person's clubs, the ones with new messages first. */
function ClubsWidget({ clubs, isStudent }: { clubs: MyClubs | undefined; isStudent: boolean }) {
  const { color } = useTheme();
  if (!clubs || (!clubs.length && !isStudent)) return null;
  const shown = [...clubs].sort((left, right) => (right.unreadChannels ?? 0) - (left.unreadChannels ?? 0)).slice(0, 3);
  return (
    <Section title="Clubs" action={clubs.length ? <SectionLink label="See all clubs" onPress={() => router.navigate("/clubs")} /> : undefined}>
      <HomeSurface>
        {shown.length ? shown.map((club, index) => {
          const unread = club.unreadChannels ?? 0;
          return (
            <HomeRow
              key={club._id}
              divider={index > 0}
              leading={<ClubAvatar uri={club.logoUrl} name={club.name} size={40} />}
              title={club.name}
              accessibilityLabel={unread ? `${club.name}, new messages in ${unread} ${unread === 1 ? "channel" : "channels"}` : club.name}
              trailing={unread ? <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: color("primary") }} /> : undefined}
              onPress={() => router.push(`/clubs/${club._id}`)}
            />
          );
        }) : (
          <HomeRow title="Find a club" onPress={() => router.navigate("/clubs?view=discover")} />
        )}
      </HomeSurface>
    </Section>
  );
}

type Friday = FunctionReturnType<typeof api.flexFriday.fridays.list>[number];

/** Where this student is going, or that they still have to pick. */
function StudentFlex({ user, friday }: { user: AppUser; friday: Friday }) {
  const registrationsQuery = studentFlexQueries.registrations();
  const assignmentsQuery = studentFlexQueries.assignments();
  const registrations = useQuery(registrationsQuery.query, registrationsQuery.args);
  const assignments = useQuery(assignmentsQuery.query, assignmentsQuery.args);
  const creditsQuery = studentFlexQueries.credits();
  const credits = useQuery(creditsQuery.query, creditsQuery.args);
  if (!registrations || !assignments) return null;
  const { title, subtitle } = flexSummary(friday, [...registrations, ...assignments], (time) => formatClockTime(time, user.use24HourTime));
  return (
    <Section title="Flex Friday">
      <HomeSurface><HomeRow leading={<DateMark date={friday.date} />} title={title} subtitle={subtitle} value={credits ? `${credits.earned} of ${credits.required} credits` : undefined} onPress={() => router.push("/flex-friday")} /></HomeSurface>
    </Section>
  );
}

function StaffFlex({ friday }: { friday: Friday }) {
  const sessions = friday._count?.sessions ?? 0;
  return (
    <Section title="Flex Friday">
      <HomeSurface>
        <HomeRow
          leading={<DateMark date={friday.date} />}
          title={fridayAudience(friday)}
          value={`${sessions} ${sessions === 1 ? "session" : "sessions"}`}
          onPress={() => router.push("/flex-friday")}
        />
      </HomeSurface>
    </Section>
  );
}

function FunFact() {
  const [fact, setFact] = useState(pickNavigationLoadingFact);
  return (
    <Section
      title="Fun fact"
      action={<IconButton icon={RefreshCw} label="Show another fun fact" size="sm" variant="ghost" onPress={() => setFact(pickNavigationLoadingFact())} />}
    >
      <LoadingFact fact={fact} wide />
    </Section>
  );
}
