// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { ScheduleWorkspaceProvider, useScheduleWorkspace } from "./ScheduleWorkspaceProvider";

const query = vi.hoisted(() => ({ dashboard: undefined as unknown }));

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
    useMutation: () => vi.fn(),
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
