import { errorMessage } from "@/lib/errors";
import { calendarEntryDays } from '~/apps/shared/calendar-date';
import { displayName } from '~/apps/shared/user-name';
import { useMemo, useState } from "react";
import { Alert, View } from "react-native";
import { ChevronLeft, ChevronRight, Ellipsis, Link2, ListFilter, Pencil, Plus, Trash2, UserPlus } from "lucide-react-native";
import { useMutation, useQuery } from "@/lib/convex-react";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { AppHeader, type HeaderMenu } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import {
  Avatar,
  Button,
  ChipGroup,
  IconButton,
  ListRow,
  RowGroup,
  Sheet,
  TextField,
  Txt,
  useToast,
} from "@/components/ui";
import { AgendaDay, AgendaRow } from "@/features/calendar/agenda";
import { ReminderSheet, type EditableReminder } from "@/features/calendar/reminder-sheet";
import { MonthGrid } from "@/features/calendar/month-grid";
import { useCourseTitle } from "@/features/calendar/use-course-title";
import { calendarQueries } from "@/lib/tab-queries";
import { getAppPersona } from "@/lib/persona";
import { useLiveCurrentUser } from "@/lib/auth";
import { CALENDAR_SOURCES as sources, monthRange } from "@/lib/calendar-window";
import { useClock } from "@/lib/clock";
import { warning } from "@/lib/haptics";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";
import { api } from "~/apps/convex/src/_generated/api";

const sourceFilterLabels: Record<(typeof sources)[number], string> = {
  DISTRICT: "District",
  SCHOOL: "School",
  CLUB: "Clubs",
  FLEX_FRIDAY: "Flex",
  PERSONAL: "Personal",
  EXTERNAL: "Connected",
};
const sourceDisplayLabels = { ...sourceFilterLabels, CLUB: "Club" };

/** The days an entry shows on. The person's own all-day entries start at local midnight, connected ones at UTC midnight. */
function entryDays(
  entry: { startAt: number; endAt?: number; allDay?: boolean; source: string },
  range: { start: Date; end: Date },
) {
  if (!entry.allDay || entry.source === "EXTERNAL") {
    return calendarEntryDays(entry.startAt, entry.endAt, entry.allDay === true, range.start, range.end);
  }
  const utcDay = (timestamp: number) => {
    const date = new Date(timestamp);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  };
  return calendarEntryDays(utcDay(entry.startAt), entry.endAt && utcDay(entry.endAt), true, range.start, range.end);
}

