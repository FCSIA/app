import { useMemo, useState, type ReactNode } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Check, ChevronDown, ChevronRight, Ellipsis, Link2, Lock, Pencil, Plus, Trash2, UserPlus } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { AppHeader, type HeaderMenu } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import {
  Avatar,
  Button,
  CompactList,
  CompactListItem,
  CompactSearchField,
  Empty,
  FilterChip,
  IconButton,
  PressableScale,
  RowGroup,
  Section,
  ListRow,
  Sheet,
  Txt,
  useToast,
  ScrollRow,
} from "@/components/ui";
import { FriendLinkSheet } from "@/features/friends/friend-link-sheet";
import { NameSheet } from "@/components/name-sheet";
import { PersonSheet } from "@/features/friends/person-sheet";
import { BlockMark } from "@/features/schedule/period-badge";
import { ScheduleTable } from "@/features/schedule/schedule-table";
import { useCurrentUser } from "@/lib/auth";
import { success } from "@/lib/haptics";
import { dropRequest, markFriendship } from "@/features/friends/optimistic";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useOfflineValue } from "@/lib/offline-cache";
import { calendarQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { layout, radii, rowInset, spacing } from "@/lib/tokens";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { SCHOOL_WEEKDAY_LABELS, lunchPeriodNumber, schoolDateKey, weekdayForDateKey, type SchoolWeekday } from "~/apps/shared/school-time";
import { countTogether, friendDayRows, schoolDayIsOver, togetherSummary, upcomingSchoolDays } from "~/apps/shared/schedule/friend-overlap";
import { displayName, greetingName } from "~/apps/shared/user-name";

type Dashboard = FunctionReturnType<typeof api.schedule.dashboard.get>;
type Friend = Dashboard["friends"][number];
type GroupId = Id<"studentScheduleGroups">;
type Show = "people" | "day";

/** Friends, groups of friends, and who you share each part of the day with. */
export function FriendsView({ menu }: { menu: HeaderMenu }) {
  const [adding, setAdding] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const refreshControl = usePullToRefresh();
  const viewer = useCurrentUser();
  const dashboardQuery = calendarQueries.mySchedule();
  const data = useOfflineValue("schedule", useQuery(dashboardQuery.query, dashboardQuery.args));

  return (
    <Screen
      key={viewer?._id ?? "signed-out"}
      header={<AppHeader menu={menu} action={<IconButton icon={UserPlus} label="Add friends" variant="ghost" onPress={() => setAdding(true)} />} />}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      <DataBoundary
        data={data.isOffline && data.value === undefined ? null : data.value}
        emptyTitle={data.isOffline ? "Reconnect to load your friends" : "Friends unavailable"}
      >
        {(dashboard) => <Friends dashboard={dashboard} onAddFriends={() => setAdding(true)} />}
      </DataBoundary>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add friends" scrollable>
        <FindStudents
          onInvite={() => {
            setAdding(false);
            setLinkOpen(true);
          }}
        />
      </Sheet>
      <FriendLinkSheet open={linkOpen} onClose={() => setLinkOpen(false)} />
    </Screen>
  );
}

function Friends({ dashboard, onAddFriends }: { dashboard: Dashboard; onAddFriends: () => void }) {
  const { showToast } = useToast();
  const [show, setShow] = useState<Show>("people");
  const [groupId, setGroupId] = useState<GroupId | null>(null);
  const [groupForm, setGroupForm] = useState<"new" | "rename" | null>(null);
  const [addingToGroup, setAddingToGroup] = useState(false);
  const [groupMenu, setGroupMenu] = useState(false);
  const [pickingDay, setPickingDay] = useState(false);
  const { color } = useTheme();
  const [profile, setProfile] = useState<Friend | null>(null);
  const [days] = useState(() => upcomingSchoolDays(5));
  const [dateKey, setDateKey] = useState(() =>
    dashboard.resolvedDay.dateKey === days[0] && schoolDayIsOver(dashboard.resolvedDay.blocks) ? days[1]! : days[0]!,
  );
  const weekday = weekdayForDateKey(dateKey);
  const day = useQuery(api.schedule.dashboard.getDay, { dateKey });
  const groups = useQuery(api.schedule.groups.listMine, {});
  const selectedGroup = groups?.find((group) => group.id === groupId);
  const group = useQuery(api.schedule.groups.get, selectedGroup ? { groupId: selectedGroup.id } : "skip");
  const createGroup = useMutation(api.schedule.groups.create);
  const renameGroup = useMutation(api.schedule.groups.rename);
  const deleteGroup = useMutation(api.schedule.groups.remove);
  const removeMember = useMutation(api.schedule.groups.removeMember);
  const removeFriend = useMutation(api.schedule.friends.remove);

  const friends = useMemo(() => {
    if (!selectedGroup) return dashboard.friends;
    const members = new Set(group?.members.map((member) => member.user._id));
    return dashboard.friends.filter((friend) => members.has(friend.user._id));
  }, [dashboard.friends, group, selectedGroup]);
  // A break or a day without class periods has nothing to compare, so show the usual one.
  const usual = !!day && !day.blocks.some((block) => block.periodNumber !== null);
  const blocks = useMemo(
    () => (usual ? usualBlocks(dashboard, weekday) : (day?.blocks ?? [])),
    [dashboard, day?.blocks, usual, weekday],
  );
  const rows = useMemo(
    () => friendDayRows(blocks, friends.filter((friend) => friend.visibility === "PUBLIC" && friend.schedule), weekday),
    [blocks, friends, weekday],
  );
  const together = useMemo(() => countTogether(rows), [rows]);
  const sharedPeriods = useMemo(() => {
    const shared = new Map<string, Set<number>>();
    for (const row of rows) {
      if (row.block.periodNumber === null) continue;
      for (const { friend } of row.together) {
        const periods = shared.get(friend.user._id) ?? new Set<number>();
        shared.set(friend.user._id, periods.add(row.block.periodNumber));
      }
    }
    return shared;
  }, [rows]);

  async function run(task: () => Promise<unknown>, done: string, problem: string) {
    try {
      await task();
      showToast({ title: done, tone: "success" });
      return true;
    } catch (error) {
      showToast({ title: problem, body: errorMessage(error) });
      return false;
    }
  }

  function confirmDeleteGroup(id: GroupId, name: string) {
    Alert.alert(`Delete ${name}?`, "Your friends stay your friends.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete group",
        style: "destructive",
        onPress: () =>
          void run(() => deleteGroup({ groupId: id }), "Group deleted", "Group not deleted").then((deleted) => deleted && setGroupId(null)),
      },
    ]);
  }

  function confirmRemoveFriend(friend: Friend) {
    Alert.alert(
      `Remove ${greetingName(friend.user)}?`,
      "You’ll stop seeing each other’s schedules. To be friends again, one of you sends a new request.",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setProfile(null);
            void run(() => removeFriend({ otherUserId: friend.user._id }), "Friend removed", "Friend not removed");
          },
        },
      ],
    );
  }

  function fromGroupMenu(next: () => void) {
    setGroupMenu(false);
    next();
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Requests dashboard={dashboard} />

      {dashboard.friends.length === 0 ? (
        <Empty
          phoenix
          title="See your day with friends"
          action={<Button title="Add friends" icon={UserPlus} onPress={onAddFriends} />}
        />
      ) : (
        <>
          <ScrollRow>
            <FilterChip label={dayLabel(dateKey)} menu quiet onPress={() => setPickingDay(true)} />
            <FilterChip label="By class" quiet selected={show === "day"} onPress={() => setShow(show === "people" ? "day" : "people")} />
            <FilterChip label={`All ${dashboard.friends.length}`} quiet selected={!selectedGroup} onPress={() => setGroupId(null)} />
            {(groups ?? []).map((item) => (
              <FilterChip
                key={item.id}
                label={`${item.name} ${item.memberCount}`}
                quiet
                selected={selectedGroup?.id === item.id}
                onPress={() => setGroupId(item.id)}
              />
            ))}
            <FilterChip label="+ New group" quiet onPress={() => setGroupForm("new")} />
          </ScrollRow>

          <Sheet open={pickingDay} onClose={() => setPickingDay(false)} title="Compare schedules on">
            <RowGroup inset={spacing.lg}>
              {days.map((key) => (
                <ListRow
                  key={key}
                  title={dayLabel(key)}
                  trailing={key === dateKey ? <Check size={18} color={color("primary")} strokeWidth={1.75} /> : null}
                  onPress={() => {
                    setDateKey(key);
                    setPickingDay(false);
                  }}
                />
              ))}
            </RowGroup>
          </Sheet>

          <View style={{ gap: layout.groupGap }}>
            {selectedGroup ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Txt variant="section" accessibilityRole="header">{selectedGroup.name}</Txt>
                <IconButton icon={Ellipsis} label={`${selectedGroup.name} options`} size="sm" variant="ghost" onPress={() => setGroupMenu(true)} />
              </View>
            ) : null}
            {selectedGroup && group === undefined ? null : friends.length === 0 ? (
              <Button title="Add friends" icon={Plus} variant="secondary" onPress={() => setAddingToGroup(true)} />
            ) : show === "people" ? (
              <RowGroup inset={rowInset(40)}>
                {friends.map((friend) => (
                  <FriendRow
                    key={friend.id}
                    friend={friend}
                    summary={together.has(friend.user._id) ? togetherSummary(together.get(friend.user._id), "") : null}
                    onMore={() => setProfile(friend)}
                  >
                    {friend.schedule && weekday ? (
                      <ScheduleTable
                        day={weekday}
                        entries={friend.schedule.entries}
                        blocks={dashboard.blocks}
                        lunchPeriod={friend.schedule.lunchPeriod}
                        sharedPeriods={sharedPeriods.get(friend.user._id)}
                        embedded
                      />
                    ) : null}
                  </FriendRow>
                ))}
              </RowGroup>
            ) : (
              <DayRows key={dateKey} rows={rows} />
            )}
            {usual && weekday ? (
              <Txt variant="caption" tone="muted">{day.name}, so this is a regular {SCHOOL_WEEKDAY_LABELS[weekday]}</Txt>
            ) : null}
          </View>
        </>
      )}

      <NameSheet
        open={groupForm !== null}
        title={groupForm === "rename" ? "Rename group" : "New group"}
        submitLabel={groupForm === "rename" ? "Save" : "Create group"}
        initialName={groupForm === "rename" ? selectedGroup?.name : ""}
        onClose={() => setGroupForm(null)}
        onSubmit={(name) =>
          groupForm === "rename" && selectedGroup
            ? run(() => renameGroup({ groupId: selectedGroup.id, name }), "Group renamed", "Group not renamed")
            : run(async () => setGroupId((await createGroup({ name })).id), "Group created", "Group not created")
        }
      />
      {selectedGroup ? (
        <Sheet open={groupMenu} onClose={() => setGroupMenu(false)} title={selectedGroup.name}>
          <RowGroup>
            <ListRow icon={UserPlus} title="Add friends" trailing={null} onPress={() => fromGroupMenu(() => setAddingToGroup(true))} />
            <ListRow icon={Pencil} title="Rename" trailing={null} onPress={() => fromGroupMenu(() => setGroupForm("rename"))} />
            <ListRow
              icon={Trash2}
              title="Delete group"
              destructive
              trailing={null}
              onPress={() => fromGroupMenu(() => confirmDeleteGroup(selectedGroup.id, selectedGroup.name))}
            />
          </RowGroup>
        </Sheet>
      ) : null}
      {selectedGroup ? (
        <AddToGroupSheet
          open={addingToGroup}
          groupId={selectedGroup.id}
          memberIds={new Set(group?.members.map((member) => member.user._id))}
          onClose={() => setAddingToGroup(false)}
        />
      ) : null}
      <PersonSheet
        person={profile?.user ?? null}
        onClose={() => setProfile(null)}
        action={
          !profile
            ? undefined
            : selectedGroup
              ? {
                  title: `Remove from ${selectedGroup.name}`,
                  onPress: () => {
                    setProfile(null);
                    void run(
                      () => removeMember({ groupId: selectedGroup.id, friendId: profile.user._id }),
                      "Removed from group",
                      "Not removed from group",
                    );
                  },
                }
              : { title: "Remove friend", onPress: () => confirmRemoveFriend(profile) }
        }
      />
      {show === "day" && rows.length > 0 && !dashboard.mySchedule ? (
        <Txt>Fill in your own schedule to see who is in class with you.</Txt>
      ) : null}
    </View>
  );
}

