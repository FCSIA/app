/// <reference types="vite/client" />

import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";
import { insertUser } from "../../test/fixtures";
import { removeSafetyRecords } from "./_safety";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()));

const modules = Object.fromEntries(
  Object.entries(import.meta.glob("../**/*.*s")).map(([path, load]) => [path.replace(/^\.\//, "../users/"), load]),
);

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => ({
    alex: await insertUser(ctx, { uniqueId: "STU001", firstName: "Alex" }),
    morgan: await insertUser(ctx, { uniqueId: "STU002", firstName: "Morgan" }),
    teacher: await insertUser(ctx, { uniqueId: "TCH001", roles: ["TEACHER"] }),
    owner: await insertUser(ctx, { uniqueId: "SUPER001", roles: ["SUPER_ADMIN"] }),
  }));
  const as = (id: keyof typeof ids) => t.withIdentity({ subject: ids[id] });
  return { t, ids, as };
}

describe("blocking", () => {
  it("hides the person, ends the friendship and stops requests both ways", async () => {
    const { t, ids, as } = await setup();
    await t.run((ctx) => ctx.db.insert("studentScheduleFriends", {
      requesterId: ids.morgan, addresseeId: ids.alex, status: "ACCEPTED", createdAt: 1, acceptedAt: 1,
    }));

    await as("alex").mutation(api.users.safety.block, { userId: ids.morgan });
    await as("alex").mutation(api.users.safety.block, { userId: ids.morgan });

    expect((await as("alex").query(api.users.safety.listBlocked, {})).map((person) => person._id)).toEqual([ids.morgan]);
    expect(await as("morgan").query(api.users.safety.listBlocked, {})).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("studentScheduleFriends").collect())).toEqual([]);
    for (const [from, to] of [["alex", "morgan"], ["morgan", "alex"]] as const) {
      await expect(as(from).mutation(api.schedule.friends.sendRequest, { friendId: ids[to] })).rejects.toThrow("can't send this person");
    }

    await as("alex").mutation(api.users.safety.unblock, { userId: ids.morgan });
    expect(await as("alex").query(api.users.safety.listBlocked, {})).toEqual([]);
  });

  it("does not allow blocking yourself or school staff", async () => {
    const { ids, as } = await setup();
    await expect(as("alex").mutation(api.users.safety.block, { userId: ids.alex })).rejects.toThrow("yourself");
    await expect(as("alex").mutation(api.users.safety.block, { userId: ids.teacher })).rejects.toThrow("staff");
  });
});

describe("account deletion requests", () => {
  it("are kept once, shown only to super admins, and can be cancelled", async () => {
    const { ids, as } = await setup();
    await as("alex").mutation(api.users.safety.requestDeletion, {});
    await as("alex").mutation(api.users.safety.requestDeletion, {});

    expect(await as("alex").query(api.users.safety.myDeletionRequest, {})).not.toBeNull();
    expect(await as("morgan").query(api.users.safety.myDeletionRequest, {})).toBeNull();
    expect(await as("teacher").query(api.users.safety.listDeletionRequests, {})).toEqual([]);
    expect(await as("alex").query(api.users.safety.listDeletionRequests, {})).toEqual([]);
    expect((await as("owner").query(api.users.safety.listDeletionRequests, {})).map((row) => row.user._id)).toEqual([ids.alex]);

    await as("alex").mutation(api.users.safety.cancelDeletionRequest, {});
    expect(await as("owner").query(api.users.safety.listDeletionRequests, {})).toEqual([]);
  });

  it("go away with the account, along with its blocks", async () => {
    const { t, ids, as } = await setup();
    await as("alex").mutation(api.users.safety.requestDeletion, {});
    await as("alex").mutation(api.users.safety.block, { userId: ids.morgan });
    await as("morgan").mutation(api.users.safety.block, { userId: ids.alex });
    await t.run(async (ctx) => {
      await removeSafetyRecords(ctx, ids.alex);
      expect(await ctx.db.query("userBlocks").collect()).toEqual([]);
      expect(await ctx.db.query("accountDeletionRequests").collect()).toEqual([]);
    });
  });
});
