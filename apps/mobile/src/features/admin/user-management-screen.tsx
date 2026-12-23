import { errorMessage } from "@/lib/errors";
import { relativeTime } from "@/lib/format";
import { displayName } from '~/apps/shared/user-name';
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useStreamPaginatedQuery, useTransientQuery, useQuery } from "@/lib/convex-react";
import type { FunctionReturnType } from "convex/server";
import { KeyRound, ListFilter, Trash2, UserRoundCheck, UserRoundX, Users } from "lucide-react-native";
import { AppHeader } from "@/components/app-header";
import { Screen } from "@/components/screen";
import {
  Avatar,
  Badge,
  Button,
  ChipGroup,
  Empty,
  IconButton,
  ListRow,
  RowGroup,
  Sheet,
  SwitchRow,
  Txt,
  useToast,
} from "@/components/ui";
import { useLiveCurrentUser } from "@/lib/auth";
import { rowInset, spacing } from "@/lib/tokens";
import {
  APP_ROLES,
  type AppRole,
  canGrantRole,
  canManageUser,
  canResetUserPassword,
  isSuperAdmin,
  ROLE_LABELS,
  sameRoles,
} from "~/apps/shared/roles";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import { UserFiltersSheet } from "@/features/admin/user-filters-sheet";
import { api } from "~/apps/convex/src/_generated/api";
import { parseUserSearch, USER_FILTER_KEYS, type UserFilters } from "~/apps/shared/admin-user-filters";
import { PATHWAY_LABELS } from "~/apps/shared/labels";
import { schoolYearStart } from "~/apps/shared/school-time";

type AdminUserId = FunctionReturnType<typeof api.users.admin.list>["page"][number]["_id"];
type AdminUser = FunctionReturnType<typeof api.users.admin.list>["page"][number];
type RoleGroup = "all" | "students" | "teachers" | "student-admin" | "other";

const ROLE_GROUPS = [
  { label: "Everyone", title: "People", value: "all" },
  { label: "Students", value: "students" },
  { label: "Staff", value: "teachers" },
  { label: "Student admin", value: "student-admin" },
  { label: "Other", value: "other" },
] as const satisfies readonly { label: string; title?: string; value: RoleGroup }[];

export function UserManagementScreen() {
  const actor = useLiveCurrentUser();
  const scope = actor ? `${actor._id}:${[...actor.roles].sort().join(",")}` : "signed-out";
  return <AccountEditor key={scope} actor={actor} />;
}

