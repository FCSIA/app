import { useMemo, useState } from "react";
import { Alert, Share, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Crown, Ellipsis, Share2, Ticket } from "lucide-react-native";
import type { HeaderMenu } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import {
  Avatar,
  Button,
  ChipGroup,
  IconButton,
  PressableScale,
  RowGroup,
  Section,
  Sheet,
  TextField,
  Txt,
  useToast,
} from "@/components/ui";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import type { ClubDetail } from "@/features/clubs/club-management-settings-screen";
import { SettingsRow } from "@/components/settings-row";
import { useTask } from "@/lib/use-task";
import { PersonSheet, type SheetPerson } from "@/features/friends/person-sheet";
import { useMutation, useQuery } from "@/lib/convex-react";
import { MembersOnly } from "@/features/clubs/members-only";
import { rowInset, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { displayName } from "~/apps/shared/user-name";

type Person = ClubDetail["directory"][number];

const EVERYONE = "everyone";
const SPONSORS = "sponsors";
/** Shorter lists are quicker to read than to search. */
const SEARCH_THRESHOLD = 8;

function roleLabel(person: Person) {
  if (person.kind === "SPONSOR") return "Sponsor";
  return person.roleName ?? "Member";
}

/** The sponsor first, then anyone with a role, then everyone by name. */
function byRoleThenName(left: Person, right: Person) {
  const rank = (person: Person) => (person.kind === "SPONSOR" ? 0 : roleLabel(person) === "Member" ? 2 : 1);
  return rank(left) - rank(right) || displayName(left).localeCompare(displayName(right));
}

export default function ClubPeopleScreen() {
  const { clubId, tab } = useLocalSearchParams<{ clubId: string; tab?: string }>();
  const club = useQuery(api.clubs.detail.get, clubId ? { clubId: clubId as Id<"clubs"> } : "skip");
  const [query, setQuery] = useState("");
  const count = club?.directory.length ?? 0;
  const canOpen = !!club?.viewer.canAccessWorkspace;
  const header = (menu?: HeaderMenu) => (
    <AppDetailHeader title="People" subtitle={club && canOpen ? `${count} ${count === 1 ? "member" : "members"}` : undefined}
      menu={menu}
      search={canOpen && count > SEARCH_THRESHOLD && (!menu || menu.value === "directory") ? { value: query, onChange: setQuery, placeholder: "Search by name or role" } : undefined}
    />
  );

  if (!club || !canOpen) {
    return (
      <Screen navigation={header()}>
        <DataBoundary data={club} missing="club">{() => <MembersOnly clubId={clubId} what="people" />}</DataBoundary>
      </Screen>
    );
  }

  const requests = club.viewer.canApproveJoinRequests ? club.pendingJoinRequests : [];
  return (
    <SwipePages
      header={header}
      initialId={tab}
      pages={[
        { id: "directory", title: "Directory", content: <Directory club={club} query={query} /> },
        ...(club.viewer.permissions.inviteMembers || club.viewer.permissions.manageJoinCodes
          ? [{ id: "add", title: "Add people", content: <AddPeople club={club} /> }]
          : []),
        ...(requests.length
          ? [{ id: "requests", title: `Requests (${requests.length})`, content: <JoinRequests clubId={club._id} requests={requests} /> }]
          : []),
      ]}
    />
  );
}

function Directory({ club, query }: { club: ClubDetail; query: string }) {
  const [filter, setFilter] = useState<string>(EVERYONE);
  const [profile, setProfile] = useState<{ person: SheetPerson; role: string } | null>(null);
  const [managingId, setManagingId] = useState<string | null>(null);
  const { assignRoles, removeMembers } = club.viewer.permissions;
  const managing = club.directory.find((person) => person._id === managingId) ?? null;

  const shownRoles = club.roles.filter((role) => role.showInDirectory);
  const groups = [
    EVERYONE,
    ...(club.sponsors.length ? [SPONSORS] : []),
    ...shownRoles.map((role) => role._id as string),
  ];
  const activeFilter = groups.includes(filter) ? filter : EVERYONE;
  const people = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    return club.directory.filter((person) => {
      if (activeFilter === SPONSORS && person.kind !== "SPONSOR") return false;
      if (activeFilter !== EVERYONE && activeFilter !== SPONSORS && person.roleId !== activeFilter) return false;
      return `${displayName(person)} ${person.firstName} ${person.lastName} ${roleLabel(person)}`.toLocaleLowerCase().includes(words);
    }).sort(byRoleThenName);
  }, [activeFilter, club.directory, query]);

  return (
    <View style={{ gap: spacing.md }}>
      {shownRoles.length ? (
        <ChipGroup
          values={groups}
          labels={{ [EVERYONE]: "Everyone", [SPONSORS]: "Sponsors", ...Object.fromEntries(shownRoles.map((role) => [role._id, role.name])) }}
          selected={[activeFilter]}
          onToggle={setFilter}
        />
      ) : null}
      {people.length ? <RowGroup inset={rowInset(40)}>
        {people.map((person) => {
          const name = displayName(person) || "Member";
          const role = roleLabel(person);
          return (
            <View
              key={`${person.kind}-${person._id}`}
              style={{
                minHeight: 68,
                paddingLeft: spacing.lg,
                paddingRight: person.kind === "MEMBER" && (assignRoles || removeMembers) ? spacing.sm : spacing.lg,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
              }}
            >
              <PressableScale
                accessibilityLabel={`${name}, ${role}. Open profile`}
                onPress={() => setProfile({ person, role })}
                style={{ flex: 1, minWidth: 0, minHeight: 68, flexDirection: "row", alignItems: "center", gap: spacing.md }}
              >
                <Avatar person={person} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Txt style={{ flexShrink: 1, fontWeight: "500" }} numberOfLines={1}>{name}</Txt>
                    <DeveloperBadge user={person} />
                  </View>
                </View>
                {role !== "Member" ? <Txt variant="label" tone="muted" numberOfLines={1} style={{ fontWeight: "400" }}>{role}</Txt> : null}
              </PressableScale>
              {person.kind === "MEMBER" && (assignRoles || removeMembers) ? (
                <IconButton icon={Ellipsis} label={`Manage ${name}`} size="sm" variant="ghost" onPress={() => setManagingId(person._id)} />
              ) : null}
            </View>
          );
        })}
      </RowGroup> : <Txt>{club.directory.length ? "Nobody matches that." : "No members yet."}</Txt>}
      <PersonSheet person={profile?.person ?? null} role={profile?.role} onClose={() => setProfile(null)} />
      <ManageMemberSheet club={club} person={managing} onClose={() => setManagingId(null)} />
    </View>
  );
}

