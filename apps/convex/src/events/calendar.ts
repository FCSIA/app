import { ConvexError, v } from "convex/values";
import { isStudent } from "../../../shared/roles";
import type { Doc } from "../_generated/dataModel";
import { calendarSpan, overlapsCalendarRange, SHORT_SPAN_MS } from "./calendarRange";
import { mutation, query, type MutationCtx } from "../_generated/server";
import {
  getCurrentAppUser,
  getMaybeCurrentAppUser,
} from "../../lib/currentUser";
import { createDocLoader } from "../../lib/docLoader";
import { schoolDateParts, schoolDaySpan, schoolTimestamp } from "../../../shared/school-time";
import { calendarSourceValidator, inviteStatusValidator } from "../validators";
import { schema } from "../schema";
import {
  getFriendshipBetween,
  requireStudentUser,
  serializeUser,
  scheduleFriendUserValidator,
} from "../schedule/_lib";
import { listEligibleFriendsOf } from "../schedule/_friends";
import {
  canRespondToCalendarInvite,
  canShareCalendarEntryWithFriend,
} from "./calendarInvitePolicy";
import {
  normalizeEventTitle,
  normalizeOptionalEventDescription,
} from "./contentValidation";

const MAX_CALENDAR_RANGE_MS = 92 * 24 * 60 * 60 * 1000;
const MAX_CALENDAR_INVITE_RECIPIENTS = 20;
const MAX_UNINDEXED_INVITES = 2_000;
const calendarEntryOutputValidator = schema.doc("calendarEntries").extend({
  inviteId: v.optional(v.id("calendarInvites")),
  sharedBy: v.optional(scheduleFriendUserValidator),
});
const externalCalendarEntryOutputValidator = schema
  .doc("externalCalendarEvents")
  .pick(
    "_id",
    "_creationTime",
    "title",
    "description",
    "location",
    "startAt",
    "endAt",
    "allDay",
    "tags",
    "subscriptionId",
    "url",
  )
  .extend({
    source: v.literal("EXTERNAL"),
    readOnly: v.literal(true),
  });
const calendarListEntryValidator = v.union(
  calendarEntryOutputValidator,
  externalCalendarEntryOutputValidator,
);

export function serializeExternalCalendarEntry(entry: Doc<"externalCalendarEvents">) {
  return {
    _id: entry._id,
    _creationTime: entry._creationTime,
    title: entry.title,
    description: entry.description,
    location: entry.location,
    startAt: entry.startAt,
    endAt: entry.endAt,
    tags: entry.tags,
    source: "EXTERNAL" as const,
    subscriptionId: entry.subscriptionId,
    readOnly: true as const,
    allDay: entry.allDay,
    url: entry.url,
  };
}

const calendarInviteOutputValidator = v.object({
  _id: v.id("calendarInvites"),
  _creationTime: v.number(),
  status: inviteStatusValidator,
  createdAt: v.number(),
  entry: calendarEntryOutputValidator,
  sender: scheduleFriendUserValidator,
});

