import { errorMessage } from "@/lib/errors";
import { useDeferredValue, useMemo, useState } from "react";
import { isAdmin } from "~/apps/shared/roles";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useMutation, useQuery } from "@/lib/convex-react";
import {
  BellOff,
  CalendarPlus,
  ChevronRight,
  FolderOpen,
  HandHeart,
  Settings2,
  UserPlus,
  UsersRound,
} from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import {
  ClubAvatar,
  Button,
  CompactSearchField,
  IconButton,
  ListRow,
  PressableScale,
  RowGroup,
  Txt,
  useToast,
} from "@/components/ui";
import { useMutedChannels } from "@/features/chat/channel-alerts";
import { canOpenClubSettings } from "@/features/clubs/club-settings-access";
import { CreateEventSheet } from "@/features/calendar/create-event-sheet";
import { channelVisibilityIcon } from "@/features/clubs/channel-visibility";
import { ClubAnnouncements } from "@/features/clubs/club-announcements";
import { ClubLeaders } from "@/features/clubs/club-leaders";
import { JoinCodeForm } from "@/features/clubs/join-code-form";
import { useClubJoinLink } from "@/features/clubs/use-club-join-link";
import { useCurrentUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { layout, rowInset, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** Fewer channels than this are quicker to read than to search. */
const CHANNEL_SEARCH_THRESHOLD = 7;

export default function ClubDetailScreen() {
  const { clubId, joinCode, unitId, unitCode } = useLocalSearchParams<{
    clubId: string;
    joinCode?: string;
    unitId?: string;
    unitCode?: string;
  }>();
  const club = useQuery(
    api.clubs.detail.get,
    clubId ? { clubId: clubId as any } : "skip",
  );
  const navigation = useQuery(
    api.clubs.detail.getWorkspaceNavigation,
    club?.viewer?.canAccessWorkspace ? { clubId: clubId as Id<"clubs"> } : "skip",
  );
  const activity = useQuery(
    api.clubs.detail.getWorkspaceActivity,
    club?.viewer?.canAccessWorkspace ? { clubId: clubId as Id<"clubs"> } : "skip",
  );
  const unreadChannels = new Set<string>(
    activity?.channels.filter((row) => row.hasUnreadMessages).map((row) => row.channelId),
  );
  const mutedChannels = useMutedChannels();
  const user = useCurrentUser();
  useClubJoinLink({
    clubId: clubId as Id<"clubs">,
    canAccessWorkspace: club ? !!club.viewer?.canAccessWorkspace : undefined,
    joinCode,
    unitId,
    unitCode,
  });
  const joinOpen = useMutation(api.clubs.invitations.joinOpenClub);
  const requestJoin = useMutation(api.clubs.invitations.requestToJoin);
  const [channelQuery, setChannelQuery] = useState("");
  const [joining, setJoining] = useState(false);
  const { showToast } = useToast();
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const deferredChannelQuery = useDeferredValue(
    channelQuery.trim().toLocaleLowerCase(),
  );
  const { color } = useTheme();
  const memberCount = club?._count?.members ?? 0;
  const visibleChannels = useMemo(() => {
    const channels = club?.channels ?? [];
    if (!deferredChannelQuery) return channels;
    return channels.filter((channel: any) =>
      channel.name
        .toLocaleLowerCase()
        .includes(deferredChannelQuery),
    );
  }, [club?.channels, deferredChannelQuery]);

  return (
    <Screen
      navigation={
        <AppDetailHeader
          title={club?.name ?? "Club"}
          subtitle={
            club
              ? club.memberLimit != null
                ? `${memberCount} of ${club.memberLimit} members`
                : `${memberCount} ${memberCount === 1 ? "member" : "members"}`
              : "Loading…"
          }
          leading={
            club ? (
              <ClubAvatar id={club._id} uri={club.logoUrl} name={club.name} size={40} />
            ) : undefined
          }
          action={
            canOpenClubSettings(club?.viewer) || club?.viewer.permissions.createEvents ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.xs,
                }}
              >
                {club?.viewer.permissions.createEvents ? (
                <IconButton
                  icon={CalendarPlus}
                  label="Create event"
                  variant="ghost"
                  onPress={() => setShowCreateEvent(true)}
                />
                ) : null}
                {canOpenClubSettings(club?.viewer) ? (
                <IconButton
                  icon={Settings2}
                  label="Club settings"
                  variant="ghost"
                  onPress={() =>
                    router.push(`/clubs/${clubId}/settings`)
                  }
                />
                ) : null}
              </View>
            ) : undefined
          }
        />
      }
      contentContainerStyle={{
        paddingTop: spacing.lg,
        gap: spacing.md,
      }}
    >
      <DataBoundary data={club} missing="club">
        {(data) => {
          const hasPendingJoinRequest = !!data.viewer?.hasPendingJoinRequest;
          const canAccessWorkspace = !!data.viewer?.canAccessWorkspace;
          const isFull = data.memberLimit != null && memberCount >= data.memberLimit;

          async function joinClub() {
            setJoining(true);
            try {
              if (data.joinPolicy === "OPEN") {
                const result = await joinOpen({ clubId: clubId as any });
                if (result.kind === "memberLimitReached") {
                  Alert.alert(
                    "Club is full",
                    "Someone has to leave before you can join.",
                  );
                } else {
                  showToast({ title: `You’re in ${data.name}`, tone: "success" });
                }
              } else {
                await requestJoin({ clubId: clubId as any });
                showToast({ title: "Request sent", body: "You’ll get a notification when it’s approved.", tone: "success" });
              }
            } catch (error) {
              Alert.alert(
                "You didn’t join the club",
                errorMessage(error),
              );
            } finally {
              setJoining(false);
            }
          }

          return (
            <View
              style={{
                width: "100%",
                maxWidth: 720,
                alignSelf: "center",
                gap: spacing.xl,
              }}
            >
              {!canAccessWorkspace ? (
                <View style={{ gap: spacing.lg }}>
                  {(data.overview ?? data.description) ? (
                    <Txt prose>{data.overview ?? data.description}</Txt>
                  ) : null}
                  {data.joinPolicy === "OPEN" || data.joinPolicy === "REQUEST" ? (
                    <Button
                      title={
                        isFull
                          ? "Club is full"
                          : hasPendingJoinRequest
                            ? "Request pending"
                            : data.joinPolicy === "OPEN"
                              ? "Join club"
                              : "Request to join"
                      }
                      disabled={isFull || hasPendingJoinRequest}
                      loading={joining}
                      onPress={joinClub}
                    />
                  ) : (
                    <Txt>
                      Invite only. Ask someone below to invite you.
                    </Txt>
                  )}
                  {data.joinPolicy !== "OPEN" ? (
                    <JoinCodeForm clubId={clubId as Id<"clubs">} disabled={isFull} />
                  ) : null}
                  <ClubLeaders sponsors={data.sponsors} leaders={data.leaders} />
                </View>
              ) : null}

              {data.viewer?.canApproveJoinRequests && data.pendingJoinRequests?.length ? (
                <RowGroup>
                  <ListRow
                    icon={UserPlus}
                    title={data.pendingJoinRequests.length === 1 ? "1 person wants to join" : `${data.pendingJoinRequests.length} people want to join`}
                    onPress={() => router.push(`/clubs/${clubId}/people?tab=requests` as Href)}
                  />
                </RowGroup>
              ) : null}

              {canAccessWorkspace ? (
                <>
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    {[
                      { title: "People", icon: UsersRound, path: "people" },
                      { title: "Files", icon: FolderOpen, path: "shared" },
                      ...(navigation?.club.volunteerTrackingEnabled &&
                      (navigation.viewer.isMember || navigation.viewer.canReviewVolunteerHours)
                        ? [{ title: "Volunteer", icon: HandHeart, path: "volunteering" }]
                        : []),
                    ].map(({ title, icon, path }) => (
                      <Button
                        key={path}
                        title={title}
                        icon={icon}
                        size="sm"
                        variant="secondary"
                        inset={spacing.xs}
                        style={{ flex: 1 }}
                        onPress={() => router.push(`/clubs/${clubId}/${path}` as Href)}
                      />
                    ))}
                  </View>
                  {data.channels.length > CHANNEL_SEARCH_THRESHOLD ? (
                    <CompactSearchField
                      accessibilityLabel="Search club channels"
                      placeholder="Search channels"
                      value={channelQuery}
                      onChangeText={setChannelQuery}
                      onClear={() => setChannelQuery("")}
                    />
                  ) : null}

                  {visibleChannels.length ? (
                    <RowGroup title="Channels" inset={rowInset(20)}>
                      {visibleChannels.map((channel: any) => {
                        const ChannelIcon = channelVisibilityIcon(channel.visibility);
                        const isMuted = mutedChannels.has(channel._id);
                        const hasUnread = !isMuted && unreadChannels.has(channel._id);
                        return (
                          <PressableScale
                            key={channel._id}
                            accessibilityLabel={`Open ${channel.name} channel${hasUnread ? ", new messages" : ""}${isMuted ? ", muted" : ""}`}
                            onPress={() => router.push(`/clubs/${clubId}/channels/${channel._id}`)}
                            style={{ minHeight: layout.rowMinHeight, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md }}
                          >
                            <ChannelIcon size={20} color={color(hasUnread ? "primary" : "mutedForeground")} strokeWidth={1.75} />
                            <Txt style={{ flex: 1, fontWeight: hasUnread ? "600" : "400" }} numberOfLines={1}>{channel.name}</Txt>
                            {isMuted ? <BellOff size={16} color={color("mutedForeground")} strokeWidth={1.75} /> : null}
                            {hasUnread ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color("primary") }} /> : null}
                            <ChevronRight size={17} color={color("mutedForeground")} strokeWidth={1.75} />
                          </PressableScale>
                        );
                      })}
                    </RowGroup>
                  ) : (
                    <Txt>
                      {data.channels.length ? `No channels match “${channelQuery.trim()}”.` : "No channels yet."}
                    </Txt>
                  )}
                  <ClubAnnouncements
                    clubId={clubId as Id<"clubs">}
                    canPost={!!data.viewer?.permissions?.createAnnouncementDrafts}
                    needsApproval={!isAdmin(user) && !data.sponsors?.some((sponsor: any) => sponsor.userId === user?._id)}
                  />
                </>
              ) : null}

              <CreateEventSheet
                open={showCreateEvent}
                onClose={() => setShowCreateEvent(false)}
                defaultClubId={clubId}
              />
            </View>
          );
        }}
      </DataBoundary>
    </Screen>
  );
}
