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
  canManage: true,
  canReset: true,
  isSuperAdmin: false,
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('../../_hooks/use-admin-users', () => ({
  useAdminUsers: () => ({
    users: fixture.rows,
    currentUserId: fixture.viewer,
    canDeleteUsers: true,
    canManage: () => fixture.canManage,
    canResetPassword: () => fixture.canReset,
    isSuperAdmin: fixture.isSuperAdmin,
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
  AdminDataTable: ({ table, toolbarBelow, mobile }: {
    table: Table<AdminUserRecord>;
    toolbarBelow: React.ReactNode;
    mobile: React.ReactNode;
  }) => {
    fixture.table = table;
    return <>{toolbarBelow}{mobile}</>;
  },
}));
vi.mock('./user-table-filters', () => ({
  UserFilterBar: () => null,
  UserFilterTools: () => null,
  UserHeaderFilter: () => null,
  UserRosterSearch: () => null,
}));
vi.mock('@/components/auth/impersonate-user-action', () => ({ ImpersonateUserAction: ({ labelled }: { labelled?: boolean }) => <button>{labelled ? 'Impersonate' : 'View'}</button> }));
vi.mock('./user-permissions-popover', () => ({ UserPermissionsPopover: ({ labelled }: { labelled?: boolean }) => <button>{labelled ? 'Permissions' : 'Roles'}</button> }));
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => <div><button onClick={onClick}>{children}</button></div>,
  CardGroup: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardDescription: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div role="dialog">{children}</div> : null,
  SheetContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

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


test('phone person sheet shows only actions permitted for that user', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fixture.viewer = 'viewer';
  fixture.rows = [student('A')];
  fixture.canManage = true;
  fixture.canReset = true;
  fixture.isSuperAdmin = true;
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  try {
    await act(() => root.render(<UsersSection />));
    await act(() => button('Student A')!.click());
    let sheet = container.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain('Permissions');
    expect(sheet.textContent).toContain('Reset password');
    expect(sheet.textContent).toContain('Impersonate');
    expect(sheet.textContent).toContain('Deactivate');
    fixture.canManage = false;
    fixture.canReset = false;
    fixture.isSuperAdmin = false;
    await act(() => root.render(<UsersSection />));
    sheet = container.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).not.toContain('Permissions');
    expect(sheet.textContent).not.toContain('Reset password');
    expect(sheet.textContent).not.toContain('Impersonate');
    expect(sheet.textContent).not.toContain('Deactivate');
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    fixture.canManage = true;
    fixture.canReset = true;
    fixture.isSuperAdmin = false;
  }
});