function AccountEditor({ actor }: { actor: ReturnType<typeof useLiveCurrentUser> }) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const searchError = parseUserSearch(search).error;
  // Half-typed quotes or field names keep the last list instead of emptying it.
  const [appliedSearch, setAppliedSearch] = useState("");
  const deferredSearch = useDeferredValue(appliedSearch.trim());
  const [filters, setFilters] = useState<UserFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [schoolYear] = useState(() => schoolYearStart(new Date()));
  const filterCount = USER_FILTER_KEYS.filter((key) => filters[key]?.length).length;
  const [roleGroup, setRoleGroup] = useState<RoleGroup>("all");
  // A link from the audit log opens one person straight away.
  const { user: linkedUserId } = useLocalSearchParams<{ user?: string }>();
  const [selection, setSelection] = useState<{ _id: string; roles: AdminUser["roles"] | null } | null>(
    linkedUserId ? { _id: linkedUserId, roles: null } : null,
  );
  const [draftRoles, setDraftRoles] = useState<AppRole[]>([]);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const submitting = useRef(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const queryArgs = useMemo(
    () => ({
      roleGroup: roleGroup === "all" ? undefined : roleGroup,
      roster: { schoolYear, filters, search: deferredSearch || undefined },
    }),
    [deferredSearch, filters, roleGroup, schoolYear],
  );
  const { results, status, loadMore } = useStreamPaginatedQuery(api.users.admin.list, queryArgs, {
    initialNumItems: 30,
  });
  const detail = useTransientQuery(api.users.admin.list, selection ? {
    userId: selection._id,
    roster: { schoolYear, filters: {} },
    paginationOpts: { cursor: null, numItems: 1 },
  } : "skip");
  const selectedUser = detail?.page.find((user) => user._id === selection?._id);
  const activate = useMutation(api.users.admin.activate);
  const deactivate = useMutation(api.users.admin.deactivate);
  const assignRoles = useMutation(api.users.admin.assignRoles);
  const setDeveloper = useMutation(api.users.admin.setDeveloper);
  const deleteUsers = useMutation(api.users.admin.deleteUsers);
  const resetPassword = useMutation(api.users.admin.resetPassword);

  const isSelf = selectedUser?._id === actor?._id;
  const canManageSelected = !!selectedUser && canManageUser(actor, selectedUser);
  const canResetSelected = !!selectedUser && canResetUserPassword(actor, selectedUser);
  if (selection && !selection.roles && selectedUser) {
    setSelection({ _id: selection._id, roles: selectedUser.roles });
    setDraftRoles([...selectedUser.roles]);
  }
  const rolesChanged = !!selectedUser && !!selection?.roles && !sameRoles(selection.roles, selectedUser.roles);
  const statusTarget = useMemo(
    () => canManageSelected && !isSelf && selectedUser
      ? { id: selectedUser._id, active: selectedUser.isActive, name: displayName(selectedUser) }
      : null,
    [canManageSelected, isSelf, selectedUser],
  );
  const targetRef = useRef(statusTarget);
  useLayoutEffect(() => {
    targetRef.current = statusTarget;
    return () => { targetRef.current = null; };
  }, [statusTarget]);
  const actorIsSuperAdmin = isSuperAdmin(actor);
  const availableRoles = APP_ROLES.filter((role) => canGrantRole(actorIsSuperAdmin, role));

  function openUser(user: AdminUser) {
    setSelection({ _id: user._id, roles: user.roles });
    setDraftRoles([...user.roles]);
    setTemporaryPassword(null);
  }

  function closeUser() {
    if (submitting.current) return;
    setSelection(null);
    setTemporaryPassword(null);
  }

  async function runAction(label: string, action: () => Promise<unknown>, success: string) {
    if (submitting.current) return false;
    submitting.current = true;
    setPendingAction(label);
    try {
      await action();
      showToast({ title: success, tone: "success" });
      return true;
    } catch (error) {
      showToast({
        title: `${label} failed`,
        body: errorMessage(error),
        tone: "warning",
      });
      return false;
    } finally {
      submitting.current = false;
      setPendingAction(null);
    }
  }

  function confirmAccountStatusChange() {
    if (!statusTarget) return;
    const { id, active, name } = statusTarget;
    const nextActive = !active;
    Alert.alert(
      `${nextActive ? "Activate" : "Deactivate"} ${name}?`,
      nextActive ? "They can sign in again." : "They’re signed out and can’t sign in until you activate them again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: nextActive ? "Activate" : "Deactivate",
          style: nextActive ? "default" : "destructive",
          onPress: () => {
            const current = targetRef.current;
            if (current?.id !== id || current.active !== active || current.name !== name) return;
            const mutation = nextActive ? activate : deactivate;
            void runAction(
              nextActive ? "Activation" : "Deactivation",
              () => mutation({ userId: id }),
              nextActive ? "Account activated" : "Account deactivated",
            );
          },
        },
      ],
    );
  }

  async function saveRoles() {
    if (!selection?.roles || !selectedUser || !canManageSelected || rolesChanged || draftRoles.length === 0) return;
    const succeeded = await runAction(
      "Role update",
      () => assignRoles({ userId: selectedUser._id, roles: draftRoles, expectedRoles: selection.roles ?? selectedUser.roles }),
      "Access updated",
    );
    if (succeeded) {
      setSelection((current) => current ? { ...current, roles: draftRoles } : null);
    }
  }

  function changeSearch(value: string) {
    setSearch(value);
    if (!parseUserSearch(value).error) setAppliedSearch(value);
  }

  function confirmDelete(id: AdminUserId, name: string) {
    Alert.alert(
      `Delete ${name}?`,
      "Their sign-in, profile and picture are permanently deleted. Past school and club records stay. This can’t be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete permanently",
          style: "destructive",
          onPress: async () => {
            if (await runAction("Deletion", () => deleteUsers({ userIds: [id] }), "Account deleted")) setSelection(null);
          },
        },
      ],
    );
  }

  function confirmPasswordReset() {
    if (!selectedUser) return;
    Alert.alert(
      `Reset ${displayName(selectedUser)}’s password?`,
      "Their current password stops working. You get a temporary one to give them.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset password", style: "destructive", onPress: () => void createTemporaryPassword() },
      ],
    );
  }

  async function createTemporaryPassword() {
    if (!selectedUser || !canResetSelected) return;
    await runAction("Password reset", async () => {
      const result = await resetPassword({ userId: selectedUser._id });
      setTemporaryPassword(result.temporaryPassword);
    }, "Temporary password created");
  }

  return (
    <>
      <Screen
        header={
          <AppHeader
            title="People"
            menu={{ label: "Choose who to see", options: ROLE_GROUPS, value: roleGroup, onChange: setRoleGroup }}
            search={{ value: search, onChange: changeSearch, placeholder: "Name, ID or email" }}
            action={
              <IconButton
                icon={ListFilter}
                label={filterCount ? `Filters, ${filterCount} on` : "Filters"}
                variant={filterCount ? "primary" : "ghost"}
                onPress={() => setFiltersOpen(true)}
              />
            }
          />
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.lg }}
      >
        {searchError ? <Txt variant="caption" tone="destructive">{searchError}</Txt> : null}

        <DeletionRequests onDelete={confirmDelete} />

        <View style={{ gap: spacing.md }}>
          {results.length ? <RowGroup inset={rowInset(40)}>{results.map((user) => (
            <ListRow
              key={user._id}
              leading={(
                <Avatar person={user} size={40} />
              )}
              title={displayName(user)}
              subtitle={summarizeRoles(user.roles)}
              trailing={!user.isActive ? <Badge label="Inactive" color="red" variant="dot" /> : undefined}
              onPress={() => openUser(user)}
            />
          ))}</RowGroup> : null}
          {status === "LoadingFirstPage" ? (
            <Empty title="Loading people…" icon={Users} />
          ) : null}
          {status !== "LoadingFirstPage" && results.length === 0 ? (
            <Empty
              title={status === "Exhausted" ? "No people found" : "No matches in the accounts loaded so far"}
              body={status !== "Exhausted" ? "Load more to keep looking." : filterCount ? "Try fewer filters." : search ? "Try a different name or email." : "No accounts match this group."}
              icon={UserRoundX}
            />
          ) : null}
          {status === "CanLoadMore" || status === "LoadingMore" ? (
            <Button
              title="Load more"
              variant="secondary"
              loading={status === "LoadingMore"}
              onPress={() => loadMore(30)}
            />
          ) : null}
        </View>
      </Screen>

      <Sheet
        open={!!selection}
        onClose={closeUser}
        title={selectedUser ? displayName(selectedUser) : "Account"}
        snapPoints={["72%", "92%"]}
        scrollable
      >
        {selectedUser ? (
          <View style={{ gap: spacing.lg }}>
            <View style={{ gap: spacing.xs }}>
              {selectedUser.email ? <Txt selectable>{selectedUser.email}</Txt> : null}
              <Txt selectable>{describeUser(selectedUser)}</Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                {selectedUser.isActive ? null : <Badge label="Inactive" color="red" variant="dot" />}
                {selectedUser.roster?.mustResetPassword ? <Badge label="Must reset password" color="amber" variant="dot" /> : null}
                <DeveloperBadge user={selectedUser} />
              </View>
            </View>

            {canManageSelected ? (
              <View style={{ gap: spacing.md }}>
                <Txt variant="section" accessibilityRole="header">Roles</Txt>
                <ChipGroup
                  values={availableRoles}
                  selected={draftRoles}
                  labels={ROLE_LABELS}
                  onToggle={(role) => {
                    setDraftRoles((current) => current.includes(role)
                      ? current.filter((value) => value !== role)
                      : [...current, role]);
                  }}
                />
                <Button
                  title="Save roles"
                  loading={pendingAction === "Role update"}
                  disabled={!!pendingAction || rolesChanged || draftRoles.length === 0 || sameRoles(draftRoles, selectedUser.roles)}
                  onPress={() => void saveRoles()}
                />
                {rolesChanged ? <Txt>Someone else changed these roles. Reopen this account to edit them.</Txt> : null}
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {selectedUser.roles.map((role) => <Badge key={role} label={ROLE_LABELS[role]} />)}
              </View>
            )}

            {temporaryPassword && canResetSelected ? (
              <View style={{ gap: spacing.xs }}>
                <Txt variant="label">Temporary password</Txt>
                <Txt variant="section" selectable>{temporaryPassword}</Txt>
                <Txt>Share it securely. It is only shown here once.</Txt>
              </View>
            ) : null}

            {actorIsSuperAdmin || canResetSelected || (canManageSelected && !isSelf) ? (
              <RowGroup title="Account">
                {actorIsSuperAdmin ? (
                  <SwitchRow
                    label="Developer badge"
                    detail="Shows a wrench next to their name"
                    value={!!selectedUser.isDeveloper}
                    disabled={!!pendingAction}
                    onValueChange={(enabled) => void runAction(
                      "Developer badge",
                      () => setDeveloper({ userId: selectedUser._id, enabled }),
                      enabled ? "Developer badge added" : "Developer badge removed",
                    )}
                  />
                ) : null}
                {canResetSelected ? (
                  <ListRow
                    icon={KeyRound}
                    title={pendingAction === "Password reset" ? "Resetting password…" : "Reset password"}
                    onPress={pendingAction ? undefined : confirmPasswordReset}
                  />
                ) : null}
                {canManageSelected && !isSelf ? (
                  <ListRow
                    icon={selectedUser.isActive ? UserRoundX : UserRoundCheck}
                    title={selectedUser.isActive ? "Deactivate account" : "Activate account"}
                    onPress={pendingAction ? undefined : confirmAccountStatusChange}
                  />
                ) : null}
                {actorIsSuperAdmin && canManageSelected && !isSelf ? (
                  <ListRow
                    icon={Trash2}
                    title={pendingAction === "Deletion" ? "Deleting account…" : "Delete account"}
                    destructive
                    onPress={pendingAction ? undefined : () => confirmDelete(selectedUser._id, displayName(selectedUser))}
                  />
                ) : null}
              </RowGroup>
            ) : null}
          </View>
        ) : <Txt>{detail === undefined ? "Checking account…" : "This account is no longer available."}</Txt>}
      </Sheet>
      <UserFiltersSheet open={filtersOpen} filters={filters} onChange={setFilters} onClose={() => setFiltersOpen(false)} />
    </>
  );
}

