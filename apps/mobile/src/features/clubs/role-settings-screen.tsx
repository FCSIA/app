import { useState } from "react";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { FunctionReturnType } from "convex/server";
import { Pencil, Trash2 } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { NameSheet } from "@/components/name-sheet";
import { AppDetailHeader, Screen } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import { Button, IconButton, RowGroup, SwitchRow, Txt } from "@/components/ui";
import { useTask } from "@/lib/use-task";
import { useConvex, useMutation, useQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { CLUB_PERMISSION_GROUPS } from "~/apps/shared/clubs/role-permissions";

type Role = FunctionReturnType<typeof api.clubs.management.listRoles>[number];

/** Short enough for the tabs; the last one also holds how the role is shown. */
const TAB_TITLES: Record<string, string> = { Publishing: "Posts", Volunteering: "Hours", Administration: "Club" };

export function RoleSettingsScreen() {
  const { clubId, roleId } = useLocalSearchParams<{ clubId: string; roleId: string }>();
  const args = clubId ? { clubId: clubId as Id<"clubs"> } : "skip";
  const roles = useQuery(api.clubs.management.listRoles, args);
  const navigation = useQuery(api.clubs.detail.getWorkspaceNavigation, args);
  const role = roles?.find((item) => item._id === roleId);

  if (!role || !navigation?.viewer.canManageRoles) {
    const loading = roles === undefined || navigation === undefined;
    return (
      <Screen navigation={<AppDetailHeader title="Role" />}>
        <DataBoundary data={loading ? undefined : null} emptyTitle={role ? "Your role can’t change roles" : "This role was removed"}>
          {() => null}
        </DataBoundary>
      </Screen>
    );
  }
  return (
    <RoleEditor
      key={role._id}
      clubId={clubId as Id<"clubs">}
      clubName={navigation.club.name}
      role={role}
      tracksVolunteering={navigation.club.volunteerTrackingEnabled}
    />
  );
}

function RoleEditor({ clubId, clubName, role, tracksVolunteering }: {
  clubId: Id<"clubs">;
  clubName: string;
  role: Role;
  tracksVolunteering: boolean;
}) {
  const convex = useConvex();
  const setPermissions = useMutation(api.clubs.management.setRolePermissionGroup).withOptimisticUpdate((store, args) => {
    const roles = store.getQuery(api.clubs.management.listRoles, { clubId });
    if (!roles) return;
    const changes = Object.fromEntries(args.permissions.map((key) => [key, args.enabled]));
    store.setQuery(api.clubs.management.listRoles, { clubId }, roles.map((item) =>
      item._id === args.roleId ? { ...item, permissions: { ...item.permissions, ...changes } } : item));
  });
  const setDirectoryVisibility = useMutation(api.clubs.management.setRoleDirectoryVisibility);
  const renameRole = useMutation(api.clubs.management.renameRole);
  const removeRole = useMutation(api.clubs.management.removeRole);
  const { busy, run, attempt } = useTask();
  const [renaming, setRenaming] = useState(false);
  const roleId = role._id;

  async function confirmRemove() {
    let channels: FunctionReturnType<typeof api.clubs.management.getRoleRemovalImpact>["channels"] = [];
    const checked = await run("check", "Role not removed", async () => {
      channels = (await convex.query(api.clubs.management.getRoleRemovalImpact, { clubId, roleId })).channels;
    });
    if (!checked) return;
    const opened = channels.filter((channel) => channel.broadensAccess).map((channel) => `#${channel.name}`);
    Alert.alert(
      `Remove ${role.name}?`,
      [
        role.isDefault ? "Everyone with this role will have no club role." : "Everyone with this role moves to the default role.",
        opened.length ? `${opened.join(", ")} will open to the whole club, because this role is all that limits ${opened.length === 1 ? "it" : "them"}.` : null,
      ].filter(Boolean).join("\n\n"),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            const removed = await run("remove", "Role not removed", () =>
              removeRole({ clubId, roleId, confirmChannelAccessUpdates: channels.length > 0 }), "Role removed");
            if (removed) router.back();
          },
        },
      ],
    );
  }

  const groups = CLUB_PERMISSION_GROUPS.filter((group) => !group.requiresVolunteerTracking || tracksVolunteering);
  return (
    <>
      <SwipePages
        header={(menu) => (
          <AppDetailHeader
            menu={menu}
            title={role.name}
            action={
              <View style={{ flexDirection: "row", gap: spacing.xs }}>
                <IconButton icon={Pencil} label="Rename role" size="sm" variant="ghost" onPress={() => setRenaming(true)} />
                <IconButton icon={Trash2} label="Remove role" size="sm" variant="destructive" disabled={busy !== null} onPress={() => void confirmRemove()} />
              </View>
            }
          />
        )}
        pages={groups.map((group) => {
          const allOn = group.items.every((item) => role.permissions[item.key]);
          const change = (permissions: (typeof group.items)[number]["key"][], enabled: boolean) =>
            attempt("Role not changed", () => setPermissions({ clubId, roleId, permissions, enabled }));
          return {
            id: group.title,
            title: TAB_TITLES[group.title] ?? group.title,
            content: (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                  <Txt variant="caption" tone="muted" style={{ flex: 1 }}>{group.description}</Txt>
                  {group.items.length > 1 ? (
                    <Button
                      title={allOn ? "Turn all off" : "Turn all on"}
                      size="sm"
                      variant="tertiary"
                      onPress={() => change(group.items.map((item) => item.key), !allOn)}
                    />
                  ) : null}
                </View>
                <RowGroup inset={spacing.lg}>
                  {group.items.map((item) => (
                    <SwitchRow
                      key={item.key}
                      label={item.label}
                      detail={item.description}
                      value={role.permissions[item.key] ?? false}
                      onValueChange={(enabled) => change([item.key], enabled)}
                    />
                  ))}
                  {group.title === "People" ? (
                    <SwitchRow
                      label="Show as a group in People"
                      detail="Adds a filter for this role to the club’s people list."
                      value={role.showInDirectory}
                      disabled={busy !== null}
                      onValueChange={(showInDirectory) =>
                        void run("directory", "Role not changed", () => setDirectoryVisibility({ clubId, roleId, showInDirectory }))
                      }
                    />
                  ) : null}
                </RowGroup>
              </>
            ),
          };
        })}
      />
      <NameSheet
        open={renaming}
        title="Rename role"
        label="Role name"
        submitLabel="Save"
        initialName={role.name}
        maxLength={64}
        onSubmit={(name) => run("rename", "Role not renamed", () => renameRole({ clubId, roleId, name }), "Role renamed")}
        onClose={() => setRenaming(false)}
      />
    </>
  );
}
