import { isAdmin, isStudent } from "../../../shared/roles";
import { ConvexError, v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import {
  summarizeWrappedStatus,
  WRAPPED_SCHEMA_VERSION,
  type StudentSnapshotStatus,
} from "../../../shared/wrapped-status";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { internalMutation, mutation, query } from "../_generated/server";
import { internal } from "../_generated/api";
import { getCurrentAppUser, getMaybeCurrentAppUser } from "../../lib/currentUser";
import {
  wrappedSummaryValidator,
  type WrappedSummary,
  dailyMessageActivity,
  extractTopWord,
  longestMessageStreak,
  PATHWAY_META,
} from "./_lib";
import {
  schoolDateKey,
  schoolHour,
  schoolYearLabel,
  schoolYearRange,
} from "../../../shared/school-time";
import { FLEX_CREDITS_REQUIRED_PER_YEAR, flexAttendancesInRange } from "../flexFriday/_credits";
import { wrappedAvailability } from "../../../shared/wrapped-window";
import type { Pathway } from "../validators";


const availabilityValidator = v.object({
  open: v.boolean(),
  schoolYear: v.number(),
  schoolYearLabel: v.string(),
  opensAt: v.string(),
  closesAt: v.string(),
  secondsUntilOpen: v.number(),
});

const SNAPSHOT_BATCH_SIZE = 10;
const MAX_PATHWAY_PEER_SCAN = 500;
const LEGACY_STATUS_LIMIT = 5_000;

type PathwayStudentCounts = Record<Pathway, number>;

const pathwayStudentCountsValidator = v.object({
  INFORMATION_TECHNOLOGY: v.number(),
  HEALTH_SCIENCE: v.number(),
  ENGINEERING: v.number(),
});

/**
 * Counts active students per major. A snapshot run reads the roster once and
 * carries these totals between batches; reading it again for every student
 * made each run quadratic in the number of students.
 */
async function countActiveStudentsByPathway(
  ctx: QueryCtx | MutationCtx,
): Promise<PathwayStudentCounts> {
  const students = await ctx.db
    .query("users")
    .withIndex("by_isStudent_and_lastName_and_firstName", (q) =>
      q.eq("isStudent", true),
    )
    .take(MAX_PATHWAY_PEER_SCAN);
  const counts: PathwayStudentCounts = {
    INFORMATION_TECHNOLOGY: 0,
    HEALTH_SCIENCE: 0,
    ENGINEERING: 0,
  };
  for (const student of students) {
    if (student.isActive && student.major) counts[student.major] += 1;
  }
  return counts;
}

/** Other active students who share `user`'s major. */
function pathwayPeerCount(user: Doc<"users">, counts: PathwayStudentCounts) {
  if (!user.major) return 0;
  const countsSelf = user.isStudent && user.isActive;
  return Math.max(counts[user.major] - (countsSelf ? 1 : 0), 0);
}

async function buildSummaryForUser(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  startYear: number,
  pathwayCounts?: PathwayStudentCounts,
): Promise<WrappedSummary> {
  const { start, end } = schoolYearRange(startYear);
  const label = schoolYearLabel(startYear);

  const user = await ctx.db.get(userId);
  if (!user) throw new ConvexError("User not found");

  const userMessages = await ctx.db
    .query("clubChannelMessages")
    .withIndex("by_authorId_and_createdAt", (q) =>
      q.eq("authorId", userId).gte("createdAt", start).lte("createdAt", end),
    )
    .take(5000);

  const messagesSent = userMessages.length;
  const channelsEngaged = new Set(userMessages.map((m) => m.channelId)).size;

  const hourCounts = new Array<number>(24).fill(0);
  const dayCounts = new Map<string, number>();
  let longestMessageChars = 0;
  const channelCounts = new Map<Id<"clubChannels">, number>();

  for (const m of userMessages) {
    hourCounts[schoolHour(m.createdAt)] += 1;
    const dk = schoolDateKey(m.createdAt);
    dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
    if (m.body.length > longestMessageChars) longestMessageChars = m.body.length;
    channelCounts.set(m.channelId, (channelCounts.get(m.channelId) ?? 0) + 1);
  }

  let peakHour: WrappedSummary["peakHour"] = null;
  if (messagesSent > 0) {
    let bestHour = 0;
    for (let h = 1; h < 24; h++) {
      if (hourCounts[h] > hourCounts[bestHour]) bestHour = h;
    }
    peakHour = { hour: bestHour, messages: hourCounts[bestHour] };
  }

  let mostActiveDay: WrappedSummary["mostActiveDay"] = null;
  for (const [date, n] of dayCounts) {
    if (!mostActiveDay || n > mostActiveDay.messages) {
      mostActiveDay = { date, messages: n };
    }
  }

  const longestStreak = longestMessageStreak(
    userMessages.map((m) => new Date(m.createdAt)),
  );
  const mostUsedWord = extractTopWord(userMessages.map((m) => m.body));

  const friendships = await ctx.db
    .query("studentScheduleFriends")
    .withIndex("by_requesterId_and_status_and_acceptedAt", (q) =>
      q.eq("requesterId", userId).eq("status", "ACCEPTED"),
    )
    .take(500);
  const friendshipsReverse = await ctx.db
    .query("studentScheduleFriends")
    .withIndex("by_addresseeId_and_status_and_acceptedAt", (q) =>
      q.eq("addresseeId", userId).eq("status", "ACCEPTED"),
    )
    .take(500);
  const friends =
    friendships.filter((f) => (f.acceptedAt ?? 0) >= start && (f.acceptedAt ?? 0) <= end)
      .length +
    friendshipsReverse.filter(
      (f) => (f.acceptedAt ?? 0) >= start && (f.acceptedAt ?? 0) <= end,
    ).length;

  const clubMemberships = await ctx.db
    .query("clubMembers")
    .withIndex("by_userId_and_joinedAt", (q) => q.eq("userId", userId))
    .take(200);
  const clubs = clubMemberships.filter((m) => m.joinedAt <= end).length;

  const creditedAttendances = await flexAttendancesInRange(
    ctx,
    userId,
    { start, end },
    { presentOnly: true, limit: 500 },
  );
  const flexCredits = creditedAttendances.length;
  let pathwayFlexCredits = 0;
  if (user.major) {
    for (const { attendance } of creditedAttendances) {
      const workshop = await ctx.db.get(attendance.workshopId);
      if (workshop?.targetMajorPathways.includes(user.major)) {
        pathwayFlexCredits += 1;
      }
    }
  }

  const pathwayPeers = user.major
    ? pathwayPeerCount(
        user,
        pathwayCounts ?? (await countActiveStudentsByPathway(ctx)),
      )
    : 0;

  let topChannel: WrappedSummary["topChannel"] = null;
  let topChannelId: Id<"clubChannels"> | null = null;
  let topCount = 0;
  for (const [channelId, count] of channelCounts) {
    if (count > topCount) {
      topCount = count;
      topChannelId = channelId;
    }
  }
  if (topChannelId) {
    const channel = await ctx.db.get(topChannelId);
    if (channel) {
      const club = await ctx.db.get(channel.clubId);
      if (club) {
        topChannel = {
          channelId: topChannelId,
          channelName: channel.name,
          clubId: channel.clubId,
          clubName: club.name,
          messages: topCount,
        };
      }
    }
  }

  const mentionCounts = new Map<Id<"users">, number>();
  for (const message of userMessages) {
    const mentions = await ctx.db
      .query("clubChannelMessageMentions")
      .withIndex("by_messageId_and_userId", (q) => q.eq("messageId", message._id))
      .take(50);
    for (const mention of mentions) {
      if (!mention.userId) continue;
      mentionCounts.set(
        mention.userId,
        (mentionCounts.get(mention.userId) ?? 0) + 1,
      );
    }
  }
  let topMentioned: WrappedSummary["topMentioned"] = null;
  for (const [mentionedId, mentions] of mentionCounts) {
    if (!topMentioned || mentions > topMentioned.mentions) {
      const target = await ctx.db.get(mentionedId);
      if (target) {
        topMentioned = {
          userId: mentionedId,
          firstName: target.firstName,
          lastName: target.lastName,
          preferredName: target.preferredName,
          mentions,
        };
      }
    }
  }

  const emojiCounts = new Map<string, number>();
  let reactionsReceived = 0;
  for (const message of userMessages) {
    const reactions = await ctx.db
      .query("clubChannelMessageReactions")
      .withIndex("by_messageId_and_createdAt", (q) => q.eq("messageId", message._id))
      .take(100);
    reactionsReceived += reactions.length;
    for (const reaction of reactions) {
      emojiCounts.set(reaction.emoji, (emojiCounts.get(reaction.emoji) ?? 0) + 1);
    }
  }
  let topEmoji: WrappedSummary["topEmoji"] = null;
  for (const [emoji, count] of emojiCounts) {
    if (!topEmoji || count > topEmoji.count) topEmoji = { emoji, count };
  }

  const major = user.major ?? null;
  const minor = user.minor ?? null;
  const pathway: WrappedSummary["pathway"] = {
    major,
    minor,
    lanyardColor: major ? PATHWAY_META[major].lanyard : null,
    label: major ? PATHWAY_META[major].label : null,
    peers: pathwayPeers,
  };

  return {
    userId,
    schoolYearStart: startYear,
    schoolYearLabel: label,
    rangeStart: new Date(start).toISOString(),
    rangeEnd: new Date(end).toISOString(),
    dailyActivity: dailyMessageActivity(userMessages.map((message) => message.createdAt)),
    messagesSent,
    channelsEngaged,
    friends,
    clubs,
    flexCredits,
    flexCreditsRequired: FLEX_CREDITS_REQUIRED_PER_YEAR,
    pathwayFlexCredits,
    topChannel,
    topMentioned,
    pathway,
    mostUsedWord,
    peakHour,
    longestStreak,
    mostActiveDay,
    reactionsReceived,
    topEmoji,
    longestMessageChars,
  };
}

async function storeSnapshot(
  ctx: MutationCtx,
  userId: Id<"users">,
  summary: WrappedSummary,
) {
  const now = Date.now();
  const existing = await ctx.db
    .query("wrappedSnapshots")
    .withIndex("by_userId_and_schoolYearStart", (q) =>
      q.eq("userId", userId).eq("schoolYearStart", summary.schoolYearStart),
    )
    .unique();

  const row = {
    userId,
    schoolYearStart: summary.schoolYearStart,
    schoolYearLabel: summary.schoolYearLabel,
    rangeStart: new Date(summary.rangeStart).getTime(),
    rangeEnd: new Date(summary.rangeEnd).getTime(),
    schemaVersion: WRAPPED_SCHEMA_VERSION,
    summary,
    messagesSent: summary.messagesSent,
    channelsEngaged: summary.channelsEngaged,
    friends: summary.friends,
    clubs: summary.clubs,
    flexCredits: summary.flexCredits,
    pathwayFlexCredits: summary.pathwayFlexCredits,
    reactionsReceived: summary.reactionsReceived,
    longestStreak: summary.longestStreak,
    generatedAt: now,
  };

  if (existing) {
    await ctx.db.patch(existing._id, row);
  } else {
    await ctx.db.insert("wrappedSnapshots", row);
  }
}

export const availability = query({
  args: {},
  returns: availabilityValidator,
  handler: async () => {
    const now = new Date();
    const a = wrappedAvailability(now);
    return {
      open: a.open,
      schoolYear: a.schoolYear,
      schoolYearLabel: schoolYearLabel(a.schoolYear),
      opensAt: a.opensAt.toISOString(),
      closesAt: a.closesAt.toISOString(),
      secondsUntilOpen: Math.round((a.opensAt.getTime() - now.getTime()) / 1000),
    };
  },
});

export const getMine = query({
  args: { schoolYear: v.optional(v.number()) },
  returns: v.union(wrappedSummaryValidator, v.null()),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return null;
    const now = new Date();
    const window = wrappedAvailability(now);
    const isAdminUser = isAdmin(user.roles);

    if (!window.open && !isAdminUser) {
      throw new ConvexError({
        message: "Wrapped opens in May.",
        code: "WRAPPED_CLOSED",
        opensAt: window.opensAt.toISOString(),
        closesAt: window.closesAt.toISOString(),
        schoolYear: window.schoolYear,
      });
    }

    const startYear = args.schoolYear ?? window.schoolYear;
    const existing = await ctx.db
      .query("wrappedSnapshots")
      .withIndex("by_userId_and_schoolYearStart", (q) =>
        q.eq("userId", user._id).eq("schoolYearStart", startYear),
      )
      .unique();

    if (existing && existing.schemaVersion === WRAPPED_SCHEMA_VERSION) {
      const summary = existing.summary;
      if (!summary.topMentioned) return summary;
      const personId = ctx.db.normalizeId("users", summary.topMentioned.userId);
      const person = personId ? await ctx.db.get(personId) : null;
      return person ? {
        ...summary,
        topMentioned: {
          ...summary.topMentioned,
          firstName: person.firstName,
          lastName: person.lastName,
          preferredName: person.preferredName,
        },
      } : summary;
    }

    const summary = await buildSummaryForUser(ctx, user._id, startYear);
    return summary;
  },
});

