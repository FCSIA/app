// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import CoursesPage from "./courses/page";
import NotificationsPage from "./notifications/page";

const page = vi.hoisted(() => ({ results: [] as unknown[], status: "CanLoadMore", loadMore: vi.fn() }));
vi.mock("@/lib/convex-react", () => ({
  usePaginatedQuery: () => page,
  useQuery: () => undefined,
  useMutation: () => vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useCurrentUser: () => null }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
}));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/layout/page-frame", () => ({
  PageFrame: ({ children }: { children: ReactNode }) => children,
  Panel: ({ children }: { children: ReactNode }) => children,
  HeroBand: () => null,
  HeroStat: () => null,
}));
vi.mock("@/components/ui/select", () => ({
  Select: () => null, SelectTrigger: () => null, SelectItem: () => null, SelectContent: () => null,
}));
vi.mock("@/components/notifications/notification-settings-panel", () => ({ NotificationSettingsPanel: () => null }));
vi.mock("@/lib/elevated", () => ({ Elevated: ({ children }: { children: ReactNode }) => children }));

test.each(["courses", "notifications"])("%s can load through a page with no matches", async (kind) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const render = () => act(() => root.render(kind === "courses" ? <CoursesPage /> : <NotificationsPage />));
  const more = () => [...container.querySelectorAll("button")].find(b => b.textContent?.includes("Load more"));
  page.status = "CanLoadMore";
  page.loadMore.mockClear();
  page.results = kind === "courses" ? [] : Array.from({length: 50}, (_, i) => ({
    id: String(i), category: "EVENT", title: "Meeting", isRead: true, createdAt: 1,
  }));
  try {
    await render();
    if (kind === "notifications") {
      const input = container.querySelector("input")!;
      await act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Robotics");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(container.textContent).toContain("0 of 50 loaded");
      expect(container.textContent).not.toContain("Meeting");
    }
    expect(more()?.disabled).toBe(false);
    await act(() => more()!.click());
    expect(page.loadMore).toHaveBeenCalledWith(kind === "courses" ? 40 : 50);
    page.status = "Exhausted";
    page.results = kind === "courses"
      ? [{ id: "41", title: "Robotics", slug: "robotics", department: "Engineering", courseNumbers: [] }]
      : [...page.results, { id: "51", category: "EVENT", title: "Robotics", isRead: true, createdAt: 2 }];
    await render();
    expect(container.textContent).toContain("Robotics");
    expect(more()).toBeUndefined();
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
