/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { insertUser } from "../../test/fixtures";
import { internal } from "../_generated/api";
import schema from "../schema";
import { userRoster } from "./_roster";

const modules = import.meta.glob("/src/**/*.*s");

test("roster hydration reads only the selected year after indexing four years of attendance", async () => {
  const t = convexTest({ schema, modules, transactionLimits: true });
  const target = 2026;
  const studentCount = 50;
  const fridaysPerYear = 12;
  await t.run(async (ctx) => {
    const staff = await insertUser(ctx, { uniqueId: "staff", roles: ["TEACHER"] });
    const workshopId = await ctx.db.insert("flexWorkshops", {
      title: "Fixture Workshop", targetGrades: [], targetMajorPathways: [], targetMinorPathways: [],
      createdAt: 1, updatedAt: 1,
    });
    const students = [];
    for (let i = 0; i < studentCount; i++) {
      students.push(await insertUser(ctx, { uniqueId: `student-${i}` }));
    }
    for (let year = 2023; year <= target; year++) {
      for (let week = 0; week < fridaysPerYear; week++) {
        const date = new Date(Date.UTC(year, 8, 1, 12));
        date.setUTCDate(date.getUTCDate() + (5 - date.getUTCDay() + 7) % 7 + week * 7);
        const flexFridayId = await ctx.db.insert("flexFridays", {
          date: date.getTime(), type: "ALL_STUDENT", isSchoolDay: true, createdAt: 1,
        });
        for (const studentId of students) {
          await ctx.db.insert("flexAttendances", {
            workshopId, flexFridayId, studentId, status: "PRESENT", markedById: staff, markedAt: 1, updatedAt: 1,
          });
        }
      }
    }
  });

  const measure = () => t.run(async (ctx) => {
    const students = await ctx.db.query("users")
      .withIndex("by_isStudent_and_lastName_and_firstName", q => q.eq("isStudent", true))
      .take(studentCount);
    const roster = userRoster(ctx, target);
    const before = await ctx.meta.getTransactionMetrics();
    const rows = await Promise.all(students.map(roster.serialize));
    const after = await ctx.meta.getTransactionMetrics();
    return {
      credits: rows.map(row => row.roster?.flex?.earned),
      documents: after.documentsRead.used - before.documentsRead.used,
    };
  });

  const expected = Array(studentCount).fill(fridaysPerYear);
  const yearReads = studentCount * fridaysPerYear + fridaysPerYear;
  expect(await measure()).toEqual({ credits: expected, documents: 4 * yearReads });

  const migrate = internal.flexFriday.migrations.backfillAttendanceFridayDates;
  const runBatch = (cursor: string | null) =>
    t.mutation(migrate, { oneBatchOnly: true, cursor, dryRun: false });
  let batch = await runBatch(null);
  expect((await measure()).credits).toEqual(expected);
  while (!batch.isDone) batch = await runBatch(batch.continueCursor);

  // 600 attendance rows and the 12 Fridays shared by those students.
  expect(await measure()).toEqual({ credits: expected, documents: yearReads });
  await runBatch(null);
  expect(await measure()).toEqual({ credits: expected, documents: yearReads });
});