export const list = query({
  args: {
    startDate: v.number(),
    endDate: v.number(),
    startDay: v.optional(v.number()),
    endDay: v.optional(v.number()),
    sources: v.optional(v.array(v.string())),
  },
  returns: v.array(calendarListEntryValidator),
  handler: async (ctx, args) => {
    if (!Number.isFinite(args.startDate) || !Number.isFinite(args.endDate)) {
      throw new ConvexError("Choose a valid calendar range.");
    }
    if (args.endDate < args.startDate) {
      throw new Error("Calendar end date must be after start date");
    }
    if (args.endDate - args.startDate > MAX_CALENDAR_RANGE_MS) {
      throw new Error("Calendar range cannot exceed 92 days");
    }

    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return [];
    if (args.sources?.length === 0) return [];

    const requested = args.sources?.length
      ? args.sources
      : ["DISTRICT", "SCHOOL", "CLUB", "PERSONAL", "FLEX_FRIDAY", "EXTERNAL"];
    const allowed = new Set(requested);
    const includePersonal = allowed.has("PERSONAL");
    const limit = 1_000;
    const assertBounded = <T>(rows: T[]) => {
      if (rows.length > limit) {
        throw new ConvexError("This calendar range contains too many entries. Choose a shorter range or fewer sources.");
      }
      return rows;
    };
    // Bound ordinary reads at both ends. The long-event and legacy paths
    // only consider past starts. Never let future rows consume a range cap.
    const spans = [true, false, undefined] as const;
    const lower = (short: boolean | undefined) =>
      short ? args.startDate - SHORT_SPAN_MS : -Number.MAX_VALUE;
    const matchesRange = (entry: { startAt: number; endAt?: number }) =>
      overlapsCalendarRange(entry, args.startDate, args.endDate);

    const sourceEntries = await Promise.all(
      (["DISTRICT", "SCHOOL", "CLUB", "PERSONAL", "FLEX_FRIDAY"] as const)
        .filter((source) => allowed.has(source) || (source === "SCHOOL" && allowed.has("FLEX_FRIDAY")))
        .map(async (source) => {
          const groups = await Promise.all(spans.map(async (short) => {
            const candidates = source === "PERSONAL"
              ? ctx.db.query("calendarEntries").withIndex("by_owner_source_span_start", q =>
                  q.eq("createdById", user._id).eq("source", source).eq("shortSpan", short)
                    .gte("startAt", lower(short)).lte("startAt", args.endDate))
              : ctx.db.query("calendarEntries").withIndex("by_source_span_start", q =>
                  q.eq("source", source).eq("shortSpan", short)
                    .gte("startAt", lower(short)).lte("startAt", args.endDate));
            return candidates.filter(q => q.and(
              q.or(q.gte(q.field("startAt"), args.startDate), q.gt(q.field("endAt"), args.startDate)),
              source !== "SCHOOL" || (allowed.has("SCHOOL") && allowed.has("FLEX_FRIDAY"))
                ? true
                : allowed.has("SCHOOL") ? q.eq(q.field("flexFridayId"), undefined) : q.neq(q.field("flexFridayId"), undefined),
            )).take(limit + 1);
          }));
          return assertBounded(groups.flat());
        }),
    );
    const visibleEntries = sourceEntries.flat().map((entry) => entry.flexFridayId ? {
      ...entry,
      source: "FLEX_FRIDAY" as const,
      // Historical Flex rows were zero-length SCHOOL entries. Project their
      // school day without requiring a live migration to render them correctly.
      ...(entry.allDay ? {} : schoolDaySpan(entry.startAt)),
      allDay: true,
    } : entry).filter((entry) => allowed.has(entry.source));
    const externalGroups = allowed.has("EXTERNAL") ? await Promise.all(spans.map(short =>
      ctx.db.query("externalCalendarEvents").withIndex("by_user_span_start", q =>
        q.eq("userId", user._id).eq("shortSpan", short)
          .gte("startAt", lower(short)).lte("startAt", args.endDate),
      ).filter(q => q.or(
        q.gte(q.field("startAt"), args.startDate), q.gt(q.field("endAt"), args.startDate),
      )).take(limit + 1),
    )) : [];
    const importedEntries = assertBounded(externalGroups.flat()).map(serializeExternalCalendarEntry);

    if (!includePersonal) return [...visibleEntries, ...importedEntries];

    const [dated, legacy] = await Promise.all([
      Promise.all([true, false].map(short =>
        ctx.db.query("calendarInvites").withIndex("by_recipient_status_span_start", q =>
          q.eq("recipientId", user._id).eq("status", "ACCEPTED").eq("shortSpan", short)
            .gte("startAt", lower(short)).lte("startAt", args.endDate),
        ).filter(q => q.or(
          q.gte(q.field("startAt"), args.startDate), q.gt(q.field("endAt"), args.startDate),
        )).take(limit + 1),
      )),
      // Legacy invites have no time fields until backfillCalendarInvites runs.
      ctx.db.query("calendarInvites").withIndex("by_recipient_status_span_start", q =>
        q.eq("recipientId", user._id).eq("status", "ACCEPTED").eq("shortSpan", undefined),
      ).take(MAX_UNINDEXED_INVITES + 1),
    ]);
    if (legacy.length > MAX_UNINDEXED_INVITES) throw new ConvexError("Calendar invitations need to finish indexing. Please contact support.");
    const acceptedInvites = [...assertBounded(dated.flat()), ...legacy];
    // Resolved together rather than one invite at a time: a month with fifty
    // shared entries used to cost fifty sequential round trips inside the query.
    // The loader collapses the repeated sender lookups a prolific sharer causes.
    const loader = createDocLoader(ctx);
    const friendships = new Map<string, ReturnType<typeof getFriendshipBetween>>();
    const resolvedInvites = await Promise.all(
      acceptedInvites.map(async (invite) => {
        const entry = await loader.get(invite.calendarEntryId);
        if (!entry || entry.source !== "PERSONAL" || entry.createdById !== invite.senderId || !matchesRange(entry)) return null;
        const lookup = friendships.get(invite.senderId) ?? getFriendshipBetween(ctx, invite.senderId, user._id);
        friendships.set(invite.senderId, lookup);
        const [sender, friendship] = await Promise.all([loader.get(invite.senderId), lookup]);
        if (!sender || friendship?.status !== "ACCEPTED") {
          return null;
        }
        return { ...entry, inviteId: invite._id, sharedBy: serializeUser(sender) };
      }),
    );
    const sharedEntries = resolvedInvites.filter(
      (entry): entry is NonNullable<typeof entry> => entry !== null,
    );

    return [...visibleEntries, ...assertBounded(sharedEntries), ...importedEntries];
  },
});