function FindStudents({ onInvite }: { onInvite: () => void }) {
  const [search, setSearch] = useState("");
  const query = search.trim();
  const results = useQuery(api.schedule.friends.search, query.length >= 2 ? { query, limit: 10 } : "skip");
  const sendRequest = useMutation(api.schedule.friends.sendRequest).withOptimisticUpdate((store, { friendId }) =>
    markFriendship(store, friendId, "REQUEST_SENT"),
  );
  const acceptRequest = useMutation(api.schedule.friends.acceptRequest).withOptimisticUpdate((store, { requesterId }) => {
    markFriendship(store, requesterId, "FRIENDS");
    dropRequest(store, requesterId);
  });
  const { showToast } = useToast();

  async function answer(student: NonNullable<typeof results>[number]) {
    const accepting = student.friendshipStatus === "REQUEST_RECEIVED";
    try {
      if (accepting) await acceptRequest({ requesterId: student._id });
      else await sendRequest({ friendId: student._id });
      void success();
    } catch (error) {
      showToast({ title: "Friend request not updated", body: errorMessage(error), tone: "warning" });
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <CompactSearchField
        accessibilityLabel="Find a student"
        placeholder="Find a student"
        value={search}
        onChangeText={setSearch}
        onClear={() => setSearch("")}
      />
      {results?.length ? (
        <CompactList>
          {results.map((student) => (
            <CompactListItem
              key={student._id}
              leading={<Avatar person={student} size={32} />}
              title={displayName(student)}
              trailing={
                student.friendshipStatus === "FRIENDS" || student.friendshipStatus === "REQUEST_SENT" ? (
                  <Txt variant="caption" tone="muted">{student.friendshipStatus === "FRIENDS" ? "Friends" : "Pending"}</Txt>
                ) : (
                  <Button
                    title={student.friendshipStatus === "REQUEST_RECEIVED" ? "Accept" : "Add"}
                    accessibilityLabel={`${student.friendshipStatus === "REQUEST_RECEIVED" ? "Accept" : "Add"} ${displayName(student)}`}
                    size="sm"
                    onPress={() => void answer(student)}
                  />
                )
              }
            />
          ))}
        </CompactList>
      ) : results && query.length >= 2 ? (
        <Txt>No students found</Txt>
      ) : null}
      <RowGroup>
        <ListRow icon={Link2} title="Invite with a link" onPress={onInvite} />
      </RowGroup>
    </View>
  );
}

function Requests({ dashboard }: { dashboard: Dashboard }) {
  const accept = useMutation(api.schedule.friends.acceptRequest).withOptimisticUpdate((store, { requesterId }) => {
    markFriendship(store, requesterId, "FRIENDS");
    dropRequest(store, requesterId);
  });
  const remove = useMutation(api.schedule.friends.remove).withOptimisticUpdate((store, { otherUserId }) =>
    dropRequest(store, otherUserId),
  );
  const { showToast } = useToast();
  const { incomingRequests, outgoingRequests } = dashboard;
  if (!incomingRequests.length && !outgoingRequests.length) return null;

  async function run(task: () => Promise<unknown>, done: string) {
    try {
      await task();
      showToast({ title: done, tone: "success" });
    } catch (error) {
      showToast({ title: "Friend request not updated", body: errorMessage(error), tone: "warning" });
    }
  }

  return (
    <Section title="Requests">
      <CompactList>
        {incomingRequests.map((request) => (
          <CompactListItem
            key={request.id}
            leading={<Avatar person={request.user} size={32} />}
            title={displayName(request.user)}
            trailing={
              <View style={{ flexDirection: "row", gap: spacing.xs }}>
                <Button
                  title="Decline"
                  accessibilityLabel={`Decline ${displayName(request.user)}`}
                  size="sm"
                  variant="ghost"
                  onPress={() => void run(() => remove({ otherUserId: request.user._id }), "Request declined")}
                />
                <Button
                  title="Accept"
                  accessibilityLabel={`Accept ${displayName(request.user)}`}
                  size="sm"
                  onPress={() => void run(() => accept({ requesterId: request.user._id }), "Friend added")}
                />
              </View>
            }
          />
        ))}
        {outgoingRequests.map((request) => (
          <CompactListItem
            key={request.id}
            leading={<Avatar person={request.user} size={32} />}
            title={displayName(request.user)}
            trailing={
              <Button
                title="Cancel"
                accessibilityLabel={`Cancel request to ${displayName(request.user)}`}
                size="sm"
                variant="ghost"
                onPress={() => void run(() => remove({ otherUserId: request.user._id }), "Request canceled")}
              />
            }
          />
        ))}
      </CompactList>
    </Section>
  );
}

function FriendRow({
  friend,
  summary,
  onMore,
  children,
}: {
  friend: Friend;
  /** What they share with you that day, or nothing when it is no classes. */
  summary: string | null;
  onMore: () => void;
  children: ReactNode;
}) {
  const { color } = useTheme();
  const [open, setOpen] = useState(false);
  const name = displayName(friend.user);
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <View>
      <View style={{ minHeight: 72, paddingVertical: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.xs, flexDirection: "row", alignItems: "center" }}>
        <PressableScale
          disabled={!friend.schedule}
          accessibilityLabel={`${name}, ${friend.schedule ? summary ?? "no classes together" : "doesn’t share their schedule"}`}
          accessibilityState={friend.schedule ? { expanded: open } : undefined}
          onPress={() => setOpen((current) => !current)}
          style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md }}
        >
          <Avatar person={friend.user} size={40} />
          <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>
            <Txt style={{ fontWeight: "600" }} numberOfLines={1}>{name}</Txt>
            {friend.schedule && summary ? <Txt prose variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>{summary}</Txt> : null}
          </View>
          {friend.schedule
            ? <Chevron size={17} color={color("mutedForeground")} strokeWidth={1.75} />
            : <Lock size={15} color={color("mutedForeground")} strokeWidth={1.75} />}
        </PressableScale>
        <IconButton icon={Ellipsis} label={`${greetingName(friend.user)}’s profile and options`} size="sm" variant="ghost" onPress={onMore} />
      </View>
      {open ? children : null}
    </View>
  );
}

