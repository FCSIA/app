/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { currentUserFromIdentity } from "../../test/auth";
vi.mock("../../lib/currentUser", async (original) => currentUserFromIdentity(await original()));
import { insertUser } from "../../test/fixtures";
import { api } from "../_generated/api";
import schema from "../schema";

const modules = import.meta.glob("/src/**/*.*s");

test("finds the nearest resolved school day across weekends, breaks and overrides", async () => {
  const t = convexTest(schema, modules);
  const userId = await t.run(async (ctx) => {
    const user = await insertUser(ctx, { uniqueId: "calendar" });
    const template = await ctx.db.insert("schoolDayTemplates", { name: "Regular", kind: "REGULAR", createdById: user, createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("schoolDayTemplateBlocks", { templateId: template, position: 0, label: "Class", periodNumber: 1, startTime: "09:00", endTime: "10:00", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("schoolScheduleSettings", { key: "default", regularTemplateId: template, academicYearStartDateKey: "2026-01-01", academicYearEndDateKey: "2026-12-31", updatedById: user, updatedAt: 1 });
    for (const dateKey of ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05"]) {
      await ctx.db.insert("schoolDayDateOverrides", { dateKey, name: "Break", kind: "NO_SCHOOL", createdById: user, createdAt: 1, updatedAt: 1 });
    }
    await ctx.db.insert("schoolDayDateOverrides", { dateKey: "2026-03-06", name: "Special", mode: "LINKED", sourceTemplateId: template, createdById: user, createdAt: 1, updatedAt: 1 });
    return user;
  });
  expect(await t.query(api.schedule.dashboard.nearestSchoolDay, { dateKey: "2026-03-06", direction: 1 })).toBeNull();
  const client = t.withIdentity({ subject: userId });
  const find = (dateKey: string, direction: -1 | 1) => client.query(api.schedule.dashboard.nearestSchoolDay, { dateKey, direction });
  expect(await find("2026-02-27", 1)).toBe("2026-03-06");
  expect(await find("2026-03-08", -1)).toBe("2026-03-06");
  expect(await find("2026-03-06", 1)).toBe("2026-03-09");
  expect(await find("2026-12-31", 1)).toBeNull();
});
