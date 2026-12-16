'use client';

import { useDeferredValue, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { parseUserSearch, USER_FILTER_KEYS, USER_FILTERS, type UserFilter, type UserFilters } from '~/apps/shared/admin-user-filters';
import { schoolYearStart } from '~/apps/shared/school-time';
import { useMutation, useQuery, useTransientQuery } from '@/lib/convex-react';
import { useCurrentUser } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { api } from '~/apps/convex/src/_generated/api';
import type { Id } from '~/apps/convex/src/_generated/dataModel';
import type { AdminUserRecord } from '../_lib/types';
import {
  type AppRole,
  canManageUser,
  canResetUserPassword,
  hasAnyRole,
  SUPER_ADMIN_ROLES,
} from '~/apps/shared/roles';

const USERS_PAGE_SIZE = 30;

type UsersPage = {
  page: AdminUserRecord[];
  isDone: boolean;
  continueCursor: string;
};

type UsersPageStatus = 'LoadingFirstPage' | 'CanLoadMore' | 'LoadingMore' | 'Exhausted';

type DisplayedUsersPageState = {
  viewerId: string | undefined;
  search: string;
  filters: UserFilters;
  pageSize: number;
  pageIndex: number;
  page: UsersPage | undefined;
};

export function useAdminUsers(initialSearch = '', initialUserId = '') {
  const user = useCurrentUser();
  const { toast } = useToast();

  const params = useSearchParams();
  const initialQuery = initialUserId || params?.get('users_q') || initialSearch;
  const [search, setDraft] = useState(initialQuery);
  const [appliedSearch, setAppliedSearch] = useState(() => parseUserSearch(initialQuery).error ? '' : initialQuery);
  const [filters, setFilters] = useState<UserFilters>(() => initialUserId ? {} : Object.fromEntries(
    USER_FILTER_KEYS.flatMap((key) => {
      const values = (params?.get(`users_${key}`) ?? '').split(',');
      const available = USER_FILTERS[key].options.filter((option) => values.includes(option.value)).map((option) => option.value);
      return available.length ? [[key, available]] : [];
    }),
  ));
  const deferredSearch = useDeferredValue(appliedSearch);
  const searchError = parseUserSearch(search).error;
  const hasFilters = USER_FILTER_KEYS.some((key) => !!filters[key]?.length);
  const [schoolYear] = useState(() => schoolYearStart(new Date()));
  const exactUserId = initialUserId && deferredSearch === initialUserId ? initialUserId : undefined;
  const activeMutations = useRef(new Set<string>());
  const [pendingMutations, setPendingMutations] = useState<ReadonlySet<string>>(() => new Set());
  const [pageSize, setPageSize] = useState(USERS_PAGE_SIZE);
  const [currentCursor, setCurrentCursor] = useState<string | null>(null);
  const [previousCursors, setPreviousCursors] = useState<(string | null)[]>([]);
  const [displayedPageState, setDisplayedPageState] = useState<DisplayedUsersPageState>({
    viewerId: user?._id,
    search: deferredSearch,
    filters,
    pageSize,
    pageIndex: 0,
    page: undefined,
  });
  const requestedPageIndex = previousCursors.length;

  const canManage = (targetUser: AdminUserRecord) => canManageUser(user, targetUser);

  const usersPage = useTransientQuery(api.users.admin.list, user ? {
    roster: {
      schoolYear,
      filters,
      search: deferredSearch.trim() || undefined,
    },
    userId: exactUserId,
    paginationOpts: {
      numItems: pageSize,
      cursor: currentCursor,
    },
  } : 'skip');

  const pageScopeChanged =
    displayedPageState.viewerId !== user?._id ||
    displayedPageState.pageSize !== pageSize ||
    displayedPageState.search !== deferredSearch ||
    displayedPageState.filters !== filters;
  const displayedPage = usersPage ?? (pageScopeChanged ? undefined : displayedPageState.page);
  const pageIndex = usersPage
    ? requestedPageIndex
    : pageScopeChanged ? 0 : displayedPageState.pageIndex;

  if (
    pageScopeChanged ||
    (usersPage && (displayedPageState.page !== usersPage || displayedPageState.pageIndex !== pageIndex))
  ) {
    setDisplayedPageState({
      viewerId: user?._id,
      search: deferredSearch,
      filters,
      pageSize,
      pageIndex,
      page: displayedPage,
    });
  }

  // Show the full roster count when there is no active search or filter.
  const totalCount = useQuery(
    api.users.admin.count,
    exactUserId || hasFilters || !!deferredSearch.trim() ? 'skip' : {},
  );

  const deactivateUser = useMutation(api.users.admin.deactivate);
  const activateUser = useMutation(api.users.admin.activate);
  const changeRole = useMutation(api.users.admin.changeRole);
  const resetPassword = useMutation(api.users.admin.resetPassword);
  const deleteUsers = useMutation(api.users.admin.deleteUsers);
  const setDeveloper = useMutation(api.users.admin.setDeveloper);

  const runUserMutation = async <T, TResult = boolean>(
    targets: string[],
    action: () => Promise<T>,
    successTitle: string,
    successDescription?: (result: T) => string,
    resultMapper?: (result: T) => TResult,
  ) => {
    if (targets.some((target) => activeMutations.current.has(target))) return undefined;
    for (const target of targets) activeMutations.current.add(target);
    setPendingMutations(new Set(activeMutations.current));
    try {
      const result = await action();
      toast({ title: successTitle, description: successDescription?.(result) });
      return (resultMapper ? resultMapper(result) : true) as TResult;
    } catch (e: unknown) {
      toast({
        title: e instanceof Error ? e.message : 'Request failed',
        variant: 'destructive',
      });
      return undefined;
    } finally {
      for (const target of targets) activeMutations.current.delete(target);
      setPendingMutations(new Set(activeMutations.current));
    }
  };

  const isSuperAdmin = hasAnyRole(user, SUPER_ADMIN_ROLES);
  const status: UsersPageStatus = usersPage
    ? usersPage.isDone ? 'Exhausted' : 'CanLoadMore'
    : displayedPage ? 'LoadingMore' : 'LoadingFirstPage';
  const isSearchPending = appliedSearch !== deferredSearch;
  const pendingPageDirection: 'next' | 'previous' | null =
    status !== 'LoadingMore' || isSearchPending || pageIndex === requestedPageIndex
      ? null
      : requestedPageIndex > pageIndex ? 'next' : 'previous';

  const resetPage = () => {
    setCurrentCursor(null);
    setPreviousCursors([]);
  };

  const saveQuery = (query: string, nextFilters: UserFilters) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('user');
    url.searchParams.delete('search');
    url.searchParams.delete('users_group');
    if (query) url.searchParams.set('users_q', query);
    else url.searchParams.delete('users_q');
    for (const key of USER_FILTER_KEYS) {
      const values = nextFilters[key];
      if (values?.length) url.searchParams.set(`users_${key}`, values.join(','));
      else url.searchParams.delete(`users_${key}`);
    }
    window.history.replaceState(null, '', url);
  };

  return {
    search,
    searchError,
    filters,
    hasFilters,
    schoolYear,
    isFiltered: !!appliedSearch.trim() || hasFilters,
    selectionScope: JSON.stringify([appliedSearch, filters]),
    setSearch: (value: string) => {
      setDraft(value);
      const result = parseUserSearch(value);
      if (result.error) return;
      const next = { ...filters };
      for (const term of result.terms) {
        if (term.field !== 'text' && term.field !== 'name' && term.field !== 'email' && term.field !== 'id') {
          delete next[term.field];
        }
      }
      setFilters(next);
      setAppliedSearch(value);
      saveQuery(value, next);
      resetPage();
    },
    setFilter: (key: UserFilter, values: string[]) => {
      const next = { ...filters };
      if (values.length) next[key] = values;
      else delete next[key];
      const terms = parseUserSearch(exactUserId ? '' : appliedSearch).terms;
      const query = terms.some((term) => term.field === key) || exactUserId
        ? terms.filter((term) => term.field !== key)
            .map((term) => `${term.exclude ? '-' : ''}${term.field === 'text' ? '' : term.field + ':'}${JSON.stringify(term.value)}`).join(' ')
        : appliedSearch;
      setAppliedSearch(query);
      setDraft(query);
      setFilters(next);
      saveQuery(query, next);
      resetPage();
    },
    clearFilters: () => {
      setAppliedSearch('');
      setDraft('');
      setFilters({});
      saveQuery('', {});
      resetPage();
    },
    users: displayedPage?.page ?? [],
    totalCount: exactUserId ? usersPage?.page.length : totalCount ?? undefined,
    status,
    canLoadPrevious: pageIndex > 0,
    pageIndex,
    pageSize,
    setPageSize: (size: number) => {
      if (size === pageSize) return;
      setPageSize(size);
      setCurrentCursor(null);
      setPreviousCursors([]);
    },
    pendingPageDirection,
    isSearchPending,
    loadNextPage: () => {
      if (!displayedPage || displayedPage.isDone || !usersPage) return;
      setPreviousCursors((cursors) => [...cursors, currentCursor]);
      setCurrentCursor(displayedPage.continueCursor);
    },
    loadPreviousPage: () => {
      if (previousCursors.length === 0) return;
      setCurrentCursor(previousCursors[previousCursors.length - 1] ?? null);
      setPreviousCursors((cursors) => cursors.slice(0, -1));
    },
    isUsersLoading: !displayedPage && !usersPage,
    currentUserId: user?._id,
    canManage,
    canResetPassword: (targetUser: AdminUserRecord) => canResetUserPassword(user, targetUser),
    isUserPending: (userId: string) => pendingMutations.has(userId),
    canDeleteUsers: isSuperAdmin,
    onDeactivate: (userId: string) =>
      void runUserMutation(
        [userId],
        () => deactivateUser({ userId: userId as Id<'users'> }),
        'Deactivated',
      ),
    onActivate: (userId: string) =>
      void runUserMutation(
        [userId],
        () => activateUser({ userId: userId as Id<'users'> }),
        'Activated',
      ),
    onResetPassword: async (targetUser: AdminUserRecord) => {
      return await runUserMutation(
        [targetUser._id],
        () => resetPassword({ userId: targetUser._id as Id<'users'> }),
        'Temporary password generated',
        undefined,
        (result) => result.temporaryPassword,
      );
    },
    onDeleteUsers: async (userIds: string[]) =>
      await runUserMutation(
        ['bulk-delete', ...userIds],
        () => deleteUsers({ userIds: userIds as Id<'users'>[] }),
        `Deleted ${userIds.length} ${userIds.length === 1 ? 'user' : 'users'}`,
        (result) => `${result.deleted} account${result.deleted === 1 ? '' : 's'} permanently removed.`,
      ),
    isDeleteUsersPending: pendingMutations.has('bulk-delete'),
    isSuperAdmin,
    onSetDeveloper: (payload: { _id: string; enabled: boolean }) =>
      void runUserMutation(
        [payload._id],
        () => setDeveloper({ userId: payload._id as Id<'users'>, enabled: payload.enabled }),
        payload.enabled ? 'Developer badge granted' : 'Developer badge removed',
      ),
    onChangeRole: (payload: { _id: string; role: AppRole; enabled: boolean }) =>
      void runUserMutation(
        [payload._id],
        () =>
          changeRole({
            userId: payload._id as Id<'users'>,
            role: payload.role,
            enabled: payload.enabled,
          }),
        'Permissions updated',
      ),
  };
}
