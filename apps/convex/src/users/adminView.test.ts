/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";
import { insertUser } from "../../test/fixtures";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");
const admin = api.users.admin;

async function fixture() {
  const t = convexTest(schema, modules);
  const [actor, second] = await t.run(async (ctx) => [
    await insertUser(ctx, { uniqueId: "admin-first", roles: ["SUPER_ADMIN"] }),
    await insertUser(ctx, { uniqueId: "admin-second", roles: ["SUPER_ADMIN"] }),
  ]);
  return { t, actor, first: t.withIdentity({ subject: actor }), second: t.withIdentity({ subject: second }) };
}

test("role grants compose and replacement refuses a stale base", async () => {
  const { t, actor, first, second } = await fixture();
  const userId = await t.run((ctx) => insertUser(ctx, { uniqueId: "teacher", roles: ["TEACHER"] }));
  await first.mutation(admin.changeRole, { userId, role: "SPONSOR", enabled: true });
  await second.mutation(admin.changeRole, { userId, role: "SUPPORT_STAFF", enabled: true });
  await expect(first.mutation(admin.assignRoles, {
    userId, roles: ["TEACHER", "ADMIN"], expectedRoles: ["TEACHER"],
  })).rejects.toThrow(/Roles changed/);
  const updated = await second.mutation(admin.assignRoles, {
    userId,
    roles: ["TEACHER", "SUPPORT_STAFF"],
    expectedRoles: ["SUPPORT_STAFF", "TEACHER", "SPONSOR"],
  });
  expect(updated.roles).toEqual(["TEACHER", "SUPPORT_STAFF"]);
  await expect(second.mutation(admin.changeRole, {
    userId: actor, role: "TEACHER", enabled: true,
  })).rejects.toThrow(/equal or greater/);
});

test("active filtering keeps the same bare text and email matching semantics", async () => {
  const { t, first } = await fixture();
  const userId = await t.run((ctx) => insertUser(ctx, {
    uniqueId: "test123", email: "xylophone@example.org", firstName: "Preferred",
  }));
  const paginationOpts = { cursor: null, numItems: 30 };
  const simple = await first.query(admin.list, { search: "ferred xylo", paginationOpts });
  const structured = await first.query(admin.list, {
    paginationOpts,
    roster: { schoolYear: 2026, filters: { status: ["active"] }, search: "ferred xylo" },
  });
  expect(simple.page.map((user) => user._id)).toEqual([userId]);
  expect(structured.page.map((user) => user._id)).toEqual([userId]);
  const student = t.withIdentity({ subject: userId });
  expect((await student.query(admin.list, { search: "xylo", paginationOpts })).page).toEqual([]);
});

test("bulk deletion rejects 31 selected accounts before writing", async () => {
  const { t, first } = await fixture();
  const userIds = await t.run((ctx) => Promise.all(
    Array.from({ length: 31 }, (_, index) => insertUser(ctx, { uniqueId: `student-${index}` })),
  ));
  await expect(first.mutation(admin.deleteUsers, { userIds })).rejects.toThrow(/at most 30/);
  expect(await t.run((ctx) => ctx.db.get(userIds[0]))).not.toBeNull();
});

test("one-shot staff pickers retain sponsor capacity and search past the roster scan budget", async () => {
  const { t, first } = await fixture();
  await t.run(async ctx => {
    for (let i = 0; i < 401; i++) {
      await insertUser(ctx, { uniqueId: "t" + i, roles: ["TEACHER"], lastName: "Alpha" });
    }
  });
  const id = await t.run(ctx => insertUser(ctx, { uniqueId: "last", lastName: "Zulu" }));
  const staff = await first.query(admin.list, {
    roleGroup: "teachers", paginationOpts: { numItems: 250, cursor: null },
  });
  expect(staff.page).toHaveLength(250);
  const args = { search: "Zulu", limit: 8 };
  const actors = await first.query(api.audit.events.suggestActors, args);
  expect(actors.map(person => person._id)).toEqual([id]);
  expect(actors[0]).not.toHaveProperty("email");
  expect(await t.withIdentity({ subject: id }).query(api.audit.events.suggestActors, args)).toEqual([]);
});
