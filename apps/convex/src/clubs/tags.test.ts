/// <reference types="vite/client" />

import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";
import { insertUser } from "../../test/fixtures";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);

const modules = import.meta.glob("/src/**/*.*s");

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const now = 1;
    const person = (uniqueId: string) =>
      insertUser(ctx, { uniqueId, firstName: uniqueId, lastName: "Test", roles: ["STUDENT"], createdAt: now, updatedAt: now });
    const [leaderId, memberId, outsiderId] = [await person("LEAD"), await person("MEMBER"), await person("OUTSIDER")];
    const clubId = await ctx.db.insert("clubs", { name: "Robotics", joinPolicy: "OPEN", isActive: true, createdAt: now, updatedAt: now });
    await ctx.db.insert("clubMembers", { clubId, userId: leaderId, role: "LEADER", joinedAt: now });
    await ctx.db.insert("clubMembers", { clubId, userId: memberId, role: "MEMBER", joinedAt: now });
    return { leaderId, memberId, outsiderId, clubId };
  });
  return { t, ids, leader: t.withIdentity({ subject: ids.leaderId }), member: t.withIdentity({ subject: ids.memberId }) };
}

describe("mention groups", () => {
  it("keeps only people in the club", async () => {
    const { ids, leader } = await setup();
    await leader.mutation(api.clubs.tags.create, { clubId: ids.clubId, name: "Build Team", memberIds: [ids.memberId, ids.outsiderId] });

    const [group] = await leader.query(api.clubs.tags.list, { clubId: ids.clubId });
    expect(group.slug).toBe("build-team");
    expect(group.members.map((row) => row.user._id)).toEqual([ids.memberId]);
  });

  it("refuses a name that is taken, reserved or has no letters", async () => {
    const { ids, leader } = await setup();
    const create = (name: string) => leader.mutation(api.clubs.tags.create, { clubId: ids.clubId, name });
    await create("Build Team");

    await expect(create("build team!")).rejects.toThrow("already has a group");
    await expect(create("Leaders")).rejects.toThrow("Pick another name");
    await expect(create("!!!")).rejects.toThrow("letters or numbers");
  });

  it("changes who is in a group, then deletes it with its people", async () => {
    const { t, ids, leader } = await setup();
    const tagId = await leader.mutation(api.clubs.tags.create, { clubId: ids.clubId, name: "Drivers", memberIds: [ids.memberId] });

    await leader.mutation(api.clubs.tags.setMembers, { tagId, memberIds: [ids.leaderId] });
    const [group] = await leader.query(api.clubs.tags.list, { clubId: ids.clubId });
    expect(group.members.map((row) => row.user._id)).toEqual([ids.leaderId]);

    await leader.mutation(api.clubs.tags.remove, { tagId });
    expect(await t.run((ctx) => ctx.db.query("clubTagMembers").collect())).toEqual([]);
  });

  it("lets only people who manage groups change them", async () => {
    const { ids, leader, member } = await setup();
    const tagId = await leader.mutation(api.clubs.tags.create, { clubId: ids.clubId, name: "Drivers" });

    await expect(member.mutation(api.clubs.tags.create, { clubId: ids.clubId, name: "Mine" })).rejects.toThrow("Not authorized");
    await expect(member.mutation(api.clubs.tags.setMembers, { tagId, memberIds: [] })).rejects.toThrow("Not authorized");
    await expect(member.mutation(api.clubs.tags.remove, { tagId })).rejects.toThrow("Not authorized");
  });
});
