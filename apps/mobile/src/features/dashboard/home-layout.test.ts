import { describe, expect, test } from "vitest";
import { normalizeDashboardLayout } from "~/apps/shared/dashboard-layout";
import { DEFAULT_HOME_WIDGETS, HOME_WIDGETS, mergeHomeLayout, moveHomeWidget, resolveHomeLayout } from "./home-layout";

describe("Home's sections", () => {
  test("use names the server keeps when it saves them", () => {
    expect(normalizeDashboardLayout(HOME_WIDGETS)).toEqual([...HOME_WIDGETS]);
  });

  test("follow the saved order and skip what the phone does not have", () => {
    expect(resolveHomeLayout(["welcome", "calendar", "my-clubs", "calendar"])).toEqual(["calendar", "my-clubs"]);
  });

  test("fall back to the usual ones", () => {
    expect(resolveHomeLayout()).toEqual(DEFAULT_HOME_WIDGETS);
    expect(resolveHomeLayout(["welcome", "unknown"])).toEqual(DEFAULT_HOME_WIDGETS);
  });

  test("saving on the phone keeps the website's own sections and notes", () => {
    expect(mergeHomeLayout(["calendar"], ["welcome", "my-clubs", "snake"])).toEqual(["welcome", "snake", "calendar"]);
  });

  test("move without changing the saved layout", () => {
    const layout = ["my-clubs", "calendar", "fun-fact"] as const;
    expect(moveHomeWidget(layout, 2, 1)).toEqual(["my-clubs", "fun-fact", "calendar"]);
    expect(layout).toEqual(["my-clubs", "calendar", "fun-fact"]);
  });
});
