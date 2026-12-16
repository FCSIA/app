import { errorMessage } from "@/lib/errors";
import { displayName } from '~/apps/shared/user-name';
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { useMutation, useStreamPaginatedQuery, useTransientQuery } from "@/lib/convex-react";
import type { FunctionReturnType } from "convex/server";
import { Search, UserRoundX, Users } from "lucide-react-native";
import { AppHeader } from "@/components/app-header";
import { Screen } from "@/components/screen";
import {
  Avatar,
  Badge,
  Button,
  ChipGroup,
  Empty,
  FilterChip,
  ListRow,
  Sheet,
  TextField,
  Txt,
  useToast,
} from "@/components/ui";
import { useLiveCurrentUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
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
import { api } from "~/apps/convex/src/_generated/api";

type AdminUser = FunctionReturnType<typeof api.users.admin.list>["page"][number];
type RoleGroup = "all" | "students" | "teachers" | "student-admin" | "other";

const ROLE_GROUPS = [
  { label: "All", value: "all" },
  { label: "Students", value: "students" },
  { label: "Staff", value: "teachers" },
  { label: "Student admin", value: "student-admin" },
  { label: "Other", value: "other" },
] as const satisfies readonly { label: string; value: RoleGroup }[];

export function UserManagementScreen() {
  const actor = useLiveCurrentUser();
  const scope = actor ? `${actor._id}:${[...actor.roles].sort().join(",")}` : "signed-out";
  return <AccountEditor key={scope} actor={actor} />;
}

function AccountEditor({ actor }: { actor: ReturnType<typeof useLiveCurrentUser> }) {
  const { color } = useTheme();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [roleGroup, setRoleGroup] = useState<RoleGroup>("all");
  const [selection, setSelection] = useState<Pick<AdminUser, "_id" | "roles"> | null>(null);
  const [draftRoles, setDraftRoles] = useState<AppRole[]>([]);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const submitting = useRef(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const queryArgs = useMemo(
    () => ({
      search: deferredSearch || undefined,
      roleGroup: roleGroup === "all" ? undefined : roleGroup,
    }),
    [deferredSearch, roleGroup],
  );
  const { results, status, loadMore } = useStreamPaginatedQuery(api.users.admin.list, queryArgs, {
    initialNumItems: 30,
  });
  const detail = useTransientQuery(api.users.admin.list, selection ? {
    userId: selection._id,
    paginationOpts: { cursor: null, numItems: 1 },
  } : "skip");
  const selectedUser = detail?.page.find((user) => user._id === selection?._id);
  const activate = useMutation(api.users.admin.activate);
  const deactivate = useMutation(api.users.admin.deactivate);
  const assignRoles = useMutation(api.users.admin.assignRoles);
  const resetPassword = useMutation(api.users.admin.resetPassword);

  const isSelf = selectedUser?._id === actor?._id;
  const canManageSelected = !!selectedUser && canManageUser(actor, selectedUser);
  const canResetSelected = !!selectedUser && canResetUserPassword(actor, selectedUser);
  const rolesChanged = !!selectedUser && !!selection && !sameRoles(selection.roles, selectedUser.roles);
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
      nextActive ? "Activate account?" : "Deactivate account?",
      `${name} will ${nextActive ? "regain" : "lose"} access to the app.`,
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
    if (!selection || !canManageSelected || rolesChanged || draftRoles.length === 0) return;
    const succeeded = await runAction(
      "Role update",
      () => assignRoles({ userId: selection._id, roles: draftRoles, expectedRoles: selection.roles }),
      "Access updated",
    );
    if (succeeded) {
      setSelection((current) => current ? { ...current, roles: draftRoles } : null);
    }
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
        header={<AppHeader title="People" subtitle="Accounts and access" />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.lg }}
      >
        <View style={{ gap: spacing.sm }}>
          <View style={{ position: "relative", justifyContent: "center" }}>
            <Search
              pointerEvents="none"
              size={18}
              color={color("mutedForeground")}
              style={{ position: "absolute", left: spacing.md, zIndex: 1 }}
            />
            <TextField
              accessibilityLabel="Search people"
              value={search}
              onChangeText={setSearch}
              placeholder="Name or email"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={{ paddingLeft: 42 }}
            />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {ROLE_GROUPS.map((group) => (
              <FilterChip
                key={group.value}
                label={group.label}
                selected={roleGroup === group.value}
                onPress={() => setRoleGroup(group.value)}
              />
            ))}
          </ScrollView>
        </View>

        <View style={{ gap: spacing.sm }}>
          {results.map((user) => (
            <ListRow
              key={user._id}
              leading={(
                <Avatar
                  uri={user.avatarUrl}
                  name={displayName(user)}
                  size={42}
                />
              )}
              title={displayName(user)}
              subtitle={summarizeRoles(user.roles)}
              trailing={!user.isActive ? <Badge label="Inactive" color="red" variant="dot" /> : undefined}
              onPress={() => openUser(user)}
            />
          ))}
          {status === "LoadingFirstPage" ? (
            <Empty title="Loading people…" icon={Users} />
          ) : null}
          {status !== "LoadingFirstPage" && results.length === 0 ? (
            <Empty
              title={status === "Exhausted" ? "No people found" : "No matches in the accounts loaded so far"}
              body={status !== "Exhausted" ? "Load more to keep looking." : search ? "Try a different name or email." : "No accounts match this group."}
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
      >
        {selectedUser ? (
          <View style={{ gap: spacing.lg }}>
            <View style={{ gap: spacing.xs }}>
              {selectedUser.email ? <Txt tone="muted" selectable>{selectedUser.email}</Txt> : null}
              <Badge
                label={selectedUser.isActive ? "Active" : "Inactive"}
                color={selectedUser.isActive ? "green" : "red"}
                variant="dot"
              />
            </View>

            {canManageSelected ? (
              <View style={{ gap: spacing.sm }}>
                <Txt variant="overline" tone="muted">Roles</Txt>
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
                  title="Save access"
                  loading={pendingAction === "Role update"}
                  disabled={!!pendingAction || rolesChanged || draftRoles.length === 0 || sameRoles(draftRoles, selectedUser.roles)}
                  onPress={() => void saveRoles()}
                />
                {rolesChanged ? <Txt tone="muted">Access changed. Reopen this account to edit its roles.</Txt> : null}
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {selectedUser.roles.map((role) => <Badge key={role} label={ROLE_LABELS[role]} />)}
              </View>
            )}

            {temporaryPassword && canResetSelected ? (
              <View style={{ gap: spacing.xs }}>
                <Txt variant="overline" tone="muted">Temporary password</Txt>
                <Txt variant="section" selectable>{temporaryPassword}</Txt>
                <Txt variant="caption" tone="muted">Share it securely. It is only shown here once.</Txt>
              </View>
            ) : null}

            <View style={{ gap: spacing.sm }}>
              {canResetSelected ? (
                <Button
                  title="Reset password"
                  variant="secondary"
                  disabled={!!pendingAction}
                  loading={pendingAction === "Password reset"}
                  onPress={() => void createTemporaryPassword()}
                />
              ) : null}
              {canManageSelected && !isSelf ? (
                <Button
                  title={selectedUser.isActive ? "Deactivate account" : "Activate account"}
                  variant="tertiary"
                  disabled={!!pendingAction}
                  loading={pendingAction === "Activation" || pendingAction === "Deactivation"}
                  onPress={confirmAccountStatusChange}
                />
              ) : null}
            </View>
          </View>
        ) : <Txt tone="muted">{detail === undefined ? "Checking account…" : "This account is no longer available."}</Txt>}
      </Sheet>
    </>
  );
}

function summarizeRoles(roles: readonly AppRole[]) {
  return roles.map((role) => ROLE_LABELS[role]).join(", ");
}