export const listEligibleFriends = query({
  args: {},
  returns: v.array(scheduleFriendUserValidator),
  handler: async (ctx) => {
    const user = await getCurrentAppUser(ctx);
    if (!isStudent(user)) return [];
    return await listEligibleFriendsOf(ctx, user);
  },
});

export const listPendingInvites = query({
  args: {},
  returns: v.array(calendarInviteOutputValidator),
  handler: async (ctx) => {
    const user = await getCurrentAppUser(ctx);
    const invites = await ctx.db
      .query("calendarInvites")
      .withIndex("by_recipientId_and_status_and_createdAt", (q) =>
        q.eq("recipientId", user._id).eq("status", "PENDING"),
      )
      .take(100);
    const loader = createDocLoader(ctx);
    const resolved = await Promise.all(
      invites.map(async (invite) => {
        const [entry, sender, friendship] = await Promise.all([
          loader.get(invite.calendarEntryId),
          loader.get(invite.senderId),
          getFriendshipBetween(ctx, invite.senderId, user._id),
        ]);
        if (!entry || entry.source !== "PERSONAL" || entry.createdById !== invite.senderId || !sender || friendship?.status !== "ACCEPTED") {
          return null;
        }
        return {
          _id: invite._id,
          _creationTime: invite._creationTime,
          status: invite.status,
          createdAt: invite.createdAt,
          entry,
          sender: serializeUser(sender),
        };
      }),
    );
    return resolved.filter((row): row is NonNullable<typeof row> => row !== null);
  },
});

