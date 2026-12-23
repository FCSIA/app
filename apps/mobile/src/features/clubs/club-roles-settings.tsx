import { useEffect, useState } from "react";
import { router, type Href } from "expo-router";
import { Plus, ShieldCheck, UserRound } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { NameSheet } from "@/components/name-sheet";
import { Button, RowGroup } from "@/components/ui";
import { SettingsRow } from "@/components/settings-row";
import { useTask } from "@/lib/use-task";
import { useMutation, useQuery } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** The club's roles, and a way to add one. */
export function ClubRolesSettings({ clubId }: { clubId: Id<"clubs"> }) {
  const roles = useQuery(api.clubs.management.listRoles, { clubId });
  const initializeRoles = useMutation(api.clubs.management.initializeRoles);
  const createRole = useMutation(api.clubs.management.createRole);
  const { run } = useTask();
  const [creating, setCreating] = useState(false);
  const missing = roles?.length === 0;

  useEffect(() => {
    if (missing) void initializeRoles({ clubId }).catch(() => {});
  }, [clubId, initializeRoles, missing]);

  async function create(name: string) {
    let roleId: Id<"clubRoles"> | undefined;
    const created = await run("create", "Role not added", async () => {
      roleId = (await createRole({ clubId, name }))._id;
    });
    if (created && roleId) router.push(`/clubs/${clubId}/settings/roles/${roleId}` as Href);
    return created;
  }

  return (
    <>
      <Button title="New role" icon={Plus} variant="secondary" onPress={() => setCreating(true)} />
      <DataBoundary data={roles} emptyTitle="Setting up roles…">
        {(items) => (
          <RowGroup>
            {items.map((role) => {
              const allowed = Object.values(role.permissions).filter(Boolean).length;
              return (
                <SettingsRow
                  key={role._id}
                  icon={allowed ? ShieldCheck : UserRound}
                  title={role.name}
                  detail={`${role.isDefault ? "Everyone starts here · " : ""}${allowed ? `${allowed} ${allowed === 1 ? "permission" : "permissions"}` : "No extra permissions"}`}
                  accessibilityLabel={`Change the ${role.name} role`}
                  onPress={() => router.push(`/clubs/${clubId}/settings/roles/${role._id}` as Href)}
                />
              );
            })}
          </RowGroup>
        )}
      </DataBoundary>
      <NameSheet
        open={creating}
        title="New role"
        label="Role name"
        placeholder="Treasurer, Build lead…"
        submitLabel="Add role"
        maxLength={64}
        onSubmit={create}
        onClose={() => setCreating(false)}
      />
    </>
  );
}