function studentSnapshotStatus(
  snapshot?: Doc<"wrappedSnapshots"> | null,
): StudentSnapshotStatus {
  return {
    state: !snapshot ? "missing" : snapshot.schemaVersion === WRAPPED_SCHEMA_VERSION ? "current" : "stale",
    generatedAt: snapshot?.generatedAt ?? null,
  };
}

async function readStudentSnapshotStatus(ctx: QueryCtx, studentId: Id<"users">, schoolYear: number) {
  const snapshot = await ctx.db.query("wrappedSnapshots")
    .withIndex("by_userId_and_schoolYearStart", (q) =>
      q.eq("userId", studentId).eq("schoolYearStart", schoolYear),
    )
    .unique();
  return { studentId, ...studentSnapshotStatus(snapshot) };
}

export const snapshotStatusPage = query({
  args: { schoolYear: v.number(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(v.object({
    studentId: v.id("users"),
    state: v.union(v.literal("current"), v.literal("stale"), v.literal("missing")),
    generatedAt: v.union(v.number(), v.null()),
  })),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !isAdmin(user.roles)) return { page: [], isDone: true, continueCursor: "" };
    const page = await ctx.db.query("users")
      .withIndex("by_isStudent_and_lastName_and_firstName", (q) => q.eq("isStudent", true))
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(args.paginationOpts.numItems, 50)),
        maximumRowsRead: Math.min(args.paginationOpts.maximumRowsRead ?? 120, 120),
      });
    return {
      ...page,
      page: await Promise.all(
        page.page.filter((student) => student.isActive && isStudent(student))
          .map((student) => readStudentSnapshotStatus(ctx, student._id, args.schoolYear)),
      ),
    };
  },
});