export const inviteFriends = mutation({
  args: {
    entryId: v.id("calendarEntries"),
    friendIds: v.array(v.id("users")),
  },
  returns: v.object({ invited: v.number() }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireStudentUser(user);
    const entry = await ctx.db.get(args.entryId);
    if (
      !entry ||
      entry.source !== "PERSONAL" ||
      entry.createdById !== user._id
    ) {
      throw new ConvexError("You can only share your own personal reminders.");
    }

    const friendIds = Array.from(new Set(args.friendIds));
    if (friendIds.length === 0)
      throw new ConvexError("Choose at least one friend.");
    if (friendIds.length > MAX_CALENDAR_INVITE_RECIPIENTS) {
      throw new ConvexError(
        `You can invite at most ${MAX_CALENDAR_INVITE_RECIPIENTS} friends at once.`,
      );
    }

    for (const friendId of friendIds) {
      const [friend, friendship] = await Promise.all([
        ctx.db.get(friendId),
        getFriendshipBetween(ctx, user._id, friendId),
      ]);
      if (
        !friend ||
        !canShareCalendarEntryWithFriend({
          senderId: user._id,
          recipientId: friendId,
          recipientIsActive: friend.isActive,
          recipientIsStudent: isStudent(friend),
          friendshipStatus:
            friendship?.status === "ACCEPTED"
              ? "ACCEPTED"
              : friendship
                ? "PENDING"
                : null,
        })
      ) {
        throw new ConvexError(
          "Calendar reminders can only be shared with accepted friends.",
        );
      }
    }

    const now = Date.now();
    for (const friendId of friendIds) {
      const existing = await ctx.db
        .query("calendarInvites")
        .withIndex("by_calendarEntryId_and_recipientId", (q) =>
          q.eq("calendarEntryId", entry._id).eq("recipientId", friendId),
        )
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, {
          senderId: user._id,
          status: "PENDING",
          createdAt: now,
          respondedAt: undefined,
        });
      } else {
        await ctx.db.insert("calendarInvites", {
          calendarEntryId: entry._id,
          senderId: user._id,
          recipientId: friendId,
          status: "PENDING",
          createdAt: now,
        });
      }
    }
    return { invited: friendIds.length };
  },
});

export const respondToInvite = mutation({
  args: { inviteId: v.id("calendarInvites"), accept: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const invite = await ctx.db.get(args.inviteId);
    if (!invite) {
      throw new ConvexError("Calendar invitation not found.");
    }
    const [entry, friendship] = await Promise.all([
      ctx.db.get(invite.calendarEntryId),
      getFriendshipBetween(ctx, invite.senderId, user._id),
    ]);
    if (
      !canRespondToCalendarInvite({
        isRecipient: invite.recipientId === user._id,
        inviteStatus: invite.status,
        entryIsPersonal: entry?.source === "PERSONAL",
        entryOwnedBySender: entry?.createdById === invite.senderId,
        friendshipStatus:
          friendship?.status === "ACCEPTED"
            ? "ACCEPTED"
            : friendship
              ? "PENDING"
              : null,
      })
    ) {
      throw new ConvexError("This calendar invitation is no longer available.");
    }
    await ctx.db.patch(invite._id, {
      ...(entry && args.accept ? calendarSpan(entry) : {}),
      status: args.accept ? "ACCEPTED" : "DECLINED",
      respondedAt: Date.now(),
    });
    return null;
  },
});

export const removeSharedEntry = mutation({
  args: { inviteId: v.id("calendarInvites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const invite = await ctx.db.get(args.inviteId);
    if (!invite || invite.recipientId !== user._id || invite.status !== "ACCEPTED") {
      throw new ConvexError("Shared calendar entry not found.");
    }
    await ctx.db.patch(invite._id, { status: "DECLINED", respondedAt: Date.now() });
    return null;
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    allDay: v.optional(v.boolean()),
    tags: v.optional(v.array(v.string())),
    source: v.optional(calendarSourceValidator),
  },
  returns: v.id("calendarEntries"),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    if (args.source && args.source !== "PERSONAL") {
      throw new ConvexError(
        "Shared calendar entries must be created by their owning feature",
      );
    }

    const title = normalizeEventTitle(args.title);
    const description = normalizeOptionalEventDescription(args.description);
    if (!Number.isFinite(args.startAt) || (args.endAt !== undefined && !Number.isFinite(args.endAt))) {
      throw new ConvexError("Choose a valid start and end time");
    }
    if (args.endAt !== undefined && args.endAt <= args.startAt) {
      throw new ConvexError("End time must be after start time");
    }

    const entryId = await ctx.db.insert("calendarEntries", {
      title,
      description,
      location: args.location?.trim(),
      ...calendarSpan(args),
      allDay: args.allDay,
      tags: args.tags ?? ["personal"],
      source: "PERSONAL",
      createdById: user._id,
      createdAt: Date.now(),
    });

    return entryId;
  },
});

