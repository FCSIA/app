/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { readStudentRoster } from "../../../shared/student-roster-export";
import { insertUser } from "../../test/fixtures";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");
const exportPage = api.users.admin.exportStudentsPage;

test("roster export fixes the initial account cutoff and rechecks the viewer on every page", async () => {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => ({
    first: await insertUser(ctx, { uniqueId: "first", lastName: "Zulu" }),
    admin: await insertUser(ctx, { uniqueId: "admin", roles: ["SUPER_ADMIN"] }),
    replacement: await insertUser(ctx, { uniqueId: "other", roles: ["SUPER_ADMIN"] }),
    second: await insertUser(ctx, { uniqueId: "second", lastName: "Brown" }),
    removed: await insertUser(ctx, { uniqueId: "removed" }),
  }));
  const admin = t.withIdentity({ subject: ids.admin });
  const firstPage = await admin.query(exportPage, { paginationOpts: { cursor: null, numItems: 1 } });
  expect(firstPage.page.map((student) => student.uniqueId)).toEqual(["first"]);
  expect(firstPage.isDone).toBe(false);

  await t.run(async (ctx) => {
    await ctx.db.patch(ids.second, { lastName: "Adams" });
    await ctx.db.delete(ids.removed);
    await insertUser(ctx, { uniqueId: "new" });
  });
  const continuation = {
    paginationOpts: { cursor: firstPage.continueCursor, numItems: 3 },
    snapshot: firstPage.snapshot,
  };
  const complete = await admin.query(exportPage, continuation);
  expect(complete.isDone).toBe(true);
  expect(complete.snapshot).toEqual(firstPage.snapshot);
  expect(complete.page.map(({ uniqueId, lastName }) => [uniqueId, lastName])).toEqual([["second", "Adams"]]);
  await expect(t.withIdentity({ subject: ids.replacement }).query(exportPage, continuation))
    .rejects.toThrow(/export session changed/);
  await expect(t.withIdentity({ subject: ids.first }).query(exportPage, continuation))
    .rejects.toThrow(/Forbidden/);
});

test("roster reader follows empty pages and collects more than 5,000 rows before sorting", async () => {
  const total = 5_001;
  const snapshot = { through: 100, viewerId: "viewer" as Id<"users"> };
  const students = await readStudentRoster(async (args) => {
    if (args.paginationOpts.cursor === null) {
      return { page: [], snapshot, isDone: false, continueCursor: "0" };
    }
    expect(args.snapshot).toEqual(snapshot);
    const start = Number(args.paginationOpts.cursor);
    const end = Math.min(start + args.paginationOpts.numItems, total);
    return {
      snapshot,
      isDone: end >= total,
      continueCursor: String(end),
      page: Array.from({ length: end - start }, (_, i) => ({
        firstName: "",
        lastName: String(total - start - i).padStart(4, "0"),
        uniqueId: String(start + i),
        email: "",
        gradeLevel: null,
        major: null,
        minor: null,
      })),
    };
  });
  expect(students).toHaveLength(total);
  expect(students[0]?.uniqueId).toBe("5000");
  expect(students.at(-1)?.uniqueId).toBe("0");
});

test("roster reader rejects stalled cursors and changed cutoffs", async () => {
  const snapshot = { through: 100, viewerId: "viewer" as Id<"users"> };
  const page = { page: [], snapshot, isDone: false, continueCursor: "next" };
  await expect(readStudentRoster(async () => page)).rejects.toThrow(/before all pages/);
  await expect(readStudentRoster(async ({ paginationOpts }) => paginationOpts.cursor
    ? { ...page, snapshot: { ...snapshot, through: 101 }, isDone: true }
    : page)).rejects.toThrow(/export changed/);
  await expect(readStudentRoster(async () => ({ ...page, pageStatus: "SplitRequired" })))
    .rejects.toThrow(/incomplete page/);
});

test("abandoning an export discards the result of its in-flight page", async () => {
  const request = new AbortController();
  const snapshot = { through: 100, viewerId: "viewer" as Id<"users"> };
  await expect(readStudentRoster(async () => {
    request.abort();
    return { page: [], snapshot, isDone: true, continueCursor: "" };
  }, request.signal)).rejects.toThrow(/export was canceled/);
});
