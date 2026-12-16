/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { FunctionReturnType } from "convex/server";
import { expect, test, vi } from "vitest";
import { summarizeWrappedStatus, WRAPPED_SCHEMA_VERSION } from "../../../shared/wrapped-status";
import { insertUser } from "../../test/fixtures";
import { api, internal } from "../_generated/api";
import schema from "../schema";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");
const schoolYear = 2026;
const { snapshotStatus, snapshotStatusPage } = api.wrapped.snapshots;

test("replacing an eligible student leaves a missing snapshot even when a former student has one", async () => {
  const t = convexTest(schema, modules);
  const [staff, former, stale, current] = await t.run(async (ctx) => [
    await insertUser(ctx, { uniqueId: "admin", roles: ["ADMIN"] }),
    await insertUser(ctx, { uniqueId: "former" }),
    await insertUser(ctx, { uniqueId: "stale" }),
    await insertUser(ctx, { uniqueId: "current" }),
  ]);
  await t.mutation(internal.wrapped.snapshots.runSnapshotBatch, {
    schoolYear, refresh: false, userIds: [former, stale, current],
  });
  const missing = await t.run(async (ctx) => {
    const snapshots = await ctx.db.query("wrappedSnapshots").collect();
    for (const snapshot of snapshots) {
      await ctx.db.patch(snapshot._id, {
        generatedAt: snapshot.userId === former ? 2_000 : 1_000,
        schemaVersion: snapshot.userId === stale ? WRAPPED_SCHEMA_VERSION - 1 : WRAPPED_SCHEMA_VERSION,
      });
    }
    await ctx.db.patch(former, { isActive: false });
    return insertUser(ctx, { uniqueId: "missing" });
  });

  const staffSession = t.withIdentity({ subject: staff });
  const students: FunctionReturnType<typeof snapshotStatusPage>["page"] = [];
  let cursor: string | null = null;
  for (;;) {
    const page: FunctionReturnType<typeof snapshotStatusPage> = await staffSession.query(snapshotStatusPage, {
      schoolYear, paginationOpts: { cursor, numItems: 1 },
    });
    students.push(...page.page);
    if (page.isDone) break;
    cursor = page.continueCursor;
  }
  expect(students.map(({ studentId, state }) => [studentId, state])).toEqual([
    [current, "current"], [missing, "missing"], [stale, "stale"],
  ]);
  const expected = {
    schoolYear,
    schemaVersion: WRAPPED_SCHEMA_VERSION,
    eligibleUsers: 3,
    generated: 1,
    stale: 1,
    missing: 2,
    latestGeneratedAt: new Date(1_000).toISOString(),
  };
  expect(summarizeWrappedStatus(schoolYear, students)).toEqual(expected);
  expect(await staffSession.query(snapshotStatus, { schoolYear })).toEqual(expected);
  const studentSession = t.withIdentity({ subject: missing });
  expect(await studentSession.query(snapshotStatusPage, {
    schoolYear, paginationOpts: { cursor: null, numItems: 1 },
  })).toMatchObject({ page: [], isDone: true });
  expect(await studentSession.query(snapshotStatus, { schoolYear })).toMatchObject({ eligibleUsers: 0 });
});
