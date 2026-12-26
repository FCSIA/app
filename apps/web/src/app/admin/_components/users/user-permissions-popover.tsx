'use client';

import { displayName } from '~/apps/shared/user-name';
import type { AppRole } from '~/apps/shared/roles';

import { ShieldCheck, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownContent, DropdownTrigger, DropdownLabel, DropdownSeparator } from '@/components/ui/dropdown';
import { MenuItem } from '@/components/ui/menu-item';
import { getAssignableRoleOptions } from '../../_lib/user-roles';
import type { AdminUserRecord } from '../../_lib/types';

type UserPermissionsPopoverProps = {
  labelled?: boolean;
  user: AdminUserRecord;
  isSuperAdmin: boolean;
  canEditRoles: boolean;
  isPending: boolean;
  onChangeRole: (payload: { _id: string; role: AppRole; enabled: boolean }) => void;
  /** Super-admin-only: grant/revoke the developer (wrench) badge. */
  onSetDeveloper?: (payload: { _id: string; enabled: boolean }) => void;
};

export function UserPermissionsPopover({
  user,
  labelled = false,
  isSuperAdmin,
  canEditRoles,
  isPending,
  onChangeRole,
  onSetDeveloper,
}: UserPermissionsPopoverProps) {
  const roles = user.roles ?? [];
  const roleSet = new Set(roles);
  const roleOptions = canEditRoles ? getAssignableRoleOptions(isSuperAdmin) : [];
  const checkedIndices = new Set(
    roleOptions.flatMap(({ role }, index) =>
      roleSet.has(role) ? [index] : [],
    ),
  );
  const fullName = displayName(user);

  return (
    <DropdownMenu>
      <DropdownTrigger render={
        <Button
          variant="ghost"
          size={labelled ? 'default' : 'icon-sm'}
          leadingIcon={labelled ? ShieldCheck : undefined}
          aria-label={`Permissions for ${fullName}`}
          title="Permissions"
        >
          {labelled ? 'Permissions' : <ShieldCheck />}
        </Button>
      } />
      <DropdownContent align="end" checkedIndices={[...checkedIndices, ...(user.isDeveloper ? [roleOptions.length] : [])]}>
        <DropdownLabel>{fullName}</DropdownLabel>
          {roleOptions.map(({ role, label }, index) => {
            const active = roleSet.has(role);
            return (
              <MenuItem
                key={role}
                index={index}
                label={label}
                checked={active}
                disabled={isPending || (active && roles.length === 1)}
                onSelect={() => {
                  onChangeRole({ _id: user._id, role, enabled: !active });
                }}
              />
            );
          })}

        {isSuperAdmin && onSetDeveloper ? (
          <>
            <DropdownSeparator />
            <DropdownLabel>Designation</DropdownLabel>
              <MenuItem
                index={roleOptions.length}
                label="Developer"
                icon={Wrench}
                checked={!!user.isDeveloper}
                disabled={isPending}
                onSelect={() => {
                  if (isPending) return;
                  onSetDeveloper({ _id: user._id, enabled: !user.isDeveloper });
                }}
              />
          </>
        ) : null}
      </DropdownContent>
    </DropdownMenu>
  );
}