// Keep the status shape for older mobile builds. Current clients spread these
// indexed student lookups across transactions with snapshotStatusPage.
export const snapshotStatus = query({
  args: { schoolYear: v.number() },
  returns: v.object({
    schoolYear: v.number(),
    schemaVersion: v.number(),
    eligibleUsers: v.number(),
    generated: v.number(),
    stale: v.number(),
    missing: v.number(),
    latestGeneratedAt: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !isAdmin(user.roles)) return summarizeWrappedStatus(args.schoolYear, []);
    const [roster, snapshots] = await Promise.all([
      ctx.db.query("users")
        .withIndex("by_isStudent_and_lastName_and_firstName", (q) => q.eq("isStudent", true))
        .take(LEGACY_STATUS_LIMIT + 1),
      ctx.db.query("wrappedSnapshots")
        .withIndex("by_schoolYearStart", (q) => q.eq("schoolYearStart", args.schoolYear))
        .take(LEGACY_STATUS_LIMIT + 1),
    ]);
    if (roster.length > LEGACY_STATUS_LIMIT || snapshots.length > LEGACY_STATUS_LIMIT) {
      throw new ConvexError("This roster requires paged Wrapped status. Use the current app to continue.");
    }
    const byStudent = new Map(snapshots.map((snapshot) => [snapshot.userId, snapshot]));
    return summarizeWrappedStatus(
      args.schoolYear,
      roster.filter((student) => student.isActive && isStudent(student))
        .map((student) => studentSnapshotStatus(byStudent.get(student._id))),
    );
  },
});

