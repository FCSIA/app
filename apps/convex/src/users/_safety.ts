import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/** More blocks than anyone needs, and few enough to read at once. */
export const MAX_BLOCKED_USERS = 200;

export function findBlock(ctx: QueryCtx, blockerId: Id<"users">, blockedId: Id<"users">) {
  return ctx.db
    .query("userBlocks")
    .withIndex("by_blockerId_and_blockedId", (q) => q.eq("blockerId", blockerId).eq("blockedId", blockedId))
    .unique();
}

/** Whether either person has blocked the other. */
export async function isBlockedBetween(ctx: QueryCtx, a: Id<"users">, b: Id<"users">) {
  return !!(await findBlock(ctx, a, b)) || !!(await findBlock(ctx, b, a));
}

/** Clears a deleted account's blocks and deletion request. */
export async function removeSafetyRecords(ctx: MutationCtx, userId: Id<"users">) {
  const [made, received, requests] = await Promise.all([
    ctx.db.query("userBlocks").withIndex("by_blockerId_and_blockedId", (q) => q.eq("blockerId", userId)).take(MAX_BLOCKED_USERS),
    ctx.db.query("userBlocks").withIndex("by_blockedId", (q) => q.eq("blockedId", userId)).take(1_000),
    ctx.db.query("accountDeletionRequests").withIndex("by_userId", (q) => q.eq("userId", userId)).take(10),
  ]);
  for (const row of [...made, ...received, ...requests]) await ctx.db.delete(row._id);
}
