import { describe, expect, it } from "vitest";
import { normalizeHref, resolveAppHref } from "./deep-link-route";

describe("mobile notification routes", () => {
  it("opens schedule friend requests in the Calendar friends view", () => {
    expect(resolveAppHref("/schedule?tab=friends")).toBe("/calendar?view=friends");
  });

  it("maps web-only destinations to their native equivalents", () => {
    expect(resolveAppHref("/clubs/club-1/people")).toBe("/clubs/club-1/people");
    expect(resolveAppHref("/clubs/club-1/channels/ch-1?view=whiteboard")).toBe("/clubs/club-1/channels/ch-1/whiteboards");
    expect(resolveAppHref("/clubs/club-1/channels/ch-1?view=whiteboard&board=b-1")).toBe(
      "/clubs/club-1/channels/ch-1/whiteboards/b-1",
    );
    expect(resolveAppHref("/clubs/club-1/volunteering")).toBe("/clubs/club-1/volunteering");
  });

  it("opens canonical and legacy moderation notifications in the native Reports screen", () => {
    expect(resolveAppHref("/admin/moderation")).toBe("/admin/moderation");
    expect(resolveAppHref("/admin?tab=moderation")).toBe("/admin/moderation");
    expect(resolveAppHref("/route-finder?to=116&toFloor=1")).toBe("/route-finder?to=116&toFloor=1");
    expect(resolveAppHref("/report")).toBe("/feedback");
    expect(resolveAppHref("/admin?tab=reports")).toBe("/admin/moderation");
    expect(resolveAppHref("/admin/feedback/report-1")).toBe("/admin/feedback/report-1");
    expect(resolveAppHref("/admin/audit?audit_workshop=w1")).toBe("/admin/audit?audit_workshop=w1");
    expect(resolveAppHref("/admin/users?user=u1")).toBe("/admin/users?user=u1");
    expect(resolveAppHref("/admin/somewhere-else")).toBe("/admin");
  });

  it("preserves supported detail routes", () => {
    expect(resolveAppHref("https://app.example.org/announcements/announcement-1"))
      .toBe("/announcements/announcement-1");
    expect(resolveAppHref("/clubs/club-1/channels/general?thread=message-1"))
      .toBe("/clubs/club-1/channels/general");
  });

  it("normalizes relative paths and safely falls back", () => {
    expect(normalizeHref("events/event-1")).toBe("/events/event-1");
    expect(resolveAppHref("/web-only-page")).toBe("/dashboard");
  });
});