export const remove = mutation({
  args: { entryId: v.id("calendarEntries") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const entry = await ctx.db.get(args.entryId);
    if (!entry) throw new Error("Calendar entry not found");

    if (entry.source !== "PERSONAL" || entry.createdById !== user._id) {
      throw new Error("You can only delete your own personal entries");
    }

    const invites = await ctx.db
      .query("calendarInvites")
      .withIndex("by_calendarEntryId", (q) =>
        q.eq("calendarEntryId", args.entryId),
      );
    for await (const invite of invites) await ctx.db.delete(invite._id);
    await ctx.db.delete(args.entryId);
    return null;
  },
});

async function moveReminder(ctx: MutationCtx, entry: Doc<"calendarEntries">, startAt: number, endAt?: number) {
  if (entry.startAt === startAt && entry.endAt === endAt) return;
  const timing = calendarSpan({ startAt, endAt });
  await ctx.db.patch(entry._id, timing);
  // A reminder can be shared in several batches. Update every accepted
  // recipient atomically. Pending invitations take the current time on accept.
  for await (const invite of ctx.db.query("calendarInvites")
    .withIndex("by_calendarEntryId", q => q.eq("calendarEntryId", entry._id))) {
    if (invite.status === "ACCEPTED") await ctx.db.patch(invite._id, timing);
  }
}

/** Move an owned reminder without overwriting fields changed in another editor. */
export const reschedule = mutation({
  args: {
    entryId: v.id("calendarEntries"),
    expectedStartAt: v.number(),
    startAt: v.number(),
    endAt: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const entry = await ctx.db.get(args.entryId);
    if (!entry || entry.source !== "PERSONAL" || entry.createdById !== user._id) {
      throw new ConvexError("You can only edit your own personal entries");
    }
    if (entry.startAt !== args.expectedStartAt) {
      throw new ConvexError("This reminder changed. Please try again.");
    }
    if (!Number.isFinite(args.startAt)) throw new ConvexError("Choose a valid start time");
    let endAt = entry.endAt === undefined ? undefined : args.startAt + entry.endAt - entry.startAt;
    if (entry.allDay && entry.endAt !== undefined) {
      const originalStart = schoolDateParts(entry.startAt);
      const originalEnd = schoolDateParts(entry.endAt);
      const target = schoolDateParts(args.startAt);
      const days = (Date.UTC(originalEnd.year, originalEnd.month - 1, originalEnd.day) - Date.UTC(originalStart.year, originalStart.month - 1, originalStart.day)) / 86_400_000;
      const expectedEnd = schoolTimestamp({ ...target, day: target.day + days });
      if (days < 1 || schoolTimestamp(target) !== args.startAt || args.endAt !== expectedEnd) {
        throw new ConvexError("Choose a valid end time");
      }
      endAt = expectedEnd;
    }
    await moveReminder(ctx, entry, args.startAt, endAt);
    return null;
  },
});

export const update = mutation({
  args: {
    entryId: v.id("calendarEntries"),
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    allDay: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const entry = await ctx.db.get(args.entryId);
    if (!entry) throw new Error("Calendar entry not found");

    if (entry.source !== "PERSONAL" || entry.createdById !== user._id) {
      throw new Error("You can only edit your own personal entries");
    }

    const title = normalizeEventTitle(args.title);
    const description = normalizeOptionalEventDescription(args.description);
    if (!Number.isFinite(args.startAt) || (args.endAt !== undefined && !Number.isFinite(args.endAt))) {
      throw new ConvexError("Choose a valid start and end time");
    }
    if (args.endAt !== undefined && args.endAt <= args.startAt) {
      throw new ConvexError("End time must be after start time");
    }

    // Older callers may omit endAt. Preserve duration when moving a reminder.
    const endAt = args.endAt ?? (entry.endAt === undefined ? undefined : args.startAt + entry.endAt - entry.startAt);
    await moveReminder(ctx, entry, args.startAt, endAt);
    await ctx.db.patch(args.entryId, {
      title,
      description,
      location: args.location?.trim(),
      allDay: args.allDay ?? entry.allDay,
    });
    return null;
  },
});
