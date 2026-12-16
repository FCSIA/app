// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { test, vi, expect } from "vitest";
import { clearOfflineCache, useOfflineValue } from "./offline-cache";

const state = vi.hoisted(() => ({
  viewer: "one", online: true, storage: new Map<string, string>(),
  read: vi.fn<(key: string) => Promise<string | null>>(),
}));
vi.mock("./auth", () => ({
  useLiveCurrentUser: () => state.viewer ? { _id: state.viewer } : null,
}));
vi.mock("./convex-react", () => ({
  useConvexConnectionState: () => ({ isWebSocketConnected: state.online }),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: state.read,
    setItem: async (k: string, v: string) => state.storage.set(k, v),
    removeItem: async (k: string) => state.storage.delete(k),
    getAllKeys: async () => [...state.storage.keys()],
    multiRemove: async (keys: string[]) => keys.forEach(key => state.storage.delete(key)),
  },
}));
vi.mock("@react-native-community/netinfo", () => ({
  default: { addEventListener: () => () => {} },
}));

test("snapshots require a verified viewer, offline connection and current school date", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-17T04:59:59Z"));
  state.read.mockImplementation(async key => state.storage.get(key) ?? null);
  const out = document.createElement("div");
  const root = createRoot(out);
  function View({ live }: { live?: string | null }) {
    const result = useOfflineValue("schedule", live);
    return createElement("span", null, JSON.stringify(result));
  }
  async function render(live?: string | null) {
    await act(() => root.render(createElement(View, {live})));
    return JSON.parse(out.textContent!);
  }
  try {
    await render("first");
    expect((await render()).value).toBeUndefined();
    state.online = false;
    expect(await render()).toMatchObject({ value: "first", isStale: true });
    state.viewer = "two";
    expect((await render()).value).toBeUndefined();
    const delayed = Promise.withResolvers<string | null>();
    state.read.mockReturnValueOnce(delayed.promise);
    state.viewer = "one";
    await render();
    state.viewer = "";
    await render();
    await act(() => delayed.resolve([...state.storage.values()][0]));
    expect(JSON.parse(out.textContent!).value).toBeUndefined();
    state.viewer = "one";
    expect((await render()).value).toBe("first");
    await act(() => vi.advanceTimersByTime(1001));
    expect(JSON.parse(out.textContent!).value).toBeUndefined();
    state.online = true;
    await render("second");
    state.online = false;
    expect((await render()).value).toBe("second");
    expect((await render(null)).value).toBeNull();
    expect((await render()).value).toBeUndefined();
    state.storage.set("ia_user", "legacy");
    state.storage.set("ia_offline_schedule", "legacy");
    state.storage.set("theme", "light");
    await clearOfflineCache();
    expect([...state.storage.keys()]).toEqual(["theme"]);
  } finally {
    await act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
