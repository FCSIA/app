'use client';

import { isPathway, PATHWAY_ABBREVIATIONS } from '~/apps/shared/labels';
import { isPrivilegedAccount } from '~/apps/shared/roles';
import { MAX_BULK_USER_DELETION_SIZE } from '~/apps/shared/limits';
import type { UserFilter } from '~/apps/shared/admin-user-filters';
import { SCHOOL_TIME_ZONE } from '~/apps/shared/school-time';
import { displayName } from '~/apps/shared/user-name';

import { createContext, forwardRef, useContext, useRef, useState } from 'react';
import type { HeaderContext } from '@tanstack/react-table';
import { useSearchParams } from 'next/navigation';
import { KeyRound, Trash2, UserCheck, UserX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, type ButtonProps } from '@/components/ui/button';
import { DeveloperBadge } from '@/components/ui/developer-badge';
import {
  useDataTable,
  DataTableColumnHeader,
  DataTableColumnHeaderLabel,
  DataTableControls,
  DataTablePagination,
  selectColumn,
  type ColumnDef,
} from '@/components/ui/data-table';
import { AdminDataTable } from '../admin-data-table';
import { Card, CardDescription, CardGroup, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip } from '@/components/ui/tooltip';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { formatPathwayLabel, formatRoleLabel } from '../../_lib/admin-utils';
import type { AdminUserRecord } from '../../_lib/types';
import { useAdminUsers } from '../../_hooks/use-admin-users';
import { AdminNotice } from '../admin-ui';
import { UserPermissionsPopover } from './user-permissions-popover';
import { ImpersonateUserAction } from '@/components/auth/impersonate-user-action';
import { InputCopy } from '@/components/ui/input-copy';
import { Skeleton } from '@/components/ui/skeleton';
import { UserFilterBar, UserFilterTools, UserHeaderFilter, UserRosterSearch } from './user-table-filters';

const ROLE_BADGE_LIMIT = 2;
const rosterDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: SCHOOL_TIME_ZONE,
});
const formatRosterDate = (value: string | number) => rosterDateFormatter.format(Number(value));

function PathwayCell({ value }: { value?: string | null }) {
  const label = formatPathwayLabel(value);
  return (
    <abbr title={label} aria-label={label} className="block truncate no-underline">
      {(value && isPathway(value) && PATHWAY_ABBREVIATIONS[value]) || label}
    </abbr>
  );
}

function RoleSummary({ roles }: { roles: string[] }) {
  const visibleRoles = roles.slice(0, ROLE_BADGE_LIMIT);
  const overflowCount = roles.length - visibleRoles.length;
  const fullLabel = roles.map(formatRoleLabel).join(', ') || 'No roles';

  return (
    <div
      className="flex max-w-full items-center gap-1 overflow-hidden"
      aria-label={fullLabel}
      title={fullLabel}
    >
      {visibleRoles.map((role) => (
        role.toUpperCase() === 'STUDENT' ? (
          <span key={role} className="shrink-0">{formatRoleLabel(role)}</span>
        ) : (
          <Badge key={role} variant="solid" size="sm" className="shrink-0">
            {formatRoleLabel(role)}
          </Badge>
        )
      ))}
      {overflowCount > 0 ? (
        <Badge variant="solid" color="gray" size="sm" className="shrink-0">
          +{overflowCount}
        </Badge>
      ) : null}
    </div>
  );
}

const IconActionButton = forwardRef<HTMLButtonElement, ButtonProps & { label: string; text?: string }>(
  function IconActionButton({ label, text, children, ...props }, ref) {
    return (
      <Tooltip content={label} side="top" delayDuration={250}>
        <Button
          type="button"
          variant="ghost"
          size={text ? 'default' : 'icon-sm'}
          {...props}
          ref={ref}
          aria-label={label}
          title={label}
        >
          {children}{text ? <span>{text}</span> : null}
        </Button>
      </Tooltip>
    );
  },
);

