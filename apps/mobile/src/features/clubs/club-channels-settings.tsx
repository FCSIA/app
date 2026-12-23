import { useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { ArrowDown, ArrowUp, Plus } from "lucide-react-native";
import { NameSheet } from "@/components/name-sheet";
import { Button, IconButton, RowGroup, Section, SwitchRow, Txt } from "@/components/ui";
import { channelVisibilityIcon } from "@/features/clubs/channel-visibility";
import type { ClubDetail } from "@/features/clubs/club-management-settings-screen";
import { SettingsRow } from "@/components/settings-row";
import { useTask } from "@/lib/use-task";
import { useMutation, useQuery } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { channelAudienceLabel } from "~/apps/shared/clubs/channel-audience";
import { flattenUnits } from "~/apps/shared/clubs/units";

type Channel = ClubDetail["channels"][number];

function inOrder(channels: Channel[]) {
  return [...channels].sort(
    (a, b) => (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) || a.createdAt - b.createdAt,
  );
}

/** Every channel in the club: add one, put them in order, or open one to change it. */
export function ClubChannelsSettings({ club }: { club: ClubDetail }) {
  const navigation = useQuery(api.clubs.detail.getWorkspaceNavigation, { clubId: club._id });
  const createChannel = useMutation(api.clubs.channels.create);
  const reorderChannels = useMutation(api.clubs.channels.reorderChannels);
  const setAutoCreate = useMutation(api.clubs.channels.setAutoCreateUnitChannels);
  const createMissing = useMutation(api.clubs.channels.createMissingUnitChannels);
  const { busy, run } = useTask();
  const [creating, setCreating] = useState(false);
  const { createChannels, editChannels } = club.viewer.permissions;
  const units = navigation?.units ?? [];
  const groups = [
    { id: null as Id<"clubUnits"> | null, name: "Whole club" },
    ...flattenUnits(units).map(({ unit }) => ({ id: unit._id, name: unit.name })),
  ].map((group) => ({
    ...group,
    channels: inOrder(club.channels.filter((channel) => (channel.ownerUnitId ?? null) === group.id)),
  }));

  async function create(name: string) {
    let channelId: Id<"clubChannels"> | undefined;
    const created = await run("create", "Channel not created", async () => {
      channelId = await createChannel({ clubId: club._id, name });
    });
    if (created && channelId) router.push(`/clubs/${club._id}/settings/channels/${channelId}` as Href);
    return created;
  }

  function move(channels: Channel[], unitId: Id<"clubUnits"> | null, from: number, to: number) {
    const channelIds = channels.map((channel) => channel._id);
    channelIds.splice(to, 0, ...channelIds.splice(from, 1));
    void run("move", "Channels not reordered", () => reorderChannels({ clubId: club._id, ownerUnitId: unitId, channelIds }));
  }

  return (
    <>
      {createChannels ? (
        <Button title="New channel" icon={Plus} variant="secondary" onPress={() => setCreating(true)} />
      ) : null}
      {!club.channels.length ? <Txt>No channels yet.</Txt> : null}
      {groups.map(({ id, name, channels }) => {
        if (!channels.length) return null;
        return (
          <RowGroup key={id ?? "club"} title={units.length ? name : undefined}>
            {channels.map((channel, index) => (
              <SettingsRow
                key={channel._id}
                icon={channelVisibilityIcon(channel.visibility)}
                title={channel.name}
                detail={channelAudienceLabel(channel, units, club.roles)}
                accessibilityLabel={`Change ${channel.name}`}
                onPress={
                  editChannels || club.viewer.permissions.deleteChannels
                    ? () => router.push(`/clubs/${club._id}/settings/channels/${channel._id}` as Href)
                    : undefined
                }
                trailing={
                  editChannels && channels.length > 1 ? (
                    <View style={{ flexDirection: "row" }}>
                      <IconButton
                        icon={ArrowUp}
                        label={`Move ${channel.name} up`}
                        size="sm"
                        variant="ghost"
                        disabled={busy !== null || index === 0}
                        onPress={() => move(channels, id, index, index - 1)}
                      />
                      <IconButton
                        icon={ArrowDown}
                        label={`Move ${channel.name} down`}
                        size="sm"
                        variant="ghost"
                        disabled={busy !== null || index === channels.length - 1}
                        onPress={() => move(channels, id, index, index + 1)}
                      />
                    </View>
                  ) : undefined
                }
              />
            ))}
          </RowGroup>
        );
      })}
      {units.length ? (
        <Section title="Unit channels">
          <SwitchRow
            label="Make a channel for every new unit"
            detail="Only people in the unit can open it"
            value={club.autoCreateUnitChannels ?? false}
            disabled={busy !== null}
            onValueChange={(enabled) => void run("auto", "Setting not saved", () => setAutoCreate({ clubId: club._id, enabled }))}
          />
          <Button
            title="Create missing unit channels"
            size="sm"
            variant="tertiary"
            loading={busy === "missing"}
            onPress={() => void run("missing", "Channels not created", () => createMissing({ clubId: club._id }), "Every unit has a channel")}
          />
        </Section>
      ) : null}
      <NameSheet
        open={creating}
        title="New channel"
        label="Channel name"
        placeholder="build-team, officers…"
        autoCapitalize="none"
        submitLabel="Create"
        onSubmit={create}
        onClose={() => setCreating(false)}
      />
    </>
  );
}
