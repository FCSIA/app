import { CLUB_CREATION_ROLES, hasAnyRole, isSuperAdmin } from "~/apps/shared/roles";
import type { FunctionReturnType } from "convex/server";
import type { api } from "~/apps/convex/src/_generated/api";
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@/lib/convex-react";
import { Plus, UsersRound } from "lucide-react-native";
import { AppHeader } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Button, ClubAvatar, CompactList, CompactListItem, CompactSearchField, Empty, IconButton, RowGroup, Section, Txt } from "@/components/ui";
import { clubCapacityLabel, clubMemberLabel, compareClubNames } from "@/features/clubs/club-list-display";
import { ClubInvites } from "@/features/clubs/club-invites";
import { SectionLink } from "@/features/dashboard/home-ui";
import { CreateClubSheet } from "@/features/clubs/club-management-create-sheet";
import { useLiveCurrentUser } from "@/lib/auth";
import { clubsQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";

const CLUB_PICTURE_SIZE = 40;

type Club = FunctionReturnType<typeof api.clubs.management.getMyClubs>["clubs"][number];

export default function ClubsScreen() {
  const user = useLiveCurrentUser();
  const hasAdministrativeClubAccess = isSuperAdmin(user);
  const allClubs = clubsQueries.all();
  const view = useLocalSearchParams<{ view?: string }>().view === "discover" ? "discover" : "mine";
  const all = useQuery(allClubs.query, allClubs.args);
  const mine = useQuery(
    clubsQueries.mine().query,
    (hasAdministrativeClubAccess || view === "mine") ? { includeActivity: true, activityLimit: 10 } : {},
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
  const myClubById = new Map(myClubs.map((club) => [club._id, club]));
  const otherClubs = (all ?? []).filter((club) => !myClubById.has(club._id));
  // The busiest clubs that still have room.
  const openClubs = otherClubs
    .filter((club) => (club.memberLimit ?? Infinity) > club._count.members)
    .sort((left, right) => right._count.members - left._count.members || compareClubNames(left, right));

  return (
    <Screen
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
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
        <DataBoundary data={mine === undefined ? undefined : all} emptyTitle="No clubs yet">
          {(clubs) => (
            <ClubGroup clubs={matching(clubs)} memberships={myClubById} />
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

function ClubGroup({ clubs, mine, memberships }: { clubs: Club[]; mine?: boolean; memberships?: ReadonlyMap<Club["_id"], Club> }) {
  if (!clubs.length) return <Txt>No clubs match that search.</Txt>;
  return (
    <RowGroup>
      <CompactList density="default" separation="leading" leadingWidth={CLUB_PICTURE_SIZE}>
        {clubs.map((club) => {
          const membership = memberships?.get(club._id);
          return <ClubRow key={club._id} club={membership ?? club} joined={!!mine || !!membership} mine={mine} />;
        })}
      </CompactList>
    </RowGroup>
  );
}

function ClubRow({ club, joined, mine }: { club: Club; joined: boolean; mine?: boolean }) {
  const { color } = useTheme();
  const unread = joined && !!club.unreadChannels;
  const description = club.description || club.overview;
  // Every club under My clubs is joined, so only a list that mixes them says so.
  const membership = !joined ? null : club.role === "SPONSOR" ? "Sponsor" : club.role === "LEADER" ? "Club leader" : mine ? null : "Joined";
  const members = joined ? null : clubMemberLabel(club._count.members);
  const capacity = joined ? null : clubCapacityLabel(club._count.members, club.memberLimit);
  const metadata = joined ? (
    membership ? <Txt variant="caption" tone="muted">{membership}</Txt> : null
  ) : (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
      <UsersRound size={14} color={color("mutedForeground")} strokeWidth={1.75} />
      <Txt variant="caption" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{club._count.members}</Txt>
    </View>
  );

  return (
    <CompactListItem
      title={club.name}
      titleNumberOfLines={2}
      titleMeta={metadata}
      detail={[capacity, description].filter(Boolean).join(" · ")}
      detailNumberOfLines={3}
      state={unread ? "unread" : "default"}
      leading={<ClubAvatar id={club._id} uri={club.logoUrl} name={club.name} size={CLUB_PICTURE_SIZE} />}
      accessibilityLabel={[club.name, membership, members, capacity, description, unread ? "New messages" : null].filter(Boolean).join(", ")}
      onPress={() => router.push(`/clubs/${club._id}`)}
    />
  );
}
