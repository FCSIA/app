import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { ArrowLeft, UserPlus } from "lucide-react-native";
import { Avatar, ClubAvatar, Badge, Button, CompactList, CompactListItem, CompactListSectionHeader, Sheet, Skeleton, Txt, useToast } from "@/components/ui";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import { useCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { layout, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { sentenceCaseEnum } from "~/apps/shared/labels";
import { isStudent } from "~/apps/shared/roles";
import { displayName, regularName } from "~/apps/shared/user-name";

export type SheetPerson = {
  _id: Id<"users">;
  firstName: string;
  lastName: string;
  preferredName?: string | null;
  avatarUrl?: string | null;
  uniqueId?: string;
  roles?: readonly string[];
  isDeveloper?: boolean | null;
};

type PersonSheetProps = {
  /** Null while closed. */
  person: SheetPerson | null;
  /** What this person is here, such as their club role. */
  role?: string | null;
  /** A last action that belongs to the list they were opened from. */
  action?: { title: string; onPress: () => void };
  onClose: () => void;
};

/** Someone's profile: who they are and what you have in common. */
export function PersonSheet({ person, role, action, onClose }: PersonSheetProps) {
  // Profiles opened from inside this one (friends in common), newest last.
  const [trail, setTrail] = useState<{ rootId: string | null; people: SheetPerson[] }>({ rootId: null, people: [] });
  const people = trail.rootId === person?._id ? trail.people : [];
  const shown = people.at(-1) ?? person;

  return (
    <Sheet
      open={person !== null}
      onClose={() => {
        setTrail({ rootId: null, people: [] });
        onClose();
      }}
      scrollable
    >
      {shown ? (
        <PersonDetails
          key={shown._id}
          person={shown}
          role={people.length ? null : role}
          action={people.length ? undefined : action}
          onBack={people.length ? () => setTrail({ rootId: person!._id, people: people.slice(0, -1) }) : undefined}
          onOpenPerson={(next) => setTrail({ rootId: person!._id, people: [...people, next] })}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function PersonDetails({
  person,
  role,
  action,
  onBack,
  onOpenPerson,
  onClose,
}: {
  person: SheetPerson;
  role?: string | null;
  action?: PersonSheetProps["action"];
  onBack?: () => void;
  onOpenPerson: (person: SheetPerson) => void;
  onClose: () => void;
}) {
  const viewer = useCurrentUser();
  const isMe = viewer?._id === person._id;
  const args = isMe ? "skip" : { personId: person._id };
  const context = useQuery(api.schedule.friends.getProfileContext, args);
  const clubs = useQuery(api.clubs.detail.getMutualClubs, args);
  const friends = useQuery(
    api.schedule.friends.listMutualFriends,
    !isMe && context?.mutualFriendCount ? { personId: person._id } : "skip",
  );
  const sendRequest = useMutation(api.schedule.friends.sendRequest);
  const acceptRequest = useMutation(api.schedule.friends.acceptRequest);
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const name = displayName(person);
  const realName = regularName(person);
  const status = context?.friendshipStatus;
  const labels = [...new Set([role, ...(person.roles ?? [])].flatMap((label) => (label ? [sentenceCaseEnum(label)] : [])))];
  const loading = !isMe && (context === undefined || clubs === undefined);
  const classes = context?.scheduleVisibility === "SHARED" ? context.classes : [];

  async function run(task: () => Promise<unknown>, done: string) {
    setSaving(true);
    try {
      await task();
      showToast({ title: done, tone: "success" });
    } catch (error) {
      showToast({ title: "Friend request not updated", body: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: spacing.lg }}>
      {onBack ? <Button title="Back" icon={ArrowLeft} size="sm" variant="ghost" style={{ alignSelf: "flex-start" }} onPress={onBack} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar person={person} size={52} />
        <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Txt variant="section" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
            <DeveloperBadge user={person} />
          </View>
          {realName && realName !== name ? <Txt variant="caption" tone="muted">{realName}</Txt> : null}
          <Txt variant="caption" tone="muted" numberOfLines={1}>
            {[person.uniqueId ? `ID ${person.uniqueId}` : null, ...labels].filter(Boolean).join(" · ")}
          </Txt>
        </View>
        {status === "FRIENDS" ? (
          <Badge label="Friends" color="green" />
        ) : status === "REQUEST_SENT" ? (
          <Badge label="Request sent" />
        ) : null}
      </View>

      {status === "NONE" && isStudent(viewer) ? (
        <Button title="Add friend" icon={UserPlus} loading={saving} onPress={() => void run(() => sendRequest({ friendId: person._id }), "Friend request sent")} />
      ) : status === "REQUEST_RECEIVED" ? (
        <Button title="Accept friend request" loading={saving} onPress={() => void run(() => acceptRequest({ requesterId: person._id }), "Friend added")} />
      ) : null}

      {loading ? <Skeleton style={{ height: 72 }} /> : null}

      {friends?.length ? (
        <CompactList style={{ marginHorizontal: -spacing.md }}>
          <CompactListSectionHeader title="Friends in common" count={friends.length} />
          {friends.map((friend) => (
            <CompactListItem
              key={friend._id}
              leading={<Avatar person={friend} size={32} />}
              title={displayName(friend)}
              accessibilityLabel={`Open ${displayName(friend)}’s profile`}
              onPress={() => onOpenPerson(friend)}
            />
          ))}
        </CompactList>
      ) : null}
      {classes.length ? (
        <CompactList style={{ marginHorizontal: -spacing.md }}>
          <CompactListSectionHeader title="Classes in common" count={classes.length} />
          {classes.map((course) => <CompactListItem key={course.className} title={course.className} />)}
        </CompactList>
      ) : null}
      {clubs?.length ? (
        <CompactList style={{ marginHorizontal: -spacing.md }}>
          <CompactListSectionHeader title="Clubs in common" count={clubs.length} />
          {clubs.map((club) => (
            <CompactListItem
              key={club._id}
              leading={<ClubAvatar id={club._id} uri={club.logoUrl} name={club.name} size={32} />}
              title={club.name}
              accessibilityLabel={`Open ${club.name}`}
              onPress={() => {
                onClose();
                router.push(`/clubs/${club._id}`);
              }}
            />
          ))}
        </CompactList>
      ) : null}
      {!isMe && !loading && !friends?.length && !classes.length && !clubs?.length && !context?.mutualFriendCount ? (
        <Txt variant="caption" tone="muted">Nothing in common yet.</Txt>
      ) : null}
      {action ? <Button title={action.title} variant="destructive" onPress={action.onPress} /> : null}
    </View>
  );
}
