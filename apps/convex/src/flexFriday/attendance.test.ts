/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { insertUser } from "../../test/fixtures";
import { schoolYearRange } from "../../../shared/school-time";
import { api, internal } from "../_generated/api";
import schema from "../schema";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");

test("marks and corrections index the workshop Friday, independent of when staff mark it", async () => {
  const t = convexTest(schema, modules);
  const date = Date.UTC(2023, 8, 8, 12);
  const { teacher, studentId, workshopId, sessionId } = await t.run(async (ctx) => {
    const teacher = await insertUser(ctx, { uniqueId: "teacher", roles: ["TEACHER"] });
    const studentId = await insertUser(ctx, { uniqueId: "student" });
    const flexFridayId = await ctx.db.insert("flexFridays", {
      date, type: "ALL_STUDENT", isSchoolDay: true, createdAt: 1,
    });
    const sessionId = await ctx.db.insert("flexSessions", {
      flexFridayId, title: "Morning", startTime: "09:00", endTime: "10:00",
      sessionType: "STUDENT_CHOICE", createdAt: 1, updatedAt: 1,
    });
    const workshopId = await ctx.db.insert("flexWorkshops", {
      teacherId: teacher, title: "Workshop", targetGrades: [], targetMajorPathways: [],
      targetMinorPathways: [], createdAt: 1, updatedAt: 1,
    });
    await ctx.db.insert("flexWorkshopSessions", { workshopId, sessionId, createdAt: 1 });
    await ctx.db.insert("flexRegistrations", { workshopId, studentId, createdAt: 1 });
    return { teacher, studentId, workshopId, sessionId };
  });
  const staff = t.withIdentity({ subject: teacher });
  const student = t.withIdentity({ subject: studentId });
  const target = { studentId, workshopId };
  const attendance = api.flexFriday.attendance;
  const id = await staff.mutation(attendance.markAttendance, { ...target, status: "ABSENT" });
  expect(await t.run(ctx => ctx.db.get(id))).toMatchObject({ fridayDate: date, status: "ABSENT" });

  await t.run(async (ctx) => {
    await ctx.db.patch(id, { fridayDate: undefined });
    const otherFriday = await ctx.db.insert("flexFridays", {
      date: Date.UTC(2024, 8, 6), type: "ALL_STUDENT", isSchoolDay: true, createdAt: 1,
    });
    await ctx.db.patch(sessionId, { flexFridayId: otherFriday });
  });
  expect(await staff.mutation(attendance.markAttendance, { ...target, status: "PRESENT" })).toBe(id);
  expect(await t.run(ctx => ctx.db.get(id))).toMatchObject({ fridayDate: date, status: "PRESENT" });
  const credits = (schoolYearStart: number) =>
    student.query(api.flexFriday.credits.getMyCredits, { schoolYearStart });
  const original = await credits(2023);
  expect(original?.earned).toBe(1);
  expect(original?.attendances[0]).not.toHaveProperty("fridayDate");
  expect((await credits(2024))?.earned).toBe(0);
  await staff.mutation(attendance.clearAttendance, target);
  expect((await credits(2023))?.earned).toBe(0);
});

test("mixed legacy and indexed rows keep both inclusive school-year boundaries without counting orphans", async () => {
  const t = convexTest(schema, modules);
  const { start, end } = schoolYearRange(2026);
  const studentId = await t.run(async (ctx) => {
    const studentId = await insertUser(ctx, { uniqueId: "student" });
    const workshopId = await ctx.db.insert("flexWorkshops", {
      title: "Workshop", targetGrades: [], targetMajorPathways: [], targetMinorPathways: [],
      createdAt: 1, updatedAt: 1,
    });
    for (const date of [start - 1, start, start + 1, end, end + 1]) {
      const flexFridayId = await ctx.db.insert("flexFridays", {
        date, type: "ALL_STUDENT", isSchoolDay: true, createdAt: 1,
      });
      await ctx.db.insert("flexAttendances", {
        workshopId, flexFridayId, studentId, status: "PRESENT", markedById: studentId, markedAt: 1,
        updatedAt: 1, fridayDate: date < start || date === end ? undefined : date,
      });
      if (date === start + 1) await ctx.db.delete(flexFridayId);
    }
    return studentId;
  });
  const student = t.withIdentity({ subject: studentId });
  const credits = () => student.query(api.flexFriday.credits.getMyCredits, { schoolYearStart: 2026 });
  for (let run = 0; run <= 2; run++) {
    if (run) await t.mutation(internal.flexFriday.migrations.backfillAttendanceFridayDates, {
      cursor: null, oneBatchOnly: true, dryRun: false,
    });
    const result = await credits();
    expect(result?.earned).toBe(2);
    expect(result?.attendances.map(({ flexFriday }) => flexFriday.date).sort()).toEqual([start, end]);
  }
});
