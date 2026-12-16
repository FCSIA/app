// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Table } from '@tanstack/react-table';
import { expect, test, vi } from 'vitest';
import type { AdminUserRecord } from '../../_lib/types';
import { UsersSection } from './users-section';

const fixture = vi.hoisted(() => ({
  rows: [] as AdminUserRecord[],
  viewer: 'viewer',
  table: null as Table<AdminUserRecord> | null,
  remove: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('../../_hooks/use-admin-users', () => ({
  useAdminUsers: () => ({
    users: fixture.rows,
    currentUserId: fixture.viewer,
    canDeleteUsers: true,
    canManage: () => true,
    canResetPassword: () => true,
    isUserPending: () => false,
    onDeleteUsers: fixture.remove,
    pageIndex: 0,
    pageSize: 50,
    selectionScope: 'same',
    search: '',
    status: 'Exhausted',
  }),
}));
vi.mock('../admin-data-table', () => ({
  AdminDataTable: ({ table, toolbarBelow }: {
    table: Table<AdminUserRecord>;
    toolbarBelow: React.ReactNode;
  }) => {
    fixture.table = table;
    return toolbarBelow;
  },
}));
vi.mock('./user-table-filters', () => ({
  UserFilterBar: () => null,
  UserFilterTools: () => null,
  UserHeaderFilter: () => null,
  UserRosterSearch: () => null,
}));
vi.mock('@/components/auth/impersonate-user-action', () => ({ ImpersonateUserAction: () => null }));

function student(id: string): AdminUserRecord {
  return { _id: id as AdminUserRecord['_id'], firstName: 'Student', lastName: id, uniqueId: id, roles: ['STUDENT'], isActive: true };
}

function button(text: string) {
  return [...document.querySelectorAll('button')].find((item) => item.textContent?.trim().includes(text));
}

test('removing a live row or changing viewers clears selection and invalidates the confirmation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fixture.rows = [student('A'), student('B')];
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  try {
    await act(() => root.render(<UsersSection />));
    await act(() => fixture.table!.toggleAllPageRowsSelected(true));
    await act(() => button('Delete 2 selected')!.click());
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Student A (A)');
    fixture.rows = [student('B'), student('C')];
    await act(() => root.render(<UsersSection />));
    expect(fixture.table!.getState().rowSelection).toEqual({ B: true });
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(button('Delete 1 selected')?.disabled).toBe(false);

    await act(() => button('Delete 1 selected')!.click());
    fixture.viewer = 'another-viewer';
    await act(() => root.render(<UsersSection />));
    expect(fixture.table!.getState().rowSelection).toEqual({});
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(fixture.remove).not.toHaveBeenCalled();

    fixture.rows = Array.from({ length: 31 }, (_, index) => student(String(index)));
    await act(() => root.render(<UsersSection />));
    await act(() => fixture.table!.toggleAllPageRowsSelected(true));
    expect(button('Delete 31 selected')?.disabled).toBe(true);
    expect(container.textContent).toContain('Select at most 30 users to delete.');
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