function summarizeRoles(roles: readonly AppRole[]) {
  return roles.map((role) => ROLE_LABELS[role]).join(", ");
}

function describeUser(user: AdminUser) {
  const flex = user.roster?.flex;
  return [
    user.uniqueId,
    user.gradeLevel ? `Grade ${user.gradeLevel}` : null,
    user.major ? PATHWAY_LABELS[user.major] : null,
    flex ? `${flex.earned} Flex credits, ${flex.remaining} to go` : null,
  ].filter(Boolean).join(" · ");
}

/** Accounts whose owners asked for deletion. Empty for everyone but super admins. */
function DeletionRequests({ onDelete }: { onDelete: (id: AdminUserId, name: string) => void }) {
  const requests = useQuery(api.users.safety.listDeletionRequests, {});
  if (!requests?.length) return null;
  return (
    <RowGroup title="Asked to be deleted" inset={rowInset(40)}>
      {requests.map(({ user, uniqueId, requestedAt }) => {
        const name = displayName(user);
        return (
          <ListRow
            key={user._id}
            leading={<Avatar person={user} size={40} />}
            title={name}
            subtitle={`${uniqueId} · ${relativeTime(requestedAt)}`}
            trailing={<Button title="Review" accessibilityLabel={`Review ${name}’s request`} size="sm" variant="secondary" onPress={() => onDelete(user._id, name)} />}
          />
        );
      })}
    </RowGroup>
  );
}
