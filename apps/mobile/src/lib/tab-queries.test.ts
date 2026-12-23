import { getFunctionName } from "convex/server";
import { describe, expect, test } from "vitest";
import { prewarmEntries } from "./tab-queries";
import { keepAliveKey } from "./convex-react";

const student = { roles: ["STUDENT"] };
const teacher = { roles: ["TEACHER"] };
const admin = { roles: ["ADMIN"] };
const adminStudent = { roles: ["ADMIN", "STUDENT"] };

const keys = (entries: Array<{ query: never; args?: unknown }>) =>
  entries.map((entry) => keepAliveKey(entry.query, entry.args as never)).sort();

const noon = new Date(2026, 10, 4, 12, 0);

describe("tab prewarm", () => {
  test("each persona's Home warms its own widgets' queries", () => {
    const names = (user: { roles: string[] }) =>
      prewarmEntries("dashboard", user, noon).map((entry) => getFunctionName(entry.query)).sort();
    const shared = [
      "announcements/feed:list",
      "announcements/feed:listPinned",
      "clubs/management:getMyClubs",
      "dashboard/needsYou:list",
      "events/calendar:list",
      "flexFriday/fridays:list",
      "notifications/inbox:list",
      "schedule/dashboard:getDay",
    ];
    expect(names(student)).toEqual(
      [...shared, "flexFriday/credits:getMyCredits", "flexFriday/registration:getMyAssignments", "flexFriday/registration:getMyRegistrations"].sort(),
    );
    expect(names(teacher)).toEqual(shared);
  });

  test("a prewarm later the same day is the same subscription", () => {
    const later = new Date(2026, 10, 4, 15, 30);
    expect(keys(prewarmEntries("dashboard", student, later) as never)).toEqual(
      keys(prewarmEntries("dashboard", student, noon) as never),
    );
  });

  test("the calendar follows the screen's student check, not the Home persona", () => {
    const names = (user: { roles: string[] }) =>
      prewarmEntries("calendar", user, noon).map((entry) => getFunctionName(entry.query));
    expect(names(adminStudent)).toContain("schedule/dashboard:get");
    expect(names(admin)).toContain("events/calendar:listPendingInvites");
    expect(names(admin)).not.toContain("schedule/dashboard:get");
  });
});