type DayRow = ReturnType<typeof friendDayRows<Dashboard["resolvedDay"]["blocks"][number], Friend>>[number];

/** Your day, period by period, with the friends who share it. */
function DayRows({ rows }: { rows: DayRow[] }) {
  const { color, cardBorder, cardShadow } = useTheme();
  const [openKey, setOpenKey] = useState<string | null>(null);
  if (!rows.length) return <Txt>No classes this day.</Txt>;

  return (
    <View style={{ borderRadius: radii.lg, borderWidth: cardBorder, boxShadow: cardShadow, borderColor: color("border"), backgroundColor: color("card"), overflow: "hidden" }}>
      {rows.map(({ block, together, elsewhere }, index) => {
        const title = block.kind === "LUNCH" ? "Lunch" : (block.entry?.course?.title ?? block.entry?.className ?? block.displayLabel);
        const open = openKey === block.key;
        return (
          <View key={block.key}>
            {index ? <View style={{ height: StyleSheet.hairlineWidth, marginLeft: rowInset(28), marginRight: layout.cardPadding, backgroundColor: color("border") }} /> : null}
            <PressableScale
              disabled={block.periodNumber === null}
              accessibilityLabel={`${title}, ${together.length} ${together.length === 1 ? "friend" : "friends"} with you`}
              accessibilityState={{ expanded: open }}
              onPress={() => setOpenKey(open ? null : block.key)}
              style={{ minHeight: layout.rowMinHeight, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: layout.cardPadding, paddingVertical: layout.rowPadding }}
            >
              <BlockMark periodNumber={block.periodNumber} isLunch={block.kind === "LUNCH"} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={2} style={{ fontWeight: "500" }}>{title}</Txt>
              </View>
              <View style={{ flexDirection: "row" }}>
                {together.slice(0, 4).map(({ friend }, position) => (
                  <View key={friend.id} style={{ marginLeft: position ? -8 : 0, borderRadius: radii.pill, borderWidth: 2, borderColor: color("card") }}>
                    <Avatar person={friend.user} size={32} />
                  </View>
                ))}
              </View>
              {together.length > 4 ? <Txt variant="caption" tone="muted">+{together.length - 4}</Txt> : null}
            </PressableScale>
            {open ? (
              <View style={{ paddingLeft: rowInset(28), paddingRight: spacing.lg, paddingBottom: spacing.lg, gap: layout.textGap }}>
                <Txt variant="label">
                  {together.length ? `With you: ${together.map(({ friend }) => greetingName(friend.user)).join(", ")}` : "No friends in this one"}
                </Txt>
                {elsewhere.map(({ friend, slot }) => (
                  <Txt key={friend.id} variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>
                    {greetingName(friend.user)}: {slot?.kind === "LUNCH" ? "Lunch" : slot ? (slot.entry.course?.title ?? slot.entry.className) : "Not filled in"}
                  </Txt>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function AddToGroupSheet({
  open,
  groupId,
  memberIds,
  onClose,
}: {
  open: boolean;
  groupId: GroupId;
  memberIds: Set<string>;
  onClose: () => void;
}) {
  const eligible = useQuery(api.schedule.groups.listEligibleFriends, open ? {} : "skip");
  const addMember = useMutation(api.schedule.groups.addMember);
  const { showToast } = useToast();
  const [pending, setPending] = useState<string | null>(null);
  const available = (eligible ?? []).filter((friend) => !memberIds.has(friend._id));

  async function add(friendId: Id<"users">) {
    setPending(friendId);
    try {
      await addMember({ groupId, friendId });
    } catch (error) {
      showToast({ title: "Not added to group", body: errorMessage(error) });
    } finally {
      setPending(null);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add to group" scrollable>
      {available.length ? (
        <CompactList>
          {available.map((friend) => (
            <CompactListItem
              key={friend._id}
              leading={<Avatar person={friend} size={32} />}
              title={displayName(friend)}
              trailing={
                <Button
                  title="Add"
                  accessibilityLabel={`Add ${displayName(friend)}`}
                  size="sm"
                  variant="secondary"
                  disabled={pending !== null}
                  loading={pending === friend._id}
                  onPress={() => void add(friend._id)}
                />
              }
            />
          ))}
        </CompactList>
      ) : eligible ? (
        <Txt>All your friends are in this group.</Txt>
      ) : null}
      <Button title="Done" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}

/** The regular classes for a weekday, in the shape of a dated school day. */
function usualBlocks({ blocks, mySchedule }: Dashboard, weekday: SchoolWeekday | null): Dashboard["resolvedDay"]["blocks"] {
  const lunch = mySchedule?.lunchPeriod ? lunchPeriodNumber(mySchedule.lunchPeriod) : null;
  return blocks
    .filter((block) => block.weekday === weekday)
    .sort((left, right) => left.startTime.localeCompare(right.startTime))
    .map((block, position) => {
      const isLunch = block.periodNumber !== null && block.periodNumber === lunch;
      return {
        ...block,
        position,
        key: block.id,
        kind: block.periodNumber === null ? "CUSTOM" : isLunch ? "LUNCH" : "PERIOD",
        displayLabel: isLunch ? "Lunch" : block.label,
        entry: isLunch
          ? null
          : (mySchedule?.entries.find((entry) => entry.weekday === weekday && entry.periodNumber === block.periodNumber) ?? null),
      };
    });
}

function dayLabel(key: string) {
  if (key === schoolDateKey()) return "Today";
  const weekday = weekdayForDateKey(key);
  return weekday ? SCHOOL_WEEKDAY_LABELS[weekday] : "";
}
