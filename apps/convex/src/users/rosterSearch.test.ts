/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import schema from "../schema";
import { insertUser, userRow } from "../../test/fixtures";
import { writeUserNames } from "./_lib";
import { rosterSearchToken } from "./_rosterSearch";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");

test("a partial backfill keeps legacy matches and a rerun creates no duplicate search rows", async () => {
  const t = convexTest({ schema, modules, transactionLimits: true });
  const { staff, legacy } = await t.run(async (ctx) => {
    const staff = await insertUser(ctx, { uniqueId: "admin", roles: ["SUPER_ADMIN"] });
    for (let i = 0; i < 51; i++) {
      await ctx.db.insert("users", userRow({ uniqueId: `baker${i}` }));
    }
    const legacy = await ctx.db.insert("users", userRow({
      uniqueId: "legacy", firstName: "May", lastName: "O’Neill", email: "may+work@example.org",
    }));
    return { staff, legacy };
  });
  const viewer = t.withIdentity({ subject: staff });
  const search = async (text: string) => {
    const result = await viewer.query(api.users.admin.list, {
      search: text, paginationOpts: { cursor: null, numItems: 30 },
    });
    return result.page.map(user => user._id);
  };
  const batch = (cursor: string | null) => t.mutation(internal.users.migrations.backfillRosterSearch, {
    oneBatchOnly: true, cursor, dryRun: false,
  });
  expect(await search("y+work@")).toEqual([legacy]);
  for (let pass = 0; pass < 2; pass++) {
    let result = await batch(null);
    expect(result.isDone).toBe(false);
    if (pass === 0) expect((await t.run(ctx => ctx.db.get(legacy)))?.rosterSearchId).toBeUndefined();
    expect(await search("y+work@")).toEqual([legacy]);
    while (!result.isDone) result = await batch(result.continueCursor);
    expect(await search("o’neill")).toEqual([legacy]);
    expect(await t.run(ctx => ctx.db.query("rosterSearch").take(54))).toHaveLength(53);
  }

  const projection = await t.run(async (ctx) => {
    const user = (await ctx.db.get(legacy))!;
    await writeUserNames(ctx, user, { lastName: "Złoty" });
    return user.rosterSearchId!;
  });
  expect(await search("o’neill")).toEqual([]);
  expect(await search("ZŁOTY")).toEqual([legacy]);
  expect(await search("work@e")).toEqual([legacy]);
  const row = await t.run(ctx => ctx.db.get(projection));
  expect(row?.tokens.split(" ")).not.toContain(rosterSearchToken("o’neill"));
  await viewer.mutation(api.users.admin.deleteUsers, { userIds: [legacy] });
  expect(await t.run(ctx => ctx.db.get(projection))).toBeNull();
});
