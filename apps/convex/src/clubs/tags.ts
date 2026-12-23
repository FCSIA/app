import { ConvexError, v } from "convex/values";
import { MAX_MENTION_GROUP_MEMBERS } from "../../../shared/limits";
import { RESERVED_MENTION_TOKENS } from "../../../shared/chat/mention-tokens";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx } from "../_generated/server";
import { getCurrentAppUser, getMaybeCurrentAppUser } from "../../lib/currentUser";
import { getClubContext, getViewerContext } from "./access";
import { MENTION_GROUP_TOO_LARGE_MESSAGE } from "./channelMentions";
import { loadTagMemberRefs } from "./serialize";

export const list = query({
  args: { clubId: v.id("clubs") },
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return [];
    const club = await ctx.db.get(args.clubId);
    if (!club) return [];
    const context = await getViewerContext(ctx, args.clubId, user);
    if (!context.canAccessWorkspace) return [];

    const tags = await ctx.db
      .query("clubTags")
      .withIndex("by_clubId", (q) => q.eq("clubId", args.clubId))
      .collect();

    return Promise.all(
      tags.map(async (tag) => ({
        ...tag,
        members: await loadTagMemberRefs(ctx, tag._id),
      })),
    );
  },
});

/** Loads a group the caller may change. */
async function getManagedTag(ctx: MutationCtx, tagId: Id<"clubTags">) {
  const user = await getCurrentAppUser(ctx);
  const tag = await ctx.db.get(tagId);
  if (!tag) throw new ConvexError("This mention group was deleted");
  await requireTagManager(ctx, tag.clubId, user);
  return tag;
}

async function requireTagManager(ctx: MutationCtx, clubId: Id<"clubs">, user: Doc<"users">) {
  const context = await getClubContext(ctx, clubId, user);
  if (!context.permissions.manageMemberTags) {
    throw new ConvexError("Not authorized to manage tags");
  }
}

/** People who left the club since the list was opened are skipped. */
async function peopleInClub(ctx: MutationCtx, clubId: Id<"clubs">, userIds: Id<"users">[]) {
  const unique = [...new Set(userIds)];
  if (unique.length > MAX_MENTION_GROUP_MEMBERS) {
    throw new ConvexError(MENTION_GROUP_TOO_LARGE_MESSAGE);
  }
  const inClub = await Promise.all(
    unique.map(async (userId) => {
      const [member, sponsor] = await Promise.all(
        (["clubMembers", "clubSponsors"] as const).map((table) =>
          ctx.db
            .query(table)
            .withIndex("by_clubId_and_userId", (q) => q.eq("clubId", clubId).eq("userId", userId))
            .first(),
        ),
      );
      return !!member || !!sponsor;
    }),
  );
  return unique.filter((_, index) => inClub[index]);
}

export const create = mutation({
  args: {
    clubId: v.id("clubs"),
    name: v.string(),
    memberIds: v.optional(v.array(v.id("users"))),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    await requireTagManager(ctx, args.clubId, user);

    const name = args.name.trim();
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!slug) throw new ConvexError("Use letters or numbers in the name");
    if (RESERVED_MENTION_TOKENS.has(slug)) {
      throw new ConvexError(`@${slug} already works in every club. Pick another name.`);
    }
    // Messages look a group up by slug and expect one match.
    const taken = await ctx.db
      .query("clubTags")
      .withIndex("by_clubId_and_slug", (q) => q.eq("clubId", args.clubId).eq("slug", slug))
      .first();
    if (taken) throw new ConvexError(`This club already has a group called ${taken.name}`);

    const memberIds = await peopleInClub(ctx, args.clubId, args.memberIds ?? []);
    const now = Date.now();
    const tagId = await ctx.db.insert("clubTags", {
      clubId: args.clubId,
      name,
      slug,
      createdById: user._id,
      createdAt: now,
    });
    for (const userId of memberIds) {
      await ctx.db.insert("clubTagMembers", { tagId, userId, createdAt: now });
    }

    return tagId;
  },
});

/** Replaces who is in a group. */
export const setMembers = mutation({
  args: { tagId: v.id("clubTags"), memberIds: v.array(v.id("users")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const tag = await getManagedTag(ctx, args.tagId);
    const wanted = new Set(await peopleInClub(ctx, tag.clubId, args.memberIds));
    const current = await ctx.db
      .query("clubTagMembers")
      .withIndex("by_tagId", (q) => q.eq("tagId", tag._id))
      .collect();
    for (const row of current) {
      if (!wanted.delete(row.userId)) await ctx.db.delete(row._id);
    }
    const now = Date.now();
    for (const userId of wanted) {
      await ctx.db.insert("clubTagMembers", { tagId: tag._id, userId, createdAt: now });
    }
    return null;
  },
});

export const remove = mutation({
  args: { tagId: v.id("clubTags") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const tag = await getManagedTag(ctx, args.tagId);
    const members = await ctx.db
      .query("clubTagMembers")
      .withIndex("by_tagId", (q) => q.eq("tagId", tag._id))
      .collect();
    for (const row of members) await ctx.db.delete(row._id);
    await ctx.db.delete(tag._id);
    return null;
  },
});
