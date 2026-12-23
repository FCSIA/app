import { EVENT_GENERAL_CREATOR_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { ChevronRight, Plus, Search } from "lucide-react-native";
import { router } from "expo-router";
import { useQuery } from "@/lib/convex-react";
import { AppHeader, type HeaderMenu } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import {
  Button,
  Empty,
  IconButton,
} from "@/components/ui";
import { AgendaDay, AgendaRow } from "./agenda";
import { CreateEventSheet } from "./create-event-sheet";
import { useCurrentUser } from "@/lib/auth";
import { useClock } from "@/lib/clock";
import { useTheme } from "@/lib/theme";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";
import { spacing } from "@/lib/tokens";
import { sentenceCaseEnum } from "~/apps/shared/labels";
import { api } from "~/apps/convex/src/_generated/api";

/** The "+" for people who can add an event for the school or a club they run. */
function NewEventButton() {
  const user = useCurrentUser();
  const myClubs = useQuery(api.clubs.management.getMyClubs, {});
  const [open, setOpen] = useState(false);
  const runsClub =
    !!myClubs?.sponsoring.length ||
    !!myClubs?.memberOf.some((club) => club.role === "LEADER" || club.role === "SPONSOR");

  if (!runsClub && !hasAnyRole(user, EVENT_GENERAL_CREATOR_ROLES)) return null;
  return (
    <>
      <IconButton icon={Plus} label="New event" variant="ghost" onPress={() => setOpen(true)} />
      <CreateEventSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function EventsView({ menu }: { menu: HeaderMenu }) {
  const refreshControl = usePullToRefresh();
  const events = useQuery(api.events.events.list, {});
  const [search, setSearch] = useState("");
  const [showPast, setShowPast] = useState(false);

  const filteredEvents = useMemo(() => {
    const value = search.trim().toLowerCase();
    return (events ?? []).filter((event: any) => {
      if (!value) return true;
      return [event.title, event.description, event.location, event.club?.name, event.status]
        .filter(Boolean)
        .some((item) => String(item).toLowerCase().includes(value));
    });
  }, [events, search]);

  const [openedAt] = useState(() => Date.now());
  const { upcoming, past } = useMemo(() => {
    const isPast = (event: any) => (event.endAt ?? event.startAt) < openedAt || event.status === "CANCELLED";
    return {
      upcoming: byDay(filteredEvents.filter((event: any) => !isPast(event))),
      past: byDay(filteredEvents.filter(isPast)).reverse(),
    };
  }, [filteredEvents, openedAt]);
  // A search looks through everything, so a match in the past isn't missed.
  const pastShown = showPast || !!search.trim();

  return (
    <Screen
      header={<AppHeader menu={menu} search={{ value: search, onChange: setSearch, placeholder: "Search events" }} action={<NewEventButton />} />}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      <DataBoundary data={events} emptyTitle="No events scheduled">
        {() =>
          filteredEvents.length ? (
            <View style={{ gap: spacing.lg }}>
              {upcoming.length ? null : (
                <Empty icon={Search} phoenix={!search.trim()} title={search.trim() ? "No upcoming matches" : "Nothing coming up"} />
              )}
              {[...upcoming, ...(pastShown ? past : [])].map(([date, dateEvents]) => (
                <AgendaDay key={date} date={new Date(date)}>
                  {dateEvents.map((event) => <EventRow key={event._id} event={event} />)}
                </AgendaDay>
              ))}
              {past.length && !search.trim() ? (
                <Button
                  title={showPast ? "Hide past events" : "Show past events"}
                  size="sm"
                  variant="ghost"
                  onPress={() => setShowPast((current) => !current)}
                />
              ) : null}
            </View>
          ) : (
            <Empty icon={Search} title="No events found" />
          )
        }
      </DataBoundary>
    </Screen>
  );
}

/** Events grouped under the day they start. */
function byDay(events: any[]) {
  const groups = new Map<string, any[]>();
  for (const event of events) {
    const key = new Date(event.startAt).toDateString();
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups.entries()];
}

function EventRow({ event }: { event: any }) {
  const { color } = useTheme();
  const clock = useClock();
  const status = event.status === "PUBLISHED" ? null : sentenceCaseEnum(event.status);

  return (
    <AgendaRow
      source={event.club ? "CLUB" : "SCHOOL"}
      title={event.title}
      lines={[
        [clock.range(event.startAt, event.endAt), event.location, event.club?.name].filter(Boolean).join(" · "),
        status,
      ]}
      accessibilityLabel={`Open ${event.title}`}
      onPress={() => router.push(`/events/${event._id}` as any)}
      trailing={<ChevronRight size={18} color={color("mutedForeground")} strokeWidth={1.75} />}
    />
  );
}
