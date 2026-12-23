import { userSummary } from "../summaries";
import { displayName } from '../../../shared/user-name';
import { isStudent } from "../../../shared/roles";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { getCurrentAppUser, getMaybeCurrentAppUser } from "../../lib/currentUser";
import { acceptedFriendIds } from "./_friends";
import {
  getFriendshipBetween,
  getScheduleFriendshipStatus,
  getStudentTarget,
  deliverNotification,
  requireStudentUser,
  serializeScheduleForUser,
  serializeUser,
  studentVisibility,
  scheduleSearchResultValidator,
  type ScheduleSearchResult,
} from "./_lib";
import { logAuditEvent } from "../audit/_lib";
import { isBlockedBetween } from "../users/_safety";
import { clubUserRefValidator, toClubUserRef } from "../clubs/serialize";

const profileFriendValidator = v.object({
  _id: v.id("users"),
  firstName: v.string(),
  lastName: v.string(),
  preferredName: v.optional(v.string()),
  avatarUrl: v.union(v.string(), v.null()),
});

const profileClassValidator = v.object({
  className: v.string(),
});

const profileContextValidator = v.union(
  v.object({
    friendshipStatus: v.union(
      v.literal("NONE"),
      v.literal("REQUEST_SENT"),
      v.literal("REQUEST_RECEIVED"),
      v.literal("FRIENDS"),
    ),
    mutualFriendCount: v.number(),
    mutualFriends: v.array(profileFriendValidator),
    scheduleVisibility: v.union(
      v.literal("FRIENDS_ONLY"),
      v.literal("NONE"),
      v.literal("PRIVATE"),
      v.literal("SHARED"),
    ),
    classes: v.array(profileClassValidator),
  }),
  v.null(),
);

const scheduleFriendshipStateValidator = v.object({
  userId: v.id("users"),
  status: v.union(
    v.literal("NONE"),
    v.literal("REQUEST_SENT"),
    v.literal("REQUEST_RECEIVED"),
    v.literal("FRIENDS"),
  ),
});

const MAX_FRIENDSHIP_STATE_TARGETS = 100;
const MAX_PROFILE_FRIENDSHIPS = 100;
const MAX_PROFILE_MUTUAL_FRIENDS = 4;
const MAX_PROFILE_CLASSES = 8;

type ProfileClassEntry = {
  className: string;
};

type ProfileClassSourceEntry = ProfileClassEntry & {
  courseId?: string | null;
};

function normalizedClassName(className: string) {
  return className.trim().replace(/\s+/g, " ");
}

export function findMutualProfileClasses(
  viewerEntries: ProfileClassSourceEntry[],
  personEntries: ProfileClassSourceEntry[],
) {
  const viewerCourseIds = new Set<string>();
  const viewerClassNames = new Set<string>();
  const viewerUnlinkedClassNames = new Set<string>();
  for (const entry of viewerEntries) {
    const className = normalizedClassName(entry.className);
    if (!className) continue;
    const nameKey = className.toLocaleLowerCase();
    viewerClassNames.add(nameKey);
    if (entry.courseId) viewerCourseIds.add(entry.courseId);
    else viewerUnlinkedClassNames.add(nameKey);
  }

  const classes = new Map<string, ProfileClassEntry>();
  for (const entry of personEntries) {
    const className = entry.className.trim().replace(/\s+/g, " ");
    if (!className) continue;
    const nameKey = className.toLocaleLowerCase();
    const isMutual = entry.courseId
      ? viewerCourseIds.has(entry.courseId) || viewerUnlinkedClassNames.has(nameKey)
      : viewerClassNames.has(nameKey);
    if (!isMutual) continue;
    const key = entry.courseId ? `course:${entry.courseId}` : `name:${nameKey}`;
    if (!classes.has(key)) classes.set(key, { className });
  }
  return [...classes.values()]
    .sort((left, right) => left.className.localeCompare(right.className))
    .slice(0, MAX_PROFILE_CLASSES);
}

