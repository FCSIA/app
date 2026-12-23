import { useState } from "react";
import { Alert, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import type { FunctionReturnType } from "convex/server";
import { AtSign, HandHeart, Trash2 } from "lucide-react-native";
import type { HeaderMenu } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import { Button, RowGroup, Switch, TextField, Txt } from "@/components/ui";
import { ClubChannelsSettings } from "@/features/clubs/club-channels-settings";
import {
  ClubFormField,
  JoinPolicyControl,
  MemberLimitField,
  parseMemberLimit,
  type ClubJoinPolicy,
} from "@/features/clubs/club-management-controls";
import { ClubRolesSettings } from "@/features/clubs/club-roles-settings";
import { SettingsRow } from "@/components/settings-row";
import { canOpenClubSettings } from "@/features/clubs/club-settings-access";
import { useTask } from "@/lib/use-task";
import { useLiveCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { isAdmin } from "~/apps/shared/roles";

export type ClubDetail = NonNullable<FunctionReturnType<typeof api.clubs.detail.get>>;

export function ClubManagementSettingsScreen() {
  const { clubId } = useLocalSearchParams<{ clubId: string }>();
  const club = useQuery(api.clubs.detail.get, clubId ? { clubId: clubId as Id<"clubs"> } : "skip");
  const header = (menu?: HeaderMenu) => <AppDetailHeader title="Club settings" menu={menu} />;

  if (!club) {
    return (
      <Screen navigation={header()}>
        <DataBoundary data={club} missing="club">{() => null}</DataBoundary>
      </Screen>
    );
  }
  if (!canOpenClubSettings(club.viewer)) return <Redirect href={`/clubs/${club._id}`} />;

  const { permissions, canManageChannels, canManageMembership } = club.viewer;
  return (
    <SwipePages
      header={header}
      pages={[
        ...(permissions.manageClubSettings
          ? [{ id: "details", title: "Details", content: <ClubDetailsForm key={club._id} club={club} /> }]
          : []),
        ...(canManageChannels ? [{ id: "channels", title: "Channels", content: <ClubChannelsSettings club={club} /> }] : []),
        ...(permissions.manageRoles ? [{ id: "roles", title: "Roles", content: <ClubRolesSettings clubId={club._id} /> }] : []),
        ...(canManageMembership || permissions.manageClubSettings
          ? [{ id: "more", title: "More", content: <ClubMoreSettings club={club} /> }]
          : []),
      ]}
    />
  );
}

function ClubDetailsForm({ club }: { club: ClubDetail }) {
  const updateClub = useMutation(api.clubs.management.update);
  const { busy, run } = useTask();
  const [name, setName] = useState(club.name);
  const [description, setDescription] = useState(club.description ?? "");
  const [overview, setOverview] = useState(club.overview ?? "");
  const [joinPolicy, setJoinPolicy] = useState<ClubJoinPolicy>(club.joinPolicy);
  const [memberLimit, setMemberLimit] = useState(club.memberLimit === undefined ? "" : String(club.memberLimit));
  const parsedMemberLimit = memberLimit.trim() ? parseMemberLimit(memberLimit) : undefined;
  const limitIsValid = parsedMemberLimit !== null && !(club.memberLimit !== undefined && parsedMemberLimit === undefined);
  const isDirty =
    name.trim() !== club.name ||
    description.trim() !== (club.description ?? "") ||
    overview.trim() !== (club.overview ?? "") ||
    joinPolicy !== club.joinPolicy ||
    (parsedMemberLimit !== undefined && parsedMemberLimit !== club.memberLimit);

  function save() {
    void run("save", "Settings weren’t saved", () =>
      updateClub({
        clubId: club._id,
        name: name.trim(),
        description: description.trim(),
        overview: overview.trim(),
        joinPolicy,
        ...(parsedMemberLimit == null ? {} : { memberLimit: parsedMemberLimit }),
      }), "Club settings saved");
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <ClubFormField label="Name">
        <TextField accessibilityLabel="Club name" autoCapitalize="words" maxLength={80} value={name} onChangeText={setName} />
      </ClubFormField>
      <ClubFormField label="Description" hint="Shown in the club list">
        <TextField
          accessibilityLabel="Club description"
          maxLength={240}
          multiline
          placeholder="A quick summary for the club directory"
          value={description}
          onChangeText={setDescription}
          style={{ minHeight: 66 }}
        />
      </ClubFormField>
      <ClubFormField label="Overview" hint="Shown to people who haven’t joined">
        <TextField
          accessibilityLabel="Club overview"
          maxLength={1200}
          multiline
          placeholder="What members should know"
          value={overview}
          onChangeText={setOverview}
          style={{ minHeight: 84 }}
        />
      </ClubFormField>
      <JoinPolicyControl value={joinPolicy} onChange={setJoinPolicy} />
      <MemberLimitField value={memberLimit} onChange={setMemberLimit} optional />
      {!limitIsValid ? <Txt variant="caption" tone="destructive">Use a member limit from 10 to 200.</Txt> : null}
      <Button title="Save changes" loading={busy !== null} disabled={!name.trim() || !limitIsValid || !isDirty} onPress={save} />
    </View>
  );
}

function ClubMoreSettings({ club }: { club: ClubDetail }) {
  const user = useLiveCurrentUser();
  const navigation = useQuery(api.clubs.detail.getWorkspaceNavigation, { clubId: club._id });
  const setVolunteerTracking = useMutation(api.clubs.management.setVolunteerTrackingEnabled);
  const deactivateClub = useMutation(api.clubs.management.deactivate);
  const { busy, run } = useTask();

  function confirmDeactivate() {
    Alert.alert(
      `Deactivate ${club.name}?`,
      "It will disappear from club lists and members will lose access. This cannot be undone in the app.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: async () => {
            if (await run("deactivate", "Club wasn’t deactivated", () => deactivateClub({ clubId: club._id }), "Club deactivated")) {
              router.replace("/clubs");
            }
          },
        },
      ],
    );
  }

  return (
    <RowGroup>
      {club.viewer.canManageMembership ? (
        <SettingsRow
          icon={AtSign}
          title="Mention groups"
          detail="Reach several people with one @name"
          onPress={() => router.push(`/clubs/${club._id}/tags`)}
        />
      ) : null}
      {navigation?.viewer.canManageClubSettings ? (
        <SettingsRow
          icon={HandHeart}
          title="Volunteer hours"
          detail="Members log service time with a proof photo"
          trailing={
            <Switch
              label="Volunteer hours"
              value={navigation.club.volunteerTrackingEnabled}
              disabled={busy !== null}
              onValueChange={(enabled) =>
                void run("volunteer", "Setting wasn’t saved", () => setVolunteerTracking({ clubId: club._id, enabled }))
              }
            />
          }
        />
      ) : null}
      {isAdmin(user) ? (
        <SettingsRow
          icon={Trash2}
          title={busy === "deactivate" ? "Deactivating…" : "Deactivate club"}
          detail="Remove it from active club lists"
          destructive
          disabled={busy !== null}
          onPress={confirmDeactivate}
        />
      ) : null}
    </RowGroup>
  );
}
