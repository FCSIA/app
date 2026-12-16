/// <reference types="vite/client" />

import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { insertUser } from "../../test/fixtures";
import { api } from "../_generated/api";
import schema from "../schema";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);

const modules = import.meta.glob("/src/**/*.*s");

test("schedule friends and search results include profile photos when available", async () => {
  const t = convexTest(schema, modules);
  const avatarUrl = "https://example.test/profile.png";
  const { viewerId, friendId, friendWithoutPhotoId } = await t.run(async (ctx) => {
    const viewerId = await insertUser(ctx, { uniqueId: "VIEWER001" });
    const friendId = await insertUser(ctx, {
      uniqueId: "FRIEND001",
      firstName: "Riley",
      avatarUrl,
    });
    const friendWithoutPhotoId = await insertUser(ctx, {
      uniqueId: "FRIEND002",
    });
    for (const addresseeId of [friendId, friendWithoutPhotoId]) {
      await ctx.db.insert("studentScheduleFriends", {
        requesterId: viewerId,
        addresseeId,
        status: "ACCEPTED",
        createdAt: 1,
        acceptedAt: 1,
      });
    }
    await ctx.db.insert("studentSchedules", {
      userId: friendId,
      isPublic: false,
      createdAt: 1,
      updatedAt: 1,
    });
    return { viewerId, friendId, friendWithoutPhotoId };
  });

  const options = { dateKey: "2026-11-25" };
  const viewer = t.withIdentity({ subject: viewerId });
  const dashboard = await viewer.query(api.schedule.dashboard.get, options);
  expect(dashboard.friends).toHaveLength(2);
  const friendsById = new Map(
    dashboard.friends.map((friend) => [friend.user._id, friend]),
  );
  expect(friendsById.get(friendId)).toMatchObject({
    user: { avatarUrl },
    visibility: "PRIVATE",
    schedule: null,
  });
  expect(friendsById.get(friendWithoutPhotoId)?.user.avatarUrl).toBeUndefined();
  await expect(
    viewer.query(api.schedule.friends.search, { query: "Riley" }),
  ).resolves.toMatchObject([{ _id: friendId, avatarUrl }]);
  const signedOut = await t.query(api.schedule.dashboard.get, options);
  expect(signedOut.friends).toEqual([]);
});

test("competing creates and stale schedule replacements cannot overwrite a newer draft", async () => {
  const t = convexTest(schema, modules);
  const viewerId = await t.run(ctx => insertUser(ctx, { uniqueId: "student" }));
  const viewer = t.withIdentity({ subject: viewerId });
  const draft = { entries: [], lunchPeriod: "PERIOD_5" as const, isPublic: false, expectedRevision: null };
  const first = await viewer.mutation(api.schedule.dashboard.save, draft);
  expect(first?.isPublic).toBe(false);
  await expect(viewer.mutation(api.schedule.dashboard.save, draft)).rejects.toThrow(/schedule changed/);
  const edit = { ...draft, expectedRevision: first!.revision };
  const noOp = await viewer.mutation(api.schedule.dashboard.save, edit);
  expect(noOp?.revision).toBe(first!.revision);
  const saved = await viewer.mutation(api.schedule.dashboard.save, { ...edit, isPublic: true });
  expect(saved?.revision).not.toBe(first!.revision);
  await expect(viewer.mutation(api.schedule.dashboard.save, edit)).rejects.toThrow(/schedule changed/);
  const latest = await viewer.query(api.schedule.dashboard.get, {});
  expect(latest.mySchedule).toMatchObject({ isPublic: true, revision: saved!.revision });
});
