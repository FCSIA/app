import { ConvexError, v } from "convex/values";
import { hasAnyRole, isStudent, SUPER_ADMIN_ROLES } from "../../../shared/roles";
import { getCurrentAppUser, getMaybeCurrentAppUser } from "../../lib/currentUser";
import { mutation, query } from "../_generated/server";
import { clubUserRefValidator, toClubUserRef } from "../clubs/serialize";
import { getFriendshipBetween } from "../schedule/_lib";
import { findBlock, MAX_BLOCKED_USERS } from "./_safety";

/** The people the viewer has blocked, newest first. */
export const listBlocked = query({
  args: {},
  returns: v.array(clubUserRefValidator),
  handler: async (ctx) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return [];
    const blocks = await ctx.db
      .query("userBlocks")
      .withIndex("by_blockerId_and_blockedId", (q) => q.eq("blockerId", user._id))
      .take(MAX_BLOCKED_USERS);
    const people = await Promise.all(
      blocks.sort((a, b) => b.createdAt - a.createdAt).map((block) => ctx.db.get(block.blockedId)),
    );
    return people.flatMap((person) => (person ? [toClubUserRef(person)] : []));
  },
});

/** Hides someone's messages from the viewer and ends any friendship. The other person is not told. */
export const block = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    if (args.userId === user._id) throw new ConvexError("You cannot block yourself.");
    const target = await ctx.db.get(args.userId);
    if (!target) throw new ConvexError("That person was not found.");
    if (!isStudent(target)) {
      throw new ConvexError("School staff can't be blocked. Report the message instead.");
    }
    if (await findBlock(ctx, user._id, target._id)) return null;
    const existing = await ctx.db
      .query("userBlocks")
      .withIndex("by_blockerId_and_blockedId", (q) => q.eq("blockerId", user._id))
      .take(MAX_BLOCKED_USERS);
    if (existing.length >= MAX_BLOCKED_USERS) throw new ConvexError("You've blocked as many people as the app allows.");

    await ctx.db.insert("userBlocks", { blockerId: user._id, blockedId: target._id, createdAt: Date.now() });
    const friendship = await getFriendshipBetween(ctx, user._id, target._id);
    if (friendship) await ctx.db.delete(friendship._id);
    return null;
  },
});

export const unblock = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const existing = await findBlock(ctx, user._id, args.userId);
    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});

/** When the viewer asked for their account to be deleted, if they have. */
export const myDeletionRequest = query({
  args: {},
  returns: v.union(v.object({ requestedAt: v.number() }), v.null()),
  handler: async (ctx) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return null;
    const request = await ctx.db
      .query("accountDeletionRequests")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    return request ? { requestedAt: request.requestedAt } : null;
  },
});

export const requestDeletion = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await getCurrentAppUser(ctx);
    const existing = await ctx.db
      .query("accountDeletionRequests")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (!existing) await ctx.db.insert("accountDeletionRequests", { userId: user._id, requestedAt: Date.now() });
    return null;
  },
});

export const cancelDeletionRequest = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await getCurrentAppUser(ctx);
    const existing = await ctx.db
      .query("accountDeletionRequests")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});

/** Accounts waiting to be deleted, oldest first. Only super admins can delete accounts. */
export const listDeletionRequests = query({
  args: {},
  returns: v.array(v.object({ user: clubUserRefValidator, uniqueId: v.string(), requestedAt: v.number() })),
  handler: async (ctx) => {
    const actor = await getMaybeCurrentAppUser(ctx);
    if (!actor || !hasAnyRole(actor, SUPER_ADMIN_ROLES)) return [];
    const requests = await ctx.db.query("accountDeletionRequests").withIndex("by_requestedAt").take(100);
    const rows = await Promise.all(
      requests.map(async (request) => ({ request, user: await ctx.db.get(request.userId) })),
    );
    return rows.flatMap(({ request, user }) =>
      user ? [{ user: toClubUserRef(user), uniqueId: user.uniqueId, requestedAt: request.requestedAt }] : [],
    );
  },
});
