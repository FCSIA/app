import { useState } from "react";
import { Alert, View } from "react-native";
import type { FunctionReturnType } from "convex/server";
import { AtSign, Circle, CircleCheck, Plus, Trash2 } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { Avatar, Button, CompactSearchField, Empty, ListRow, RowGroup, Sheet, TextField, Txt } from "@/components/ui";
import type { ClubDetail } from "@/features/clubs/club-management-settings-screen";
import { MembersOnly } from "@/features/clubs/members-only";
import { useMutation, useQuery } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { rowInset, spacing } from "@/lib/tokens";
import { useTask } from "@/lib/use-task";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { MAX_MENTION_GROUP_MEMBERS } from "~/apps/shared/limits";
import { displayName } from "~/apps/shared/user-name";

type Group = FunctionReturnType<typeof api.clubs.tags.list>[number];

function peopleCount(count: number) {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

/** Named groups in a club that one @mention reaches all at once. */
export function MentionGroupsScreen({ clubId }: { clubId: Id<"clubs"> }) {
  const club = useQuery(api.clubs.detail.get, clubId ? { clubId } : "skip");
  const groups = useQuery(api.clubs.tags.list, clubId ? { clubId } : "skip");
  const [editing, setEditing] = useState<Group | "new" | null>(null);
  const canManage = !!club?.viewer.permissions.manageMemberTags;
  const newGroup = <Button title="New group" icon={Plus} size="sm" onPress={() => setEditing("new")} />;

  return (
    <Screen
      navigation={
        <AppDetailHeader title="Mention groups" action={canManage && groups?.length ? newGroup : undefined} />
      }
    >
      <DataBoundary data={club} missing="club">
        {(data) =>
          !data.viewer.canAccessWorkspace ? <MembersOnly clubId={clubId} what="mention groups" /> : (
            <DataBoundary data={groups && { items: groups }}>
              {({ items }) => items.length ? (
                <RowGroup note="Type @ and the group’s name in a channel to reach everyone in it.">
                  {items.map((group) => (
                    <ListRow
                      key={group._id}
                      icon={AtSign}
                      title={group.name}
                      subtitle={group.members.map((member) => displayName(member.user)).filter(Boolean).slice(0, 3).join(", ") || "Nobody yet"}
                      value={String(group.members.length)}
                      accessibilityLabel={`${group.name}, ${peopleCount(group.members.length)}`}
                      trailing={canManage ? undefined : null}
                      onPress={canManage ? () => setEditing(group) : undefined}
                    />
                  ))}
                </RowGroup>
              ) : (
                <Empty
                  icon={AtSign}
                  title="No mention groups yet"
                  body="Put people in a group, like Build Team, to reach them all with one @name."
                  action={canManage ? newGroup : undefined}
                />
              )}
            </DataBoundary>
          )
        }
      </DataBoundary>
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" || !editing ? "New mention group" : editing.name}
        snapPoints={["88%"]}
        scrollable
      >
        {editing && club ? (
          <GroupForm key={editing === "new" ? "new" : editing._id} club={club} group={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
        ) : null}
      </Sheet>
    </Screen>
  );
}

function GroupForm({ club, group, onDone }: { club: ClubDetail; group: Group | null; onDone: () => void }) {
  const createGroup = useMutation(api.clubs.tags.create);
  const setMembers = useMutation(api.clubs.tags.setMembers);
  const removeGroup = useMutation(api.clubs.tags.remove);
  const { color } = useTheme();
  const { busy, run } = useTask();
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<Id<"users">>>(() => new Set(group?.members.map((member) => member.user._id)));
  const words = search.trim().toLocaleLowerCase();
  const people = club.directory.filter((person) => displayName(person).toLocaleLowerCase().includes(words));
  const unchanged = !!group && group.members.length === chosen.size && group.members.every((member) => chosen.has(member.user._id));
  const full = chosen.size >= MAX_MENTION_GROUP_MEMBERS;

  function toggle(id: Id<"users">) {
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function save() {
    const memberIds = [...chosen];
    const saved = group
      ? await run("save", "Group not changed", () => setMembers({ tagId: group._id, memberIds }), "Group saved")
      : await run("save", "Group not created", () => createGroup({ clubId: club._id, name: name.trim(), memberIds }), "Group created");
    if (saved) onDone();
  }

  function confirmDelete(target: Group) {
    Alert.alert(`Delete ${target.name}?`, "People stay in the club. The @name stops working.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete group",
        style: "destructive",
        onPress: async () => {
          if (await run("delete", "Group not deleted", () => removeGroup({ tagId: target._id }), "Group deleted")) onDone();
        },
      },
    ]);
  }

  return (
    <View style={{ gap: spacing.lg }}>
      {group ? null : (
        <TextField accessibilityLabel="Group name" placeholder="Group name, like Build Team" autoCapitalize="words" maxLength={40} value={name} onChangeText={setName} />
      )}
      <Button
        title={chosen.size ? `${group ? "Save" : "Create"} with ${peopleCount(chosen.size)}` : group ? "Save" : "Create group"}
        disabled={busy !== null || !chosen.size || unchanged || (!group && !name.trim())}
        loading={busy === "save"}
        onPress={() => void save()}
      />
      <CompactSearchField accessibilityLabel="Search people" placeholder="Search people" value={search} onChangeText={setSearch} onClear={() => setSearch("")} />
      {full ? <Txt variant="caption" tone="muted">A group can have up to {MAX_MENTION_GROUP_MEMBERS} people.</Txt> : null}
      {people.length ? (
        <RowGroup inset={rowInset(36)}>
          {people.map((person) => {
            const selected = chosen.has(person._id);
            const personName = displayName(person) || "Member";
            return (
              <ListRow
                key={`${person.kind}-${person._id}`}
                leading={<Avatar person={person} size={36} />}
                title={personName}
                accessibilityLabel={`${personName}, ${selected ? "in the group" : "not in the group"}`}
                trailing={selected
                  ? <CircleCheck size={24} color={color("card")} fill={color("primary")} />
                  : <Circle size={24} color={color("border")} />}
                onPress={selected || !full ? () => toggle(person._id) : undefined}
              />
            );
          })}
        </RowGroup>
      ) : (
        <Txt>Nobody in this club matches “{search.trim()}”.</Txt>
      )}
      {group ? (
        <RowGroup>
          <ListRow icon={Trash2} title="Delete group" destructive trailing={null} onPress={busy ? undefined : () => confirmDelete(group)} />
        </RowGroup>
      ) : null}
    </View>
  );
}