export function MonthView({ menu }: { menu: HeaderMenu }) {
  const refreshControl = usePullToRefresh();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const clock = useClock();
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [activeSources, setActiveSources] = useState<(typeof sources)[number][]>([
    ...sources,
  ]);
  const [reminderSheet, setReminderSheet] = useState<{ start: Date; reminder?: EditableReminder } | null>(null);
  const [showConnections, setShowConnections] = useState(false);
  const [connection, setConnection] = useState({ name: "Canvas", url: "" });
  const [shareEntry, setShareEntry] = useState<any | null>(null);
  const [selectedFriendIds, setSelectedFriendIds] = useState<Id<"users">[]>([]);
  const [pendingInviteId, setPendingInviteId] = useState<Id<"calendarInvites"> | null>(null);
  const [sharing, setSharing] = useState(false);
  const user = useLiveCurrentUser();
  const canShareWithFriends = getAppPersona(user) === "student";
  const range = monthRange(offset);
  const monthEntries = calendarQueries.month(offset, activeSources);
  const entries = useQuery(monthEntries.query, monthEntries.args);
  const removeShared = useMutation(api.events.calendar.removeSharedEntry);
  const removeEntry = useMutation(api.events.calendar.remove);
  const externalCalendars = calendarQueries.externalCalendars();
  const subscriptions = useQuery(externalCalendars.query, externalCalendars.args) ?? [];
  const createConnection = useMutation(api.events.externalCalendars.createIcs);
  const removeConnection = useMutation(api.events.externalCalendars.remove);
  const inviteFriends = useMutation(api.events.calendar.inviteFriends);
  const respondToInvite = useMutation(api.events.calendar.respondToInvite);
  const friends = useQuery(
    api.events.calendar.listEligibleFriends,
    shareEntry && canShareWithFriends ? {} : "skip",
  );
  const pendingInvitesQuery = calendarQueries.pendingInvites();
  const pendingInvites = useQuery(pendingInvitesQuery.query, pendingInvitesQuery.args) ?? [];
  const { showToast } = useToast();
  const { color, cardBorder, cardShadow } = useTheme();

  const filteredEntries = useMemo(() => {
    const search = query.trim().toLowerCase();
    return (entries ?? []).filter((entry: any) => {
      if (!search) return true;
      return [entry.title, entry.description, entry.location, entry.source]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search));
    });
  }, [entries, query]);

  const groupedEntries = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const entry of filteredEntries) {
      for (const date of entryDays(entry, range)) {
        const key = date.toDateString();
        groups.set(key, [...(groups.get(key) ?? []), entry]);
      }
    }
    return [...groups.entries()].sort(([left], [right]) => new Date(left).getTime() - new Date(right).getTime());
  }, [filteredEntries, range.start.getTime(), range.end.getTime()]);
  const dayCounts = useMemo(
    () => new Map(groupedEntries.map(([date, dateEntries]) => [date, dateEntries.length])),
    [groupedEntries],
  );
  const visibleEntries = selectedDay ? groupedEntries.filter(([date]) => date === selectedDay) : groupedEntries;

  /** Starts on the tapped day, so nobody has to pick the same date twice. */
  function openCreate() {
    const start = selectedDay ? new Date(selectedDay) : new Date();
    start.setHours(new Date().getHours() + 1, 0, 0, 0);
    setReminderSheet({ start });
  }

  function changeMonth(step: number) {
    setSelectedDay(null);
    setOffset((value) => value + step);
  }

  async function submitConnection() {
    if (!connection.name.trim() || !connection.url.trim()) {
      showToast({ title: "Add a name and HTTPS ICS URL" });
      return;
    }
    try {
      await createConnection({ displayName: connection.name, feedUrl: connection.url });
      setConnection({ name: "Canvas", url: "" });
      setShowConnections(false);
      showToast({ title: "Calendar connected", tone: "success" });
    } catch (error) {
      showToast({ title: "Calendar not connected", body: errorMessage(error) });
    }
  }

  function toggleSource(source: (typeof sources)[number]) {
    setActiveSources((current) =>
      current.includes(source)
        ? current.filter((item) => item !== source)
        : [...current, source],
    );
  }

  function confirmDelete(entry: any) {
    void warning();
    // A friend's shared reminder only leaves this person's calendar.
    const isShared = !!entry.inviteId;
    Alert.alert(isShared ? `Remove “${entry.title}” from your calendar?` : `Delete “${entry.title}”?`, undefined, [
      { text: "Keep", style: "cancel" },
      {
        text: isShared ? "Remove" : "Delete",
        style: "destructive",
        onPress: () =>
          (isShared ? removeShared({ inviteId: entry.inviteId }) : removeEntry({ entryId: entry._id })).catch((error) =>
            showToast({
              title: isShared ? "Entry not removed" : "Entry not deleted",
              body: errorMessage(error),
            }),
          ),
      },
    ]);
  }

  function openShare(entry: any) {
    setSelectedFriendIds([]);
    setShareEntry(entry);
  }

  function toggleFriend(friendId: Id<"users">) {
    setSelectedFriendIds((current) => {
      if (current.includes(friendId)) {
        return current.filter((id) => id !== friendId);
      }
      if (current.length >= 20) {
        showToast({ title: "You can invite up to 20 friends" });
        return current;
      }
      return [...current, friendId];
    });
  }

  async function sendInvites() {
    if (!shareEntry || selectedFriendIds.length === 0) return;
    setSharing(true);
    try {
      const result = await inviteFriends({
        entryId: shareEntry._id,
        friendIds: selectedFriendIds,
      });
      setShareEntry(null);
      setSelectedFriendIds([]);
      showToast({
        title: result.invited === 1 ? "Invite sent" : `${result.invited} invites sent`,
        tone: "success",
      });
    } catch (error) {
      showToast({
        title: "Invites not sent",
        body: errorMessage(error),
      });
    } finally {
      setSharing(false);
    }
  }

  async function respondToCalendarInvite(
    inviteId: Id<"calendarInvites">,
    accept: boolean,
  ) {
    setPendingInviteId(inviteId);
    try {
      await respondToInvite({ inviteId, accept });
      showToast({
        title: accept ? "Added to your calendar" : "Invite declined",
        tone: "success",
      });
    } catch (error) {
      showToast({
        title: "Invite not answered",
        body: errorMessage(error),
      });
    } finally {
      setPendingInviteId(null);
    }
  }

  return (
    <Screen
      header={
        <AppHeader
          menu={menu}
          search={{ value: query, onChange: setQuery, placeholder: "Search this month" }}
          action={
            <>
              <IconButton icon={ListFilter} label="Calendars to show" variant="ghost" onPress={() => setFiltersOpen(true)} />
              <IconButton icon={Plus} label="Add to calendar" variant="ghost" onPress={openCreate} />
            </>
          }
        />
      }
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <IconButton
            icon={ChevronLeft}
            label="Previous month"
            variant="ghost"
            onPress={() => changeMonth(-1)}
          />
          <Txt variant="section" style={{ flex: 1, textAlign: "center" }}>
            {range.start.toLocaleString(undefined, { month: "long", year: "numeric" })}
          </Txt>
          <IconButton
            icon={ChevronRight}
            label="Next month"
            variant="ghost"
            onPress={() => changeMonth(1)}
          />
        </View>

        <MonthGrid month={range.start} counts={dayCounts} selected={selectedDay} onSelect={setSelectedDay} />
      </View>

      {pendingInvites.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          <Txt variant="section" accessibilityRole="header">Invitations</Txt>
          {pendingInvites.map((invite) => (
            <View
              key={invite._id}
              style={{
                gap: spacing.md,
                borderRadius: radii.lg,
                borderWidth: cardBorder,
                boxShadow: cardShadow,
                borderColor: color("border"),
                backgroundColor: color("card"),
                padding: spacing.lg,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Avatar person={invite.sender} size={40} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Txt numberOfLines={2} style={{ fontWeight: "600" }}>
                    {invite.entry.title}
                  </Txt>
                  <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>
                    {clock.range(invite.entry.startAt, invite.entry.endAt)} · {displayName(invite.sender)}
                  </Txt>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Button
                  title="Accept"
                  size="sm"
                  loading={pendingInviteId === invite._id}
                  disabled={pendingInviteId !== null}
                  onPress={() => void respondToCalendarInvite(invite._id, true)}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Decline"
                  size="sm"
                  variant="tertiary"
                  disabled={pendingInviteId !== null}
                  onPress={() => void respondToCalendarInvite(invite._id, false)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <DataBoundary data={entries} emptyTitle="Nothing this month">
        {() =>
          visibleEntries.length ? (
            <View style={{ gap: spacing.lg }}>
              {visibleEntries.map(([date, dateEntries]) => (
                <CalendarDayGroup
                  key={date}
                  date={new Date(date)}
                  entries={dateEntries}
                  onDelete={confirmDelete}
                  onEdit={(entry) => setReminderSheet({ start: new Date(entry.startAt), reminder: entry })}
                  onShare={canShareWithFriends ? openShare : undefined}
                />
              ))}
            </View>
          ) : (
            <View style={{ alignItems: "center", paddingVertical: spacing.xl }}>
              <Txt>{selectedDay && !query.trim() ? "Nothing on this day." : "No matches."}</Txt>
            </View>
          )
        }
      </DataBoundary>

      <ReminderSheet
        open={reminderSheet !== null}
        reminder={reminderSheet?.reminder}
        initialStart={reminderSheet?.start ?? new Date()}
        onClose={() => setReminderSheet(null)}
      />

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Calendars to show">
        <ChipGroup values={sources} selected={activeSources} labels={sourceFilterLabels} onToggle={toggleSource} />
        <RowGroup>
          <ListRow
            icon={Link2}
            title="Connect a calendar"
            onPress={() => {
              setFiltersOpen(false);
              setShowConnections(true);
            }}
          />
        </RowGroup>
      </Sheet>

      <Sheet open={showConnections} onClose={() => setShowConnections(false)} title="Calendar connections">
        <Txt>Paste a calendar link, such as the one Canvas gives you.</Txt>
        {subscriptions.map((subscription) => (
          <View key={subscription._id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Txt variant="label">{subscription.displayName}</Txt>
              <Txt variant="caption" tone={subscription.status === "ERROR" ? "destructive" : "muted"} numberOfLines={2}>
                {subscription.status === "ERROR" ? subscription.lastError ?? "Not updating" : "Connected"}
              </Txt>
            </View>
            <Button title="Remove" size="sm" variant="destructive" onPress={() => void removeConnection({ subscriptionId: subscription._id })} />
          </View>
        ))}
        <TextField value={connection.name} onChangeText={(name) => setConnection((current) => ({ ...current, name }))} placeholder="Name" />
        <TextField value={connection.url} onChangeText={(url) => setConnection((current) => ({ ...current, url }))} placeholder="Calendar link (ICS)" autoCapitalize="none" keyboardType="url" />
        <Button title="Connect calendar" onPress={() => void submitConnection()} />
      </Sheet>

      <Sheet
        open={shareEntry !== null}
        onClose={() => {
          if (sharing) return;
          setShareEntry(null);
          setSelectedFriendIds([]);
        }}
        title="Share reminder"
        scrollable
      >
        {friends === undefined ? (
          <Txt>Loading friends…</Txt>
        ) : friends.length === 0 ? (
          <Txt>Add a friend first to share reminders.</Txt>
        ) : (
          friends.map((friend) => {
            const selected = selectedFriendIds.includes(friend._id);
            return (
              <ListRow
                key={friend._id}
                leading={<Avatar person={friend} size={36} />}
                title={displayName(friend)}
                trailing={
                  <Button
                    title={selected ? "Selected" : "Select"}
                    size="sm"
                    variant={selected ? "tertiary" : "primary"}
                    onPress={() => toggleFriend(friend._id)}
                    disabled={sharing}
                  />
                }
              />
            );
          })
        )}
        <Button
          title={selectedFriendIds.length === 1 ? "Send invite" : `Send ${selectedFriendIds.length} invites`}
          onPress={() => void sendInvites()}
          loading={sharing}
          disabled={sharing || selectedFriendIds.length === 0}
        />
      </Sheet>
    </Screen>
  );
}

function CalendarDayGroup({
  date,
  entries,
  onDelete,
  onEdit,
  onShare,
}: {
  date: Date;
  entries: any[];
  onDelete: (entry: any) => void;
  onEdit: (entry: any) => void;
  onShare?: (entry: any) => void;
}) {
  return (
    <AgendaDay date={date}>
      {entries.map((entry) => (
        <CalendarEntryRow
          key={entry._id}
          entry={entry}
          onDelete={() => onDelete(entry)}
          onEdit={entry.source === "PERSONAL" && !entry.inviteId ? () => onEdit(entry) : undefined}
          onShare={onShare && !entry.inviteId ? () => onShare(entry) : undefined}
        />
      ))}
    </AgendaDay>
  );
}

function CalendarEntryRow({
  entry,
  onDelete,
  onEdit,
  onShare,
}: {
  entry: any;
  onDelete: () => void;
  onEdit?: () => void;
  onShare?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const clock = useClock();
  const { title, course } = useCourseTitle()(entry);
  const source =
    course ?? sourceDisplayLabels[entry.source as keyof typeof sourceDisplayLabels] ?? entry.source;
  const tag = entry.tags?.[0];
  const showTag = tag && entry.source !== "FLEX_FRIDAY" && !["event", source.toLowerCase()].includes(tag.toLowerCase());
  const choose = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <>
      <AgendaRow
        source={entry.source}
        title={title}
        lines={[
          [
            entry.allDay ? "All day" : clock.range(entry.startAt, entry.endAt),
            entry.location,
            course,
            showTag ? tag : null,
          ].filter(Boolean).join(" · "),
          entry.sharedBy ? `Shared by ${displayName(entry.sharedBy)}` : "eventId" in entry && entry.eventId ? null : entry.description,
        ]}
        trailing={entry.source === "PERSONAL" ? (
          <IconButton icon={Ellipsis} label={`Options for ${entry.title}`} size="sm" variant="ghost" onPress={() => setMenuOpen(true)} />
        ) : null}
      />
      {entry.source === "PERSONAL" ? (
        <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={entry.title}>
          <RowGroup>
            {onEdit ? <ListRow icon={Pencil} title="Edit" trailing={null} onPress={choose(onEdit)} /> : null}
            {onShare ? <ListRow icon={UserPlus} title="Share with friends" trailing={null} onPress={choose(onShare)} /> : null}
            <ListRow icon={Trash2} title={entry.inviteId ? "Remove from my calendar" : "Delete"} destructive trailing={null} onPress={choose(onDelete)} />
          </RowGroup>
        </Sheet>
      ) : null}
    </>
  );
}