export const search = query({
  args: {
    query: v.string(),
    limit: v.optional(v.number()),
  },
  returns: v.array(scheduleSearchResultValidator),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !isStudent(user)) return [];
    const search = args.query.trim().toLowerCase();
    if (search.length < 2) return [];
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);

    const candidates = await ctx.db
      .query("users")
      .withSearchIndex("search_users", (q) =>
        q.search("searchText", search).eq("isStudent", true),
      )
      .take(limit + 10);

    const results: ScheduleSearchResult[] = [];
    for (const candidate of candidates) {
      if (candidate._id === user._id || !candidate.isActive) continue;
      const friendship = await getFriendshipBetween(ctx, user._id, candidate._id);
      const schedule = await serializeScheduleForUser(ctx, candidate._id);
      const friendshipStatus = getScheduleFriendshipStatus(friendship, user._id);

      results.push({
        ...serializeUser(candidate),
        friendshipStatus,
        visibility: studentVisibility(schedule),
      });
      if (results.length >= limit) break;
    }
    return results;
  },
});

/** Bounded relationship state for people already visible in another surface, such as chat. */
export const getStatuses = query({
  args: { userIds: v.array(v.id("users")) },
  returns: v.array(scheduleFriendshipStateValidator),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !isStudent(user)) return [];

    const userIds = [...new Set(args.userIds)]
      .filter((userId) => userId !== user._id)
      .slice(0, MAX_FRIENDSHIP_STATE_TARGETS);

    return await Promise.all(
      userIds.map(async (userId) => ({
        userId,
        status: getScheduleFriendshipStatus(
          await getFriendshipBetween(ctx, user._id, userId),
          user._id,
        ),
      })),
    );
  },
});

/** Relationship-aware profile details for people already visible in club chat. */
/** Active mutual friends of the viewer and a person, sorted by name. */
async function loadMutualFriends(
  ctx: Parameters<typeof getFriendshipBetween>[0],
  viewerId: Parameters<typeof getFriendshipBetween>[1],
  personId: Parameters<typeof getFriendshipBetween>[1],
) {
  const [viewerFriendIds, personFriendIds] = await Promise.all([
    acceptedFriendIds(ctx, viewerId, MAX_PROFILE_FRIENDSHIPS),
    acceptedFriendIds(ctx, personId, MAX_PROFILE_FRIENDSHIPS),
  ]);
  const viewerFriends = new Set(viewerFriendIds);
  const mutualFriendIds = personFriendIds
    .filter((friendId) => viewerFriends.has(friendId))
    .slice(0, MAX_PROFILE_FRIENDSHIPS);
  return (
    await Promise.all(mutualFriendIds.map((friendId) => ctx.db.get(friendId)))
  )
    .filter((friend): friend is NonNullable<typeof friend> =>
      Boolean(friend?.isActive),
    )
    .sort(
      (left, right) =>
        left.lastName.localeCompare(right.lastName) ||
        left.firstName.localeCompare(right.firstName),
    );
}

/**
 * Every mutual friend (up to the profile cap), for the expanded list on a
 * profile; `getProfileContext` returns only the first few for the summary.
 */
export const listMutualFriends = query({
  args: { personId: v.id("users") },
  returns: v.array(clubUserRefValidator),
  handler: async (ctx, args) => {
    const viewer = await getCurrentAppUser(ctx);
    if (args.personId === viewer._id) return [];
    const person = await ctx.db.get(args.personId);
    if (!person?.isActive || !isStudent(person) || !isStudent(viewer))
      return [];
    const friends = await loadMutualFriends(ctx, viewer._id, person._id);
    return friends.map(toClubUserRef);
  },
});

export const getProfileContext = query({
  args: { personId: v.id("users") },
  returns: profileContextValidator,
  handler: async (ctx, args) => {
    const viewer = await getCurrentAppUser(ctx);
    if (args.personId === viewer._id) return null;

    const person = await ctx.db.get(args.personId);
    if (!person?.isActive || !isStudent(person) || !isStudent(viewer))
      return null;

    const friendship = await getFriendshipBetween(ctx, viewer._id, person._id);
    const friendshipStatus = getScheduleFriendshipStatus(
      friendship,
      viewer._id,
    );
    const mutualFriendUsers = await loadMutualFriends(ctx, viewer._id, person._id);

    let scheduleVisibility = "FRIENDS_ONLY" as
      "FRIENDS_ONLY" | "NONE" | "PRIVATE" | "SHARED";
    let classes: ReturnType<typeof findMutualProfileClasses> = [];
    if (friendshipStatus === "FRIENDS") {
      const [viewerSchedule, personSchedule] = await Promise.all([
        ctx.db
          .query("studentSchedules")
          .withIndex("by_userId", (q) => q.eq("userId", viewer._id))
          .unique(),
        ctx.db
          .query("studentSchedules")
          .withIndex("by_userId", (q) => q.eq("userId", person._id))
          .unique(),
      ]);
      if (!personSchedule || !viewerSchedule) {
        scheduleVisibility = "NONE";
      } else if (!personSchedule.isPublic) {
        scheduleVisibility = "PRIVATE";
      } else {
        scheduleVisibility = "SHARED";
        const [viewerEntries, personEntries] = await Promise.all([
          ctx.db
            .query("studentScheduleEntries")
            .withIndex("by_scheduleId_and_weekday_and_periodNumber", (q) =>
              q.eq("scheduleId", viewerSchedule._id),
            )
            .take(60),
          ctx.db
            .query("studentScheduleEntries")
            .withIndex("by_scheduleId_and_weekday_and_periodNumber", (q) =>
              q.eq("scheduleId", personSchedule._id),
            )
            .take(60),
        ]);
        classes = findMutualProfileClasses(viewerEntries, personEntries);
      }
    }

    return {
      friendshipStatus,
      mutualFriendCount: mutualFriendUsers.length,
      mutualFriends: mutualFriendUsers
        .slice(0, MAX_PROFILE_MUTUAL_FRIENDS)
        .map((friend) => ({
          ...userSummary(friend),
          avatarUrl: friend.avatarUrl ?? null,
        })),
      scheduleVisibility,
      classes,
    };
  },
});

