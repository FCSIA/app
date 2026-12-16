// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { ScheduleWorkspaceProvider, useScheduleWorkspace } from "./ScheduleWorkspaceProvider";

const query = vi.hoisted(() => ({ dashboard: undefined as unknown, mutate: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", () => ({ useCurrentUser: () => ({ roles: ["STUDENT"] }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/convex-react", async () => {
  const { getFunctionName } = await import("convex/server");
  return {
    useConvexAuth: () => ({ isAuthenticated: true }),
    useQuery: (reference: Parameters<typeof getFunctionName>[0]) =>
      getFunctionName(reference) === "schedule/dashboard:get" ? query.dashboard : undefined,
    useMutation: () => query.mutate,
  };
});

test("changing the date keeps unsaved classes and visibility", async () => {
  const saved = { id: "schedule-id", entries: [], isPublic: false, lunchPeriod: "PERIOD_5" };
  query.dashboard = { mySchedule: saved };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  let workspace: ReturnType<typeof useScheduleWorkspace>;

  function Reader() {
    workspace = useScheduleWorkspace();
    return <p>{workspace.scheduleEntries[0]?.className}</p>;
  }

  try {
    await act(() => root.render(<ScheduleWorkspaceProvider><Reader /></ScheduleWorkspaceProvider>));
    await act(() => {
      workspace.updateScheduleEntry("MONDAY", 1, { className: "Physics" });
      workspace.setIsPublic(true);
    });

    // A different dashboard query returns a new copy of the saved schedule.
    query.dashboard = { mySchedule: { ...saved, entries: [] } };
    await act(() => workspace.setSelectedDateKey("2026-11-30"));
    expect(workspace!.selectedDateKey).toBe("2026-11-30");
    expect(container.textContent).toBe("Physics");
    expect(workspace!.isPublic).toBe(true);
    expect(workspace!.isScheduleDirty).toBe(true);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

test("a divergent revision needs a choice, and an in-flight edit survives the save echo", async () => {
  const saved = { id: "one", revision: "v1", entries: [], isPublic: false, lunchPeriod: "PERIOD_5" };
  query.dashboard = { mySchedule: saved };
  const request = Promise.withResolvers<unknown>();
  query.mutate.mockReturnValueOnce(request.promise);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  let workspace: ReturnType<typeof useScheduleWorkspace>;
  function Reader() {
    workspace = useScheduleWorkspace();
    return null;
  }
  try {
    await act(() => root.render(<ScheduleWorkspaceProvider><Reader /></ScheduleWorkspaceProvider>));
    await act(() => {
      workspace.updateScheduleEntry("MONDAY", 1, { className: "Physics" });
      workspace.setIsPublic(true);
    });
    const other = { ...saved, revision: "v2", lunchPeriod: "PERIOD_4" };
    query.dashboard = { mySchedule: other };
    await act(() => workspace.setSelectedDateKey("2026-11-30"));
    expect(workspace!.hasScheduleConflict).toBe(true);
    expect(workspace!.isPublic).toBe(true);
    expect(workspace!.scheduleEntries[0].className).toBe("Physics");
    await act(() => workspace.handleSaveSchedule());
    expect(query.mutate).not.toHaveBeenCalled();
    await act(() => workspace.resolveScheduleConflict("draft"));
    await act(() => {
      workspace.handleSaveSchedule();
      workspace.handleSaveSchedule();
    });
    expect(query.mutate).toHaveBeenCalledTimes(1);
    expect(query.mutate).toHaveBeenCalledWith(expect.objectContaining({ expectedRevision: "v2" }));
    const committed = { ...saved, revision: "v3", isPublic: true, entries: workspace!.scheduleEntries };
    query.dashboard = { mySchedule: committed };
    await act(() => workspace.updateScheduleEntry("MONDAY", 1, { className: "Biology" }));
    await act(async () => { request.resolve(committed); await request.promise; });
    expect(workspace!.scheduleEntries[0].className).toBe("Biology");
    expect(workspace!.hasScheduleConflict).toBe(false);
    expect(workspace!.isScheduleDirty).toBe(true);
    query.dashboard = { mySchedule: { ...other, revision: "v4" } };
    await act(() => workspace.setSelectedDateKey("2026-12-01"));
    await act(() => workspace.resolveScheduleConflict("saved"));
    expect(workspace!.scheduleEntries).toEqual([]);
    expect(workspace!.isScheduleDirty).toBe(false);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
