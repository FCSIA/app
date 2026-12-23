import { useState } from "react";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Trash2, UserPlus, X } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import { Avatar, Button, ChipGroup, IconButton, SegmentedControl, RowGroup, SwitchRow, TextField, Txt } from "@/components/ui";
import { ClubFormField } from "@/features/clubs/club-management-controls";
import type { ClubDetail } from "@/features/clubs/club-management-settings-screen";
import { ClubPeopleSheet } from "@/features/clubs/club-people-sheet";
import { useTask } from "@/lib/use-task";
import { useMutation, useQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { channelAudienceLabel } from "~/apps/shared/clubs/channel-audience";
import { flattenUnits } from "~/apps/shared/clubs/units";
import { displayName } from "~/apps/shared/user-name";

type Channel = ClubDetail["channels"][number];
type Units = NonNullable<ReturnType<typeof useUnits>>;

const NO_UNIT = "none";
const POSTING = [
  { value: "AUDIENCE", label: "Everyone in it" },
  { value: "CLUB_MANAGERS", label: "Managers only" },
] as const;

function useUnits(clubId: string | undefined) {
  return useQuery(api.clubs.detail.getWorkspaceNavigation, clubId ? { clubId: clubId as Id<"clubs"> } : "skip")?.units;
}

function sameIds(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((id) => right.includes(id));
}

function savedUnitId(channel: Channel) {
  if (channel.accessPolicyVersion === 2) return channel.accessUnitId ?? null;
  return channel.audienceKind === "UNIT_MEMBERS" || channel.audienceKind === "UNIT_LEADERS" ? (channel.audienceUnitId ?? null) : null;
}

export function ChannelSettingsScreen() {
  const { clubId, channelId } = useLocalSearchParams<{ clubId: string; channelId: string }>();
  const club = useQuery(api.clubs.detail.get, clubId ? { clubId: clubId as Id<"clubs"> } : "skip");
  const units = useUnits(clubId);
  const channel = club?.channels.find((item) => item._id === channelId);
  const allowed = club?.viewer.permissions.editChannels || club?.viewer.permissions.deleteChannels;

  if (!club || !units || !channel || !allowed) {
    const loading = club === undefined || (club && units === undefined);
    return (
      <Screen navigation={<AppDetailHeader title="Channel" />}>
        <DataBoundary data={loading ? undefined : null} emptyTitle={channel ? "Your role can’t change this channel" : "This channel was removed"}>
          {() => null}
        </DataBoundary>
      </Screen>
    );
  }
  return <ChannelEditor key={channel._id} club={club} channel={channel} units={units} />;
}

function ChannelEditor({ club, channel, units }: { club: ClubDetail; channel: Channel; units: Units }) {
  const updateChannel = useMutation(api.clubs.channels.update);
  const setWhiteboardsEnabled = useMutation(api.clubs.whiteboards.setEnabledForChannel);
  const removeChannel = useMutation(api.clubs.channels.remove);
  const { busy, run } = useTask();
  const { editChannels, deleteChannels } = club.viewer.permissions;

  const saved = {
    name: channel.name,
    whiteboards: channel.whiteboardsEnabled !== false,
    posting: channel.postingPolicy === "CLUB_MANAGERS" ? ("CLUB_MANAGERS" as const) : ("AUDIENCE" as const),
    ownerUnitId: channel.ownerUnitId ?? null,
    unitId: savedUnitId(channel),
    roleIds: channel.accessPolicyVersion === 2 ? (channel.accessRoleIds ?? []) : [],
    memberIds: channel.memberships.map(({ userId }) => userId),
  };
  const [draft, setDraft] = useState(saved);
  const [choosingPeople, setChoosingPeople] = useState(false);
  const change = (next: Partial<typeof saved>) => setDraft((current) => ({ ...current, ...next }));

  const whiteboardsChanged = draft.whiteboards !== saved.whiteboards;
  const channelChanged =
    draft.name.trim() !== saved.name ||
    draft.posting !== saved.posting ||
    draft.ownerUnitId !== saved.ownerUnitId ||
    draft.unitId !== saved.unitId ||
    !sameIds(draft.roleIds, saved.roleIds) ||
    !sameIds(draft.memberIds, saved.memberIds);

  const people = club.directory.filter((person) => person.kind === "MEMBER");
  const selectedPeople = people.filter((person) => draft.memberIds.includes(person._id));
  const unitRows = flattenUnits(units);
  const unitChips = {
    values: [NO_UNIT, ...unitRows.map(({ unit }) => unit._id as string)],
    labels: Object.fromEntries(unitRows.map(({ unit }) => [unit._id, unit.name])) as Record<string, string>,
  };
  const toUnitId = (id: string) => (id === NO_UNIT ? null : (id as Id<"clubUnits">));

  function save() {
    void run("save", "Channel not saved", async () => {
      if (channelChanged) {
        await updateChannel({
          channelId: channel._id,
          name: draft.name.trim(),
          ownerUnitId: draft.ownerUnitId,
          accessRoleIds: draft.roleIds,
          accessUnitId: draft.unitId,
          memberIds: draft.memberIds,
          postingPolicy: draft.posting,
        });
      }
      if (whiteboardsChanged) await setWhiteboardsEnabled({ channelId: channel._id, enabled: draft.whiteboards });
    }, "Channel saved");
  }

  /** A private channel with nothing left to limit it would quietly open to everyone. */
  function confirmSave() {
    const limited = draft.roleIds.length > 0 || draft.unitId !== null || draft.memberIds.length > 0;
    if (channel.visibility !== "PRIVATE" || limited || !channelChanged) return save();
    Alert.alert(`Open #${channel.name} to the whole club?`, "It’s private now, and no roles or people are picked for it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Open it", onPress: save },
    ]);
  }

  function confirmDelete() {
    Alert.alert(`Delete #${channel.name}?`, "Its messages, files and whiteboards are deleted for everyone. This can’t be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (await run("delete", "Channel not deleted", () => removeChannel({ channelId: channel._id }), "Channel deleted")) router.back();
        },
      },
    ]);
  }

  return (
    <SwipePages
      header={(menu) => (
        <AppDetailHeader
          menu={menu}
          title={`#${channel.name}`}
          action={
            deleteChannels ? (
              <IconButton icon={Trash2} label="Delete channel" size="sm" variant="destructive" disabled={busy !== null} onPress={confirmDelete} />
            ) : undefined
          }
        />
      )}
      pages={editChannels ? [
        {
          id: "general",
          title: "General",
          content: (
            <>
              <ClubFormField label="Name">
                <TextField accessibilityLabel="Channel name" autoCapitalize="none" maxLength={80} value={draft.name} onChangeText={(name) => change({ name })} />
              </ClubFormField>
              <ClubFormField label="Who can post">
                <SegmentedControl segments={POSTING} value={draft.posting} onChange={(posting) => change({ posting })} />
              </ClubFormField>
              {units.length ? (
                <ClubFormField label="Listed under">
                  <ChipGroup
                    values={unitChips.values}
                    labels={{ ...unitChips.labels, [NO_UNIT]: "Whole club" }}
                    selected={[draft.ownerUnitId ?? NO_UNIT]}
                    onToggle={(id) => change({ ownerUnitId: toUnitId(id) })}
                  />
                </ClubFormField>
              ) : null}
              <RowGroup>
                <SwitchRow
                  label="Whiteboards"
                  detail="Shared drawing boards in this channel"
                  value={draft.whiteboards}
                  onValueChange={(whiteboards) => change({ whiteboards })}
                />
              </RowGroup>
            </>
          ),
        },
        {
          id: "access",
          title: "Who can open it",
          content: (
            <>
              <Txt>
                Now: {channelAudienceLabel(
                  { visibility: channel.visibility, accessPolicyVersion: 2, accessRoleIds: draft.roleIds, accessUnitId: draft.unitId ?? undefined, memberships: draft.memberIds },
                  units,
                  club.roles,
                ).toLowerCase()}. Managers can always open it.
              </Txt>
              <ClubFormField label="Roles" hint="Optional">
                <ChipGroup
                  values={club.roles.map((role) => role._id)}
                  labels={Object.fromEntries(club.roles.map((role) => [role._id, role.name])) as Record<Id<"clubRoles">, string>}
                  selected={draft.roleIds}
                  onToggle={(id) =>
                    change({ roleIds: draft.roleIds.includes(id) ? draft.roleIds.filter((roleId) => roleId !== id) : [...draft.roleIds, id] })
                  }
                />
              </ClubFormField>
              {units.length ? (
                <ClubFormField label="Unit" hint="Includes the units above it">
                  <ChipGroup
                    values={unitChips.values}
                    labels={{ ...unitChips.labels, [NO_UNIT]: "Any unit" }}
                    selected={[draft.unitId ?? NO_UNIT]}
                    onToggle={(id) => change({ unitId: toUnitId(id) })}
                  />
                </ClubFormField>
              ) : null}
              <ClubFormField label="Selected people" hint={selectedPeople.length ? `${selectedPeople.length} added` : "Optional"}>
                <View>
                  {selectedPeople.map((person) => (
                    <View key={person._id} style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                      <Avatar person={person} size={32} />
                      <Txt style={{ flex: 1 }} numberOfLines={1}>{displayName(person)}</Txt>
                      <IconButton
                        icon={X}
                        label={`Remove ${displayName(person)}`}
                        size="sm"
                        variant="ghost"
                        onPress={() => change({ memberIds: draft.memberIds.filter((id) => id !== person._id) })}
                      />
                    </View>
                  ))}
                </View>
                <Button title="Add people" icon={UserPlus} size="sm" variant="secondary" onPress={() => setChoosingPeople(true)} />
              </ClubFormField>
              <ClubPeopleSheet
                open={choosingPeople}
                title="Selected people"
                people={people}
                selectedIds={draft.memberIds}
                onChange={(memberIds) => change({ memberIds })}
                onClose={() => setChoosingPeople(false)}
              />
            </>
          ),
        },
      ] : [{ id: "general", title: "General", content: <Txt>Your role can delete this channel but not change it.</Txt> }]}
      footer={
        channelChanged || whiteboardsChanged ? (
          <Button title="Save changes" loading={busy === "save"} disabled={!draft.name.trim() || busy !== null} onPress={confirmSave} />
        ) : undefined
      }
    />
  );
}