export const sendRequest = mutation({
  args: { friendId: v.id("users") },
  returns: v.object({
    success: v.boolean(),
    status: v.union(v.literal("PENDING"), v.literal("ACCEPTED")),
    id: v.id("studentScheduleFriends"),
  }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireStudentUser(user);
    if (args.friendId === user._id) throw new ConvexError("You cannot friend yourself.");
    const target = await getStudentTarget(ctx, args.friendId);

    // The wording doesn't give away who blocked whom.
    if (await isBlockedBetween(ctx, user._id, args.friendId)) {
      throw new ConvexError("You can't send this person a friend request.");
    }

    const existing = await getFriendshipBetween(ctx, user._id, args.friendId);
    if (existing) {
      if (existing.status === "ACCEPTED") throw new ConvexError("Already friends.");
      if (existing.addresseeId === user._id) {
        await ctx.db.patch(existing._id, {
          status: "ACCEPTED",
          acceptedAt: Date.now(),
        });
        await logAuditEvent(ctx, {
          actorId: user._id,
          action: "schedule.friend_accepted",
          entityId: target._id,
        });
        await deliverNotification(ctx, {
          userId: target._id,
          friendshipId: existing._id,
          title: "Friend request accepted",
          body: `${displayName(user)} accepted your friend request.`,
        });
        return { success: true, status: "ACCEPTED" as const, id: existing._id };
      }
      throw new ConvexError("Friend request already sent.");
    }

    const id = await ctx.db.insert("studentScheduleFriends", {
      requesterId: user._id,
      addresseeId: args.friendId,
      status: "PENDING",
      createdAt: Date.now(),
    });
    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "schedule.friend_requested",
      entityId: target._id,
    });
    await deliverNotification(ctx, {
      userId: target._id,
      friendshipId: id,
      title: "New friend request",
      body: `${displayName(user)} wants to be your friend.`,
    });
    return { success: true, status: "PENDING" as const, id };
  },
});

export const acceptRequest = mutation({
  args: { requesterId: v.id("users") },
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireStudentUser(user);
    const request = await ctx.db
      .query("studentScheduleFriends")
      .withIndex("by_requesterId_and_addresseeId", (q) =>
        q.eq("requesterId", args.requesterId).eq("addresseeId", user._id),
      )
      .unique();
    if (!request || request.status !== "PENDING") {
      throw new ConvexError("Friend request not found.");
    }

    await ctx.db.patch(request._id, {
      status: "ACCEPTED",
      acceptedAt: Date.now(),
    });
    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "schedule.friend_accepted",
      entityId: args.requesterId,
    });
    await deliverNotification(ctx, {
      userId: args.requesterId,
      friendshipId: request._id,
      title: "Friend request accepted",
      body: `${displayName(user)} accepted your friend request.`,
    });
    return { success: true };
  },
});

export const remove = mutation({
  args: { otherUserId: v.id("users") },
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireStudentUser(user);
    const friendship = await getFriendshipBetween(ctx, user._id, args.otherUserId);
    if (!friendship) throw new ConvexError("Friendship not found.");
    await ctx.db.delete(friendship._id);
    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "schedule.friend_removed",
      entityId: args.otherUserId,
    });
    return { success: true };
  },
});