function ManageMemberSheet({ club, person, onClose }: { club: ClubDetail; person: Person | null; onClose: () => void }) {
  const setMemberRole = useMutation(api.clubs.management.setMemberRole);
  const removeMember = useMutation(api.clubs.management.removeMember);
  const { busy, run } = useTask();
  const { assignRoles, removeMembers } = club.viewer.permissions;
  const name = person ? displayName(person) || "Member" : "";
  const leader = club.roles.find((role) => role.name.toLocaleLowerCase() === "leader");

  function setRole(memberId: Id<"users">, roleId: Id<"clubRoles">, success?: string) {
    void run("role", "Role not changed", () => setMemberRole({ clubId: club._id, memberId, roleId }), success);
  }

  function confirmRemove(memberId: Id<"users">) {
    Alert.alert(`Remove ${name}?`, `${name} will lose access to this club.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          if (await run("remove", "Member not removed", () => removeMember({ clubId: club._id, memberId }), `${name} removed`)) onClose();
        },
      },
    ]);
  }

  return (
    <Sheet open={!!person} onClose={onClose} title={name}>
      {person && assignRoles ? (
        <Section title="Club role">
          {leader && person.roleId !== leader._id ? (
            <Button
              title="Make club leader"
              icon={Crown}
              loading={busy === "role"}
              onPress={() => setRole(person._id, leader._id, `${name} is now a leader`)}
            />
          ) : null}
          <ChipGroup
            values={club.roles.map((role) => role._id)}
            labels={Object.fromEntries(club.roles.map((role) => [role._id, role.name])) as Record<Id<"clubRoles">, string>}
            selected={person.roleId ? [person.roleId] : []}
            onToggle={(roleId) => {
              if (roleId === person.roleId) return;
              setRole(person._id, roleId);
            }}
          />
          <Txt>
            Leaders can add people, run channels and write announcements. A sponsor approves the announcements.
          </Txt>
        </Section>
      ) : null}
      {person && removeMembers ? (
        <Button title="Remove from club" variant="destructive" loading={busy === "remove"} onPress={() => confirmRemove(person._id)} />
      ) : null}
    </Sheet>
  );
}

function AddPeople({ club }: { club: ClubDetail }) {
  const sendInvite = useMutation(api.clubs.invitations.sendInvite);
  const addMember = useMutation(api.clubs.invitations.addMemberDirectly);
  const generateJoinCode = useMutation(api.clubs.invitations.generateJoinCode);
  const { busy, run } = useTask();
  const { showToast } = useToast();
  const [schoolId, setSchoolId] = useState("");
  const { inviteMembers, manageJoinCodes } = club.viewer.permissions;
  const recipientUniqueId = schoolId.trim();
  const code = club.activeJoinCode?.code;

  async function add() {
    let full = false;
    const added = await run("add", "Student not added", async () => {
      full = (await addMember({ clubId: club._id, recipientUniqueId })).kind === "memberLimitReached";
    });
    if (!added) return;
    if (full) {
      showToast({ title: "Club is full", body: "Open a member spot before adding another student.", tone: "warning" });
      return;
    }
    setSchoolId("");
    showToast({ title: "Student added", tone: "success" });
  }

  async function invite() {
    if (await run("invite", "Invite not sent", () => sendInvite({ clubId: club._id, recipientUniqueId }), "Invite sent")) setSchoolId("");
  }

  function replaceCode() {
    const generate = () => void run("code", "Join code not created", () => generateJoinCode({ clubId: club._id }));
    if (!code) return generate();
    Alert.alert("Replace the join code?", "The current code will stop working.", [
      { text: "Cancel", style: "cancel" },
      { text: "Replace", style: "destructive", onPress: generate },
    ]);
  }

  return (
    <>
      {inviteMembers ? (
        <Section title="By school ID">
          <TextField
            value={schoolId}
            onChangeText={setSchoolId}
            placeholder="School ID"
            accessibilityLabel="School ID"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button title="Send invite" style={{ flex: 1 }} loading={busy === "invite"} disabled={!recipientUniqueId || busy !== null} onPress={() => void invite()} />
            <Button title="Add now" variant="secondary" style={{ flex: 1 }} loading={busy === "add"} disabled={!recipientUniqueId || busy !== null} onPress={() => void add()} />
          </View>
          <Txt>An invite waits for them to accept. “Add now” puts them in right away.</Txt>
        </Section>
      ) : null}
      {manageJoinCodes ? (
        <Section title="By join code">
          <RowGroup>
            <SettingsRow
              icon={Ticket}
              title={code ?? "No code yet"}
              trailing={
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                  {code ? (
                    <IconButton
                      icon={Share2}
                      label="Share join code"
                      size="sm"
                      variant="ghost"
                      onPress={() => void Share.share({ message: `Join ${club.name} in the IA App. Open it under Clubs and join with the code ${code}.` })}
                    />
                  ) : null}
                  <Button title={code ? "Replace" : "Create"} size="sm" variant="secondary" loading={busy === "code"} onPress={replaceCode} />
                </View>
              }
            />
          </RowGroup>
        </Section>
      ) : null}
    </>
  );
}

function JoinRequests({ clubId, requests }: { clubId: Id<"clubs">; requests: ClubDetail["pendingJoinRequests"] }) {
  const respond = useMutation(api.clubs.invitations.respondToJoinRequest);
  const { busy, run } = useTask();
  const { showToast } = useToast();

  async function answer(requestId: Id<"clubJoinRequests">, accept: boolean) {
    await run(requestId, accept ? "Not approved" : "Not declined", async () => {
      const result = await respond({ clubId, requestId, accept });
      if (result.kind === "memberLimitReached") {
        showToast({ title: "Club is full", body: "Someone has to leave before you can approve this.", tone: "warning" });
      }
    });
  }

  return (
    <RowGroup inset={rowInset()}>
      {requests.map((request) => {
        const name = displayName(request.requester) || "Community member";
        return (
          <View key={request._id} style={{ minHeight: 64, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar person={request.requester} size={32} />
            <Txt style={{ flex: 1 }} numberOfLines={1}>{name}</Txt>
            <Button title="Decline" accessibilityLabel={`Decline ${name}`} size="sm" variant="ghost" disabled={busy !== null} onPress={() => void answer(request._id, false)} />
            <Button title="Approve" accessibilityLabel={`Approve ${name}`} size="sm" loading={busy === request._id} disabled={busy !== null} onPress={() => void answer(request._id, true)} />
          </View>
        );
      })}
    </RowGroup>
  );
}