function ResetPasswordAction({
  user,
  disabled,
  onResetPassword,
  labelled = false,
}: {
  user: AdminUserRecord;
  disabled: boolean;
  labelled?: boolean;
  onResetPassword: (user: AdminUserRecord) => Promise<string | undefined>;
}) {
  const [open, setOpen] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState<string>();
  const [isResetting, setIsResetting] = useState(false);
  const label = `Reset password for ${displayName(user)}`;

  const resetPassword = async () => {
    setIsResetting(true);
    const password = await onResetPassword(user);
    setIsResetting(false);
    if (password) setTemporaryPassword(password);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) setTemporaryPassword(undefined);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <IconActionButton label={label} text={labelled ? 'Reset password' : undefined} disabled={disabled}>
          <KeyRound className="size-4" />
        </IconActionButton>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{temporaryPassword ? 'Temporary password created' : 'Reset password?'}</AlertDialogTitle>
          <AlertDialogDescription>
            {temporaryPassword
              ? `Copy this password and share it securely with ${displayName(user)}. It is only shown once.`
              : `This will generate a temporary password for ${displayName(user)} and mark their account to change it after signing in.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {temporaryPassword ? <InputCopy label="Temporary password" value={temporaryPassword} variant="button" /> : null}
        <AlertDialogFooter>
          {temporaryPassword ? (
            <AlertDialogCancel>Done</AlertDialogCancel>
          ) : (
            <>
              <AlertDialogCancel disabled={isResetting}>Cancel</AlertDialogCancel>
              <Button type="button" onClick={() => void resetPassword()} disabled={disabled || isResetting}>
                {isResetting ? 'Resetting...' : 'Reset password'}
              </Button>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BulkDeleteUsersAction({
  targets,
  scope,
  disabled,
  onDelete,
}: {
  targets: AdminUserRecord[];
  scope: string;
  disabled: boolean;
  onDelete: () => void;
}) {
  const selectedCount = targets.length;
  const targetLabels = targets.map((target) => `${displayName(target)} (${target.uniqueId})`);
  const review = JSON.stringify([scope, targets.map((target) => target._id), targetLabels]);
  const [reviewed, setReviewed] = useState<string>();
  if (reviewed && reviewed !== review) setReviewed(undefined);
  const open = reviewed === review;

  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => setReviewed(nextOpen ? review : undefined)}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          leadingIcon={Trash2}
          disabled={disabled || selectedCount === 0}
          className="text-destructive hover:text-destructive"
        >
          Delete {selectedCount} selected
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {selectedCount} user {selectedCount === 1 ? 'account' : 'accounts'}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes the selected sign-ins, sessions, profile records, and profile images. Historical school and collaboration records remain for audit continuity.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-sm">
          {targets.map((target, index) => <li key={target._id}>{targetLabels[index]}</li>)}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={disabled}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={disabled}
            variant="destructive"
            onClick={() => {
              if (!open || disabled) return;
              onDelete();
              setReviewed(undefined);
            }}
          >
            Delete permanently
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const UserHeaderContext = createContext<ReturnType<typeof useAdminUsers> | null>(null);
const rosterHeaderFilters: Record<string, UserFilter> = {
  grade: 'grade', major: 'major', minor: 'minor', roles: 'role', status: 'status',
  'flex-credits': 'flex', password: 'password',
};

function RosterColumnHeader({ column }: HeaderContext<AdminUserRecord, unknown>) {
  const roster = useContext(UserHeaderContext);
  const label = column.columnDef.meta?.label ?? column.id;
  const field = rosterHeaderFilters[column.id];
  if (!roster || !field) return <DataTableColumnHeader column={column} title={label} />;
  return (
    <DataTableColumnHeader column={column} title={label}>
      <DataTableColumnHeaderLabel />
      <DataTableControls><UserHeaderFilter field={field} roster={roster} /></DataTableControls>
    </DataTableColumnHeader>
  );
}

function rosterColumn(
  id: string,
  label: string,
  accessorFn: (user: AdminUserRecord) => string | number | undefined | null,
  { format = String, minWidth }: {
    format?: (value: number | string) => string;
    minWidth?: string;
  } = {},
): ColumnDef<AdminUserRecord> {
  return {
    id,
    accessorFn,
    header: RosterColumnHeader,
    cell: ({ getValue }) => {
      const value = getValue<number | string | null | undefined>();
      if (value == null || value === '') return <span className="text-muted-foreground" aria-label="Not available">—</span>;
      const text = format(value);
      return <span className="block truncate tabular-nums" title={text}>{text}</span>;
    },
    meta: { label, className: minWidth },
  };
}

function UserTableSection({ roster }: { roster: ReturnType<typeof useAdminUsers> }) {
  const {
    users,
    totalCount,
    isUsersLoading: isLoading,
    search,
    setSearch: onSearchChange,
    currentUserId,
    isSuperAdmin,
    canManage,
    canResetPassword,
    canDeleteUsers,
    onDeactivate,
    onActivate,
    onResetPassword,
    onDeleteUsers,
    isDeleteUsersPending,
    isUserPending,
    onChangeRole,
    onSetDeveloper,
    status,
    canLoadPrevious,
    pageIndex,
    pageSize,
    setPageSize: onPageSizeChange,
    pendingPageDirection,
    isSearchPending,
    loadNextPage,
    loadPreviousPage,
  } = roster;
  // Keep the Fluid table mounted so frozen/visible columns survive paging.
  const scope = JSON.stringify([currentUserId, roster.selectionScope, pageIndex, pageSize]);
  const eligibleIds = new Set(canDeleteUsers && currentUserId && status !== 'LoadingMore' && !isSearchPending
    ? users.filter((user) => user._id !== currentUserId && canManage(user)).map((user) => user._id)
    : []);
  const [selectionScope, setSelectionScope] = useState(scope);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const selectedUserIds = new Set(selectionScope === scope ? [...selection].filter((id) => eligibleIds.has(id)) : []);
  if (selectionScope !== scope || selectedUserIds.size !== selection.size) {
    setSelectionScope(scope);
    setSelection(selectedUserIds);
  }
  const selectedCount = selectedUserIds.size;
  const selectedUsers = users.filter((user) => selectedUserIds.has(user._id));
  const exceedsDeleteLimit = selectedCount > MAX_BULK_USER_DELETION_SIZE;
  const canSubmitDeletion = selectedCount > 0 && !exceedsDeleteLimit &&
    !isDeleteUsersPending && !selectedUsers.some((user) => isUserPending(user._id));

  const clearSelection = () => setSelection(new Set());

  const deleteSelectedUsers = () => {
    if (!canSubmitDeletion) return;
    void onDeleteUsers([...selectedUserIds]).then((didDelete) => {
      if (didDelete) setSelection((current) => new Set([...current].filter((id) => !selectedUserIds.has(id))));
    });
  };

  const personTriggerRef = useRef<HTMLElement | null>(null);
  const [personId, setPersonId] = useState<string | null>(null);
  const person = users.find((user) => user._id === personId);
  const userActions = (user: AdminUserRecord, labelled = false) => (
    <>
      <span className={labelled ? "flex items-center justify-start" : "flex items-center justify-center"}>{canManage(user) || isSuperAdmin ? (
        <UserPermissionsPopover
          user={user}
          labelled={labelled}
          isSuperAdmin={isSuperAdmin}
          canEditRoles={canManage(user)}
          isPending={isUserPending(user._id)}
          onChangeRole={onChangeRole}
          onSetDeveloper={onSetDeveloper}
        />
      ) : null}
      </span><span className={labelled ? "flex items-center justify-start" : "flex items-center justify-center"}>{canResetPassword(user) && user._id !== currentUserId ? (
        <ResetPasswordAction
          user={user}
          disabled={isUserPending(user._id)}
          onResetPassword={onResetPassword}
          labelled={labelled}
        />
      ) : null}
      </span><span className={labelled ? "flex items-center justify-start" : "flex items-center justify-center"}>{isSuperAdmin && user._id !== currentUserId && !isPrivilegedAccount(user) ? (
        <ImpersonateUserAction
          userId={user._id}
          name={displayName(user)}
          labelled={labelled}
        />
      ) : null}
      </span><span className={labelled ? "flex items-center justify-start" : "flex items-center justify-center"}>{canManage(user) && user._id !== currentUserId ? (
        user.isActive ? (
          <IconActionButton
            label={`Deactivate ${displayName(user)}`}
            text={labelled ? 'Deactivate' : undefined}
            onClick={() => onDeactivate(user._id)}
            disabled={isUserPending(user._id)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <UserX className="size-4" />
          </IconActionButton>
        ) : (
          <IconActionButton
            label={`Activate ${displayName(user)}`}
            text={labelled ? 'Activate' : undefined}
            onClick={() => onActivate(user._id)}
            disabled={isUserPending(user._id)}
            className="text-tone-positive hover:bg-tone-positive/10 hover:text-tone-positive"
          >
            <UserCheck className="size-4" />
          </IconActionButton>
        )
      ) : null}</span>
    </>
  );

  const countLabel = isLoading
    ? '—'
    : roster.isFiltered
      ? status === 'Exhausted' && pageIndex === 0
        ? `${users.length} ${users.length === 1 ? 'match' : 'matches'}`
        : `${users.length} shown`
      : typeof totalCount === 'number'
        ? `${totalCount.toLocaleString()} ${totalCount === 1 ? 'user' : 'users'}`
        : `${users.length} ${users.length === 1 ? 'user' : 'users'}`;
  const emptyMessage = status === 'CanLoadMore'
    ? 'No matches on this page. More users are available.'
    : roster.isFiltered ? 'No users match these filters.' : 'No users found.';
  const selectionBar = canDeleteUsers && selectedCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {selectedCount} selected
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isDeleteUsersPending}
            onClick={clearSelection}
          >
            Clear
          </Button>
          {exceedsDeleteLimit ? (
            <span role="status" className="text-xs text-destructive">
              Select at most {MAX_BULK_USER_DELETION_SIZE} users to delete.
            </span>
          ) : null}
          <BulkDeleteUsersAction
            targets={selectedUsers}
            scope={scope}
            disabled={!canSubmitDeletion}
            onDelete={deleteSelectedUsers}
          />
        </div>
  ) : null;

  const columns: ColumnDef<AdminUserRecord>[] = [
    selectColumn<AdminUserRecord>(),
    {
      id: 'name',
      accessorFn: (user) => displayName(user),
      header: RosterColumnHeader,
      cell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-1 font-medium leading-tight">
          <span className="min-w-0 truncate" title={displayName(row.original)}>{displayName(row.original)}</span>
          <DeveloperBadge user={row.original} size={13} />
        </span>
      ),
      meta: { label: 'Name', className: 'min-w-36' },
    },
    rosterColumn('grade', 'Grade', (user) => user.gradeLevel),
    {
      ...rosterColumn('major', 'Major', (user) => user.major),
      cell: ({ row }) => <PathwayCell value={row.original.major} />,
    },
    {
      ...rosterColumn('minor', 'Minor', (user) => user.minor),
      cell: ({ row }) => <PathwayCell value={row.original.minor} />,
    },
    {
      ...rosterColumn('roles', 'Roles', (user) => (user.roles ?? []).join(', ')),
      cell: ({ row }) => <RoleSummary roles={row.original.roles ?? []} />,
      meta: { label: 'Roles', shrink: false },
    },
    {
      ...rosterColumn('status', 'Status', (user) => (user.isActive ? 'Active' : 'Inactive')),
      cell: ({ row }) => (
        row.original.isActive
          ? <span className="text-muted-foreground">Active</span>
          : <Badge variant="solid" color="red" size="sm">Inactive</Badge>
      ),
      meta: { label: 'Status', shrink: false },
    },
    rosterColumn('school-id', 'School ID', (user) => user.uniqueId, { minWidth: 'min-w-28' }),
    rosterColumn('email', 'Email', (user) => user.email, { minWidth: 'min-w-52' }),
    rosterColumn('flex-credits', 'Flex credits', (user) => user.roster?.flex?.earned, { minWidth: 'min-w-32' }),
    rosterColumn('flex-remaining', 'Flex credits left', (user) => user.roster?.flex?.remaining, { minWidth: 'min-w-32' }),
    rosterColumn('flex-fall', 'Fall Flex credits', (user) => user.roster?.flex?.fall),
    rosterColumn('flex-spring', 'Spring Flex credits', (user) => user.roster?.flex?.spring),
    rosterColumn('flex-absences', 'Flex absences', (user) => user.roster?.flex?.absences),
    rosterColumn('flex-excused', 'Flex excused', (user) => user.roster?.flex?.excused),
    rosterColumn('flex-tardies', 'Flex tardies', (user) => user.roster?.flex?.tardies),
    rosterColumn('flex-last', 'Last Flex credit', (user) => user.roster?.flex?.lastCreditAt, { format: formatRosterDate }),
    rosterColumn('roster-name', 'Roster name', (user) => `${user.firstName} ${user.lastName}`.trim()),
    rosterColumn('preferred-name', 'Preferred name', (user) => user.preferredName),
    rosterColumn('password', 'Password', (user) => user.roster && (user.roster.mustResetPassword ? 'Reset required' : 'Ready')),
    rosterColumn('developer', 'Developer badge', (user) => user.isDeveloper ? 'Enabled' : '—'),
    rosterColumn('feedback-reviewer', 'Feedback review', (user) => user.roster && (user.roster.canReviewFeedback ? 'Enabled' : '—')),
    rosterColumn('created', 'Account created', (user) => user.roster?.createdAt, { format: formatRosterDate }),
    rosterColumn('updated', 'Account updated', (user) => user.roster?.updatedAt, { format: formatRosterDate }),
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      cell: ({ row }) => (
        <DataTableControls className="grid grid-cols-4 items-center justify-end align-middle">{userActions(row.original)}</DataTableControls>
      ),
      meta: { label: 'Actions' },
    },
  ];
  const table = useDataTable({
    data: users,
    columns,
    getRowId: (user) => user._id,
    manualFiltering: true,
    manualPagination: true,
    enableSorting: false,
    enableColumnFilters: false,
    initialState: { columnVisibility: {
      'flex-absences': false, 'flex-excused': false, 'flex-tardies': false, 'flex-last': false,
      'roster-name': false, 'preferred-name': false, password: false, developer: false,
      'feedback-reviewer': false, created: false, updated: false,
    } },
    state: {
      globalFilter: search,
      pagination: { pageIndex, pageSize },
      rowSelection: Object.fromEntries([...selectedUserIds].map((id) => [id, true])),
    },
    onPaginationChange: (update) => {
      const next = typeof update === 'function' ? update({ pageIndex, pageSize }) : update;
      onPageSizeChange(next.pageSize);
    },
    onGlobalFilterChange: (update) => onSearchChange(typeof update === 'function' ? update(search) : update),
    enableRowSelection: (row) => eligibleIds.has(row.original._id) && !isDeleteUsersPending,
    onRowSelectionChange: (update) =>
      setSelection((current) => {
        const previous = Object.fromEntries([...current].map((id) => [id, true]));
        const next = typeof update === 'function' ? update(previous) : update;
        return new Set(Object.keys(next).filter((id) => next[id] && eligibleIds.has(id)));
      }),
  });

  return (
    <>
    <AdminDataTable
      label="All Users"
      table={table}
      loading={isLoading}
      empty={emptyMessage}
      searchControl={<UserRosterSearch table={table} search={search} error={roster.searchError} onSearchChange={onSearchChange} />}
      controls={<UserFilterTools roster={roster} table={table} />}
      count={countLabel}
      toolbarBelow={
        <>
          {roster.searchError ? <p id="user-search-error" role="status" className="text-xs text-destructive">{roster.searchError} Showing the last valid search.</p> : null}
          <UserFilterBar roster={roster} />
          {selectionBar}
        </>
      }
      footer={
        <DataTablePagination
          table={table}
          pageSizes={[10, 20, 30, 50]}
          continuation={{
            totalRows: roster.isFiltered
              ? status === 'Exhausted' && pageIndex === 0 && !isSearchPending ? users.length : null
              : totalCount ?? null,
            canAdvance: status === 'CanLoadMore' && !isSearchPending,
            loading: pendingPageDirection === 'next',
            onNextPage: loadNextPage,
            canGoBack: canLoadPrevious && status !== 'LoadingMore' && !isSearchPending,
            loadingPrevious: pendingPageDirection === 'previous',
            onPreviousPage: loadPreviousPage,
          }}
        />
      }
      mobile={
        isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-16 w-full" />)}
          </div>
        ) : users.length === 0 ? (
          <AdminNotice message={emptyMessage} />
        ) : (
          <CardGroup border="none" corners="compact">
            {users.map((user) => (
              <Card key={user._id} onClick={() => {
                personTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                setPersonId(user._id);
              }}>
                <CardHeader>
                  <CardTitle>
                    <span className="flex min-w-0 items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1">
                        <span className="truncate">{displayName(user)}</span>
                        <DeveloperBadge user={user} size={13} />
                      </span>
                      {user.isActive ? null : <Badge variant="solid" color="red" size="sm">Inactive</Badge>}
                    </span>
                  </CardTitle>
                  <CardDescription className="truncate">
                    {[(user.roles ?? []).map(formatRoleLabel).join(', '), user.gradeLevel ? `Grade ${user.gradeLevel}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </CardGroup>
        )
      }
    />
    <Sheet open={!!person} onOpenChange={(open) => { if (!open) setPersonId(null); }}>
      {person ? <SheetContent side="bottom" onCloseAutoFocus={(event) => {
        if (personTriggerRef.current?.isConnected) {
          event.preventDefault();
          personTriggerRef.current.focus();
        }
      }}>
        <SheetHeader>
          <SheetTitle>{displayName(person)}</SheetTitle>
          <SheetDescription>{[(person.roles ?? []).map(formatRoleLabel).join(', '), person.gradeLevel ? `Grade ${person.gradeLevel}` : null, !person.isActive ? 'Inactive' : null].filter(Boolean).join(' · ')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col items-start gap-1 py-4">{userActions(person, true)}</div>
      </SheetContent> : null}
    </Sheet>
    </>
  );
}

export function UsersSection() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams?.get('search') ?? '';
  const initialUserId = searchParams?.get('user') ?? '';
  return <UsersSectionContent key={`${initialSearch}:${initialUserId}`} initialSearch={initialSearch} initialUserId={initialUserId} />;
}

function UsersSectionContent({ initialSearch, initialUserId }: { initialSearch: string; initialUserId: string }) {
  const users = useAdminUsers(initialSearch, initialUserId);

  return <UserHeaderContext.Provider value={users}><UserTableSection roster={users} /></UserHeaderContext.Provider>;
}
