import { describe, expect, it } from "vitest";
import { normalizeSidebarLayout } from "./sidebar-layout";

describe("sidebar layout", () => {
  it("preserves the chosen order without unavailable, duplicate or newly available routes", () => {
    expect(normalizeSidebarLayout(["/admin", "/events", "/events", "/clubs"], ["/clubs", "/events"]))
      .toEqual(["/events", "/clubs"]);
    expect(normalizeSidebarLayout(["/events"], ["/events", "/wrapped"])).toEqual(["/events"]);
  });
  it("distinguishes defaults from an intentionally empty primary list", () => {
    expect(normalizeSidebarLayout(undefined, ["/clubs", "/events"])).toEqual(["/clubs", "/events"]);
    expect(normalizeSidebarLayout([], ["/clubs", "/events"])).toEqual([]);
  });
});
