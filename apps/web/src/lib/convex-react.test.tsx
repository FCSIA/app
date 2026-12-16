// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { api } from "~/apps/convex/src/_generated/api";
import { createQueryKeepAlive, keepAliveKey, useViewerQueryCache, type ConvexReactClient } from "./convex-react";

const watches = vi.hoisted(() => ({ active: 0, client: {
  watchQuery: () => ({ onUpdate: () => {
    watches.active++;
    return () => { watches.active--; };
  } }),
} }));
vi.mock("convex/react", async (original) => ({
  ...await original<typeof import("convex/react")>(), useConvex: () => watches.client,
}));

test("search and cursor churn never occupies the navigation idle budget", () => {
  vi.useFakeTimers();
  const cache = createQueryKeepAlive(watches.client as unknown as ConvexReactClient, 100, 2);
  const query = api.users.admin.list;
  try {
    for (let i = 0; i < 45; i++) {
      cache.prewarm([{query, args: { search: String(i) }}, {query, args: { paginationOpts: { cursor: String(i) } }}]);
    }
    expect(watches.active).toBe(0);
    for (let i = 0; i < 3; i++) cache.prewarm([{query, args: { day: i }}]);
    expect(watches.active).toBe(2);
    const key = keepAliveKey(query);
    const release = cache.retain(key, query, {});
    cache.clear();
    const current = cache.retain(key, query, {});
    release();
    vi.advanceTimersByTime(100);
    expect(watches.active).toBe(1);
    current();
    vi.advanceTimersByTime(100);
    expect(watches.active).toBe(0);
  } finally {
    cache.clear();
    vi.useRealTimers();
  }
});

test("direct account changes and sign-out dispose held and idle subscriptions", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  let cache: ReturnType<typeof useViewerQueryCache> = null;
  function Reader({ id }: { id?: string }) {
    cache = useViewerQueryCache(id);
    return null;
  }
  function warm() {
    cache?.prewarm([{ query: api.users.me.me }]);
    expect(watches.active).toBe(1);
  }
  try {
    await act(() => root.render(<Reader id="one" />));
    warm();
    await act(() => root.render(<Reader id="two" />));
    expect(watches.active).toBe(0);
    warm();
    await act(() => root.render(<Reader />));
    expect(watches.active).toBe(0);
    expect(cache).toBeNull();
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