export const generateSnapshots = mutation({
  args: {
    schoolYear: v.number(),
    refresh: v.optional(v.boolean()),
    userIds: v.optional(v.array(v.id("users"))),
  },
  returns: v.object({
    schoolYear: v.number(),
    schemaVersion: v.number(),
    requested: v.number(),
    generated: v.number(),
    skipped: v.number(),
    queued: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    if (!isAdmin(user.roles)) {
      throw new ConvexError("Admin access required");
    }

    await ctx.scheduler.runAfter(0, internal.wrapped.snapshots.runSnapshotBatch, {
      schoolYear: args.schoolYear,
      refresh: args.refresh ?? false,
      userIds: args.userIds,
    });

    return {
      schoolYear: args.schoolYear,
      schemaVersion: WRAPPED_SCHEMA_VERSION,
      requested: args.userIds?.length ?? 0,
      generated: 0,
      skipped: 0,
      queued: true,
    };
  },
});

/**
 * Builds a bounded set of snapshots, then schedules the next batch. This is
 * intentionally internal: an admin can start a run, but only the backend
 * advances it, so the record is created for every eligible student instead of
 * stopping at an arbitrary first page.
 */
export const runSnapshotBatch = internalMutation({
  args: {
    schoolYear: v.number(),
    refresh: v.boolean(),
    cursor: v.optional(v.string()),
    offset: v.optional(v.number()),
    userIds: v.optional(v.array(v.id("users"))),
    pathwayCounts: v.optional(pathwayStudentCountsValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const selectedIds = args.userIds;
    const offset = args.offset ?? 0;
    const pathwayCounts =
      args.pathwayCounts ?? (await countActiveStudentsByPathway(ctx));
    let nextCursor: string | null = null;
    let students: Doc<"users">[];

    if (selectedIds) {
      const selected = selectedIds.slice(offset, offset + SNAPSHOT_BATCH_SIZE);
      students = (await Promise.all(selected.map((userId) => ctx.db.get(userId))))
        .filter((user): user is Doc<"users"> => user !== null);
    } else {
      const page = await ctx.db
        .query("users")
        .withIndex("by_isStudent_and_lastName_and_firstName", (q) =>
          q.eq("isStudent", true),
        )
        .paginate({ cursor: args.cursor ?? null, numItems: SNAPSHOT_BATCH_SIZE });
      students = page.page;
      nextCursor = page.isDone ? null : page.continueCursor;
    }

    for (const student of students) {
      if (!student.isActive || !isStudent(student)) continue;
      if (!args.refresh) {
        const existing = await ctx.db
          .query("wrappedSnapshots")
          .withIndex("by_userId_and_schoolYearStart", (q) =>
            q.eq("userId", student._id).eq("schoolYearStart", args.schoolYear),
          )
          .unique();
        if (existing?.schemaVersion === WRAPPED_SCHEMA_VERSION) continue;
      }
      await storeSnapshot(
        ctx,
        student._id,
        await buildSummaryForUser(
          ctx,
          student._id,
          args.schoolYear,
          pathwayCounts,
        ),
      );
    }

    if (selectedIds && offset + SNAPSHOT_BATCH_SIZE < selectedIds.length) {
      await ctx.scheduler.runAfter(0, internal.wrapped.snapshots.runSnapshotBatch, {
        schoolYear: args.schoolYear,
        refresh: args.refresh,
        userIds: selectedIds,
        offset: offset + SNAPSHOT_BATCH_SIZE,
        pathwayCounts,
      });
    } else if (nextCursor) {
      await ctx.scheduler.runAfter(0, internal.wrapped.snapshots.runSnapshotBatch, {
        schoolYear: args.schoolYear,
        refresh: args.refresh,
        cursor: nextCursor,
        pathwayCounts,
      });
    }
    return null;
  },
});

/**
 * Refreshes every active student's snapshot overnight, but only while Wrapped
 * is open. A full refresh reads each student's whole year of messages, so
 * running it every day of the year spent gigabytes of database I/O on
 * snapshots nobody could see. Outside the window, `getMine` still builds a
 * live summary for admins who preview it.
 */
export const refreshCurrentSchoolYear = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const window = wrappedAvailability(new Date());
    if (!window.open) return null;
    await ctx.scheduler.runAfter(0, internal.wrapped.snapshots.runSnapshotBatch, {
      schoolYear: window.schoolYear,
      refresh: true,
    });
    return null;
  },
});
