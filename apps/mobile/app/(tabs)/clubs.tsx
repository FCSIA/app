import { CLUB_CREATION_ROLES, hasAnyRole, isSuperAdmin } from "~/apps/shared/roles";
import type { FunctionReturnType } from "convex/server";
import type { api } from "~/apps/convex/src/_generated/api";
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@/lib/convex-react";
import { Plus } from "lucide-react-native";
import { AppHeader } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Badge, Button, CompactSearchField, Empty, IconButton, PressableScale, RowGroup, Section, Txt } from "@/components/ui";
import { ClubListAvatar } from "@/features/clubs/club-list-avatar";
import { clubCapacityLabel, clubMemberLabel, compareClubNames } from "@/features/clubs/club-list-display";
import { ClubInvites } from "@/features/clubs/club-invites";
import { SectionLink } from "@/features/dashboard/home-ui";
import { CreateClubSheet } from "@/features/clubs/club-management-create-sheet";
import { useLiveCurrentUser } from "@/lib/auth";
import { clubsQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { layout, radii, rowInset, spacing } from "@/lib/tokens";

type Club = FunctionReturnType<typeof api.clubs.management.getMyClubs>["clubs"][number];

export default function ClubsScreen() {
  const user = useLiveCurrentUser();
  const hasAdministrativeClubAccess = isSuperAdmin(user);
  const allClubs = clubsQueries.all();
  const view = useLocalSearchParams<{ view?: string }>().view === "discover" ? "discover" : "mine";
  const all = useQuery(allClubs.query, allClubs.args);
  const mine = useQuery(
    clubsQueries.mine().query,
    !hasAdministrativeClubAccess && view === "mine" ? { includeActivity: true, activityLimit: 10 } : {},
  );
  const [createOpen, setCreateOpen] = useState(false);
  const setView = (next: "mine" | "discover") => router.setParams({ view: next });
  const [search, setSearch] = useState("");
  const terms = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  // These queries return complete lists. A paged list would need natural order in its server cursor.
  const matching = <T extends { name: string; description?: string | null }>(clubs: T[]) =>
    clubs.filter((club) => {
      const text = `${club.name} ${club.description ?? ""}`.toLocaleLowerCase();
      return terms.every((term) => text.includes(term));
    }).sort(compareClubNames);
  const canCreate = hasAnyRole(user, CLUB_CREATION_ROLES);
  const myClubs = [...(mine?.clubs ?? [])].sort(compareClubNames);
  const myClubIds = new Set(myClubs.map((club) => club._id));
  const otherClubs = (all ?? []).filter((club) => !myClubIds.has(club._id));
  // The busiest clubs that still have room.
  const openClubs = otherClubs
    .filter((club) => (club.memberLimit ?? Infinity) > club._count.members)
    .sort((left, right) => right._count.members - left._count.members || compareClubNames(left, right));

  return (
    <Screen
      header={
        <AppHeader
          title="Clubs"
          menu={hasAdministrativeClubAccess ? undefined : {
            label: "Switch between your clubs and all clubs",
            value: view,
            onChange: (next) => {
              setSearch("");
              setView(next);
            },
            options: [{ value: "mine", label: "My clubs" }, { value: "discover", label: "Discover" }],
          }}
          search={hasAdministrativeClubAccess ? { value: search, onChange: setSearch, placeholder: "Search clubs" } : undefined}
          action={
            canCreate ? (
              <IconButton
                icon={Plus}
                label="Create club"
                variant="ghost"
                onPress={() => setCreateOpen(true)}
              />
            ) : undefined
          }
        />
      }
    >
      <ClubInvites />
      {hasAdministrativeClubAccess ? (
        <DataBoundary data={all} emptyTitle="No clubs yet">
          {(clubs) => (
            <ClubGroup clubs={matching(clubs)} />
          )}
        </DataBoundary>
      ) : mine === undefined ? (
        <DataBoundary data={undefined}>{() => null}</DataBoundary>
      ) : (
        <View style={{ width: "100%", maxWidth: 720, alignSelf: "center", gap: view === "mine" ? spacing.xl : spacing.lg }}>
          {view === "discover" ? (
            <DataBoundary data={all}>
              {() => otherClubs.length ? (
                <>
                  <CompactSearchField
                    accessibilityLabel="Search clubs"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Search clubs"
                    returnKeyType="search"
                    value={search}
                    onChangeText={setSearch}
                    onClear={() => setSearch("")}
                  />
                  <ClubGroup clubs={matching(otherClubs)} />
                </>
              ) : (
                <Empty title={all?.length ? "You’re in every club" : "No clubs yet"} phoenix />
              )}
            </DataBoundary>
          ) : myClubs.length ? (
            <>
              <ClubGroup clubs={myClubs} mine />
              {openClubs.length ? (
                <Section title="Clubs to join" action={<SectionLink label="See all clubs" onPress={() => setView("discover")} />}>
                  <ClubGroup clubs={openClubs.slice(0, 3)} />
                </Section>
              ) : null}
            </>
          ) : (
            <Empty
              title="You haven’t joined a club yet"
              phoenix
              action={<Button title="Discover clubs" onPress={() => setView("discover")} />}
            />
          )}
        </View>
      )}
      {canCreate ? <CreateClubSheet open={createOpen} onClose={() => setCreateOpen(false)} /> : null}
    </Screen>
  );
}

/** `mine` leaves out what each club is about, since you already joined it. */
function ClubGroup({ clubs, mine }: { clubs: Club[]; mine?: boolean }) {
  if (!clubs.length) return <Txt>No clubs match that search.</Txt>;
  return (
    <RowGroup inset={rowInset(48)}>
      {clubs.map((club) => (
        <ClubRow key={club._id} club={club} showAbout={!mine} />
      ))}
    </RowGroup>
  );
}

function ClubRow({ club, showAbout }: { club: Club; showAbout: boolean }) {
  const { color } = useTheme();
  const unread = !showAbout && !!club.unreadChannels;
  const description = showAbout ? club.description ?? club.overview : null;
  const isSponsor = club.role === "SPONSOR";
  const members = showAbout ? clubMemberLabel(club._count.members) : null;
  const capacity = showAbout ? clubCapacityLabel(club._count.members, club.memberLimit) : null;

  return (
    <PressableScale
      accessibilityLabel={`${club.name}${members ? `, ${members}` : ""}${capacity ? `, ${capacity}` : ""}${isSponsor ? ", sponsor" : ""}${unread ? ", new messages" : ""}`}
      onPress={() => router.push(`/clubs/${club._id}`)}
      style={{ minHeight: 80, paddingHorizontal: layout.cardPadding, paddingVertical: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md }}
    >
      <ClubListAvatar id={club._id} logoUrl={club.logoUrl} name={club.name} size={48} />
      <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Txt style={{ flexShrink: 1, fontWeight: "600" }} numberOfLines={2}>{club.name}</Txt>
          {unread ? <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: color("primary") }} /> : null}
        </View>
        {description ? <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>{description}</Txt> : null}
      </View>
      {isSponsor || (!showAbout && club.role === "LEADER") ? <View><Badge label={isSponsor ? "Sponsor" : "Leader"} /></View> : null}
      {members ? (
        <View style={{ alignItems: "flex-end" }}>
          <Txt variant="caption" tone="muted">{members}</Txt>
          {capacity ? <Txt variant="caption" tone="primary">{capacity}</Txt> : null}
        </View>
      ) : null}
    </PressableScale>
  );
}
