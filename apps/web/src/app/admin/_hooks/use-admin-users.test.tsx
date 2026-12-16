// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { useAdminUsers } from './use-admin-users';

const mock = vi.hoisted(() => ({
  pending: [] as Array<{ resolve: (value: unknown) => void; reject: (reason: Error) => void }>,
  toast: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/auth', () => ({ useCurrentUser: () => ({ _id: 'viewer', roles: ['SUPER_ADMIN'] }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mock.toast }) }));
vi.mock('@/lib/convex-react', () => ({
  useQuery: () => undefined,
  useTransientQuery: () => undefined,
  useMutation: () => () => new Promise((resolve, reject) => mock.pending.push({ resolve, reject })),
}));

test.each([false, true])('target pending state survives the other completion (reverse=%s)', async (reverse) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  mock.pending.length = 0;
  const root = createRoot(document.createElement('div'));
  let state: ReturnType<typeof useAdminUsers>;
  function Probe() {
    state = useAdminUsers();
    return null;
  }
  try {
    await act(() => root.render(<Probe />));
    await act(() => {
      state.onActivate('A');
      state.onDeactivate('B');
      state.onDeactivate('A');
    });
    expect(mock.pending).toHaveLength(2);
    expect(state!.isUserPending('A')).toBe(true);
    expect(state!.isUserPending('B')).toBe(true);
    expect(state!.isDeleteUsersPending).toBe(false);
    if (reverse) await act(async () => mock.pending[1]!.reject(new Error('Rejected')));
    else await act(async () => mock.pending[0]!.resolve({}));
    expect(state!.isUserPending('A')).toBe(reverse);
    expect(state!.isUserPending('B')).toBe(!reverse);
    if (reverse) await act(async () => mock.pending[0]!.resolve({}));
    else await act(async () => mock.pending[1]!.reject(new Error('Rejected')));
    expect(state!.isUserPending('A')).toBe(false);
    expect(state!.isUserPending('B')).toBe(false);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
