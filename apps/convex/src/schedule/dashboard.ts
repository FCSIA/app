import { ConvexError, v } from "convex/values";
import { isStudent } from "../../../shared/roles";
import { query, mutation } from "../_generated/server";
import { getCurrentAppUser, getMaybeCurrentAppUser } from "../../lib/currentUser";
import {
  serializeScheduleForUser,
  scheduleRevision,
  serializeBlock,
  serializeUser,
  studentVisibility,
  scheduleDashboardValidator,
  scheduleEntryInputValidator,
  studentScheduleRecordValidator,
  normalizeScheduleEntries,
  normalizeScheduleClassName,
  requireStudentUser,
} from "./_lib";
import { logAuditEvent } from "../audit/_lib";
import { Id, Doc } from "../_generated/dataModel";
import {
  enqueueFriendScheduleChangeNotifications,
  scheduleMateriallyChanged,
  type MaterialScheduleSnapshot,
} from "./scheduleChangeNotifications";
import { scheduleLunchPeriodValidator } from "../validators";
import { resolveLunchPeriod, schoolDateKey } from "../../../shared/school-time";
import {
  assertNoLunchCourseConflict,
  normalizeDateKey,
  resolveSchoolDay,
} from "./dayResolver";
import { loadDayPlanSource, loadScheduleSettings } from "./dayPlans";

export const nearestSchoolDay = query({
  args: { dateKey: v.string(), direction: v.union(v.literal(-1), v.literal(1)) },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { dateKey, direction }) => {
    if (!await getMaybeCurrentAppUser(ctx)) return null;
    const settings = await loadScheduleSettings(ctx);
    const yearStart = settings?.academicYearStartDateKey;
    const yearEnd = settings?.academicYearEndDateKey;
    if (!yearStart || !yearEnd) return null;
    const start = normalizeDateKey(dateKey);
    const date = new Date(`${start}T12:00:00.000Z`);
    for (let offset = 0; offset < 120; offset++) {
      date.setUTCDate(date.getUTCDate() + direction);
      const candidate = date.toISOString().slice(0, 10);
      if ((direction === 1 && candidate > yearEnd) || (direction === -1 && candidate < yearStart)) break;
      const day = await loadDayPlanSource(ctx, candidate, settings);
      if (day.blocks.length > 0) return candidate;
    }
    return null;
  },
});

export const get = query({
  args: { dateKey: v.optional(v.string()) },
  returns: scheduleDashboardValidator,
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    const viewerIsStudent = user ? isStudent(user) : false;
    const dateKey = args.dateKey
      ? normalizeDateKey(args.dateKey)
      : schoolDateKey();

    const [mySchedule, blocks, dayPlanSource] = await Promise.all([
      viewerIsStudent && user ? serializeScheduleForUser(ctx, user._id) : Promise.resolve(null),
      ctx.db.query("schoolDayBlocks").take(250),
      loadDayPlanSource(ctx, dateKey),
    ]);
    const resolved = resolveSchoolDay({
      dateKey,
      lunchPeriod: mySchedule ? mySchedule.lunchPeriod : null,
      entries: mySchedule?.entries ?? [],
      regularBlocks:
        dayPlanSource.source === "DATE_OVERRIDE" ? [] : dayPlanSource.blocks,
      override:
        dayPlanSource.source === "DATE_OVERRIDE"
          ? { name: dayPlanSource.name, blocks: dayPlanSource.blocks }
          : null,
    });

    const friends = [];
    const incomingRequests = [];
    const outgoingRequests = [];

    if (viewerIsStudent && user) {
      const outgoing = await ctx.db
        .query("studentScheduleFriends")
        .withIndex("by_requesterId_and_status_and_acceptedAt", (q) =>
          q.eq("requesterId", user._id),
        )
        .take(500);
      const incoming = await ctx.db
        .query("studentScheduleFriends")
        .withIndex("by_addresseeId_and_status_and_acceptedAt", (q) =>
          q.eq("addresseeId", user._id),
        )
        .take(500);

      for (const friendship of [...outgoing, ...incoming]) {
        const otherUserId =
          friendship.requesterId === user._id
            ? friendship.addresseeId
            : friendship.requesterId;
        const other = await ctx.db.get(otherUserId);
        if (!other || !other.isActive || !isStudent(other)) continue;

        if (friendship.status === "PENDING") {
          const request = {
            id: friendship._id,
            user: serializeUser(other),
            createdAt: new Date(friendship.createdAt).toISOString(),
          };
          if (friendship.addresseeId === user._id) incomingRequests.push(request);
          else outgoingRequests.push(request);
          continue;
        }

        const otherSchedule = await serializeScheduleForUser(ctx, other._id);
        const visibility = studentVisibility(otherSchedule);
        friends.push({
          id: friendship._id,
          user: serializeUser(other),
          visibility,
          schedule: visibility === "PUBLIC" ? otherSchedule : null,
        });
      }
    }

    friends.sort(
      (left, right) =>
        left.user.lastName.localeCompare(right.user.lastName) ||
        left.user.firstName.localeCompare(right.user.firstName),
    );

    return {
      mySchedule,
      blocks: blocks.map(serializeBlock).sort(
        (left, right) =>
          left.weekday.localeCompare(right.weekday) ||
          left.startTime.localeCompare(right.startTime),
      ),
      resolvedDay: {
        ...resolved,
        calendarSetupRequired: dayPlanSource.calendarSetupRequired,
        name: dayPlanSource.name,
        source: dayPlanSource.source,
        sourceId: dayPlanSource.sourceId,
        sourceTemplateId: dayPlanSource.sourceTemplateId,
      },
      friends,
      incomingRequests,
      outgoingRequests,
    };
  },
});

/**
 * The dashboard only needs the resolved school day. Keep the schedule editor's
 * friends, requests, and raw block payload out of that hot subscription.
 */
export const getDay = query({
  args: { dateKey: v.string() },
  returns: scheduleDashboardValidator.fields.resolvedDay.extend({
    hasPersonalSchedule: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    const dateKey = normalizeDateKey(args.dateKey);
    const mySchedule = user && isStudent(user)
      ? await serializeScheduleForUser(ctx, user._id)
      : null;
    const dayPlanSource = await loadDayPlanSource(ctx, dateKey);
    const resolved = resolveSchoolDay({
      dateKey,
      lunchPeriod: mySchedule?.lunchPeriod ?? null,
      entries: mySchedule?.entries ?? [],
      regularBlocks:
        dayPlanSource.source === "DATE_OVERRIDE" ? [] : dayPlanSource.blocks,
      override:
        dayPlanSource.source === "DATE_OVERRIDE"
          ? { name: dayPlanSource.name, blocks: dayPlanSource.blocks }
          : null,
    });

    return {
      ...resolved,
      calendarSetupRequired: dayPlanSource.calendarSetupRequired,
      name: dayPlanSource.name,
      source: dayPlanSource.source,
      sourceId: dayPlanSource.sourceId,
      sourceTemplateId: dayPlanSource.sourceTemplateId,
      hasPersonalSchedule: mySchedule !== null,
    };
  },
});

export const save = mutation({
  args: {
    expectedRevision: v.union(v.string(), v.null()),
    isPublic: v.boolean(),
    lunchPeriod: v.optional(scheduleLunchPeriodValidator),
    entries: v.array(scheduleEntryInputValidator),
  },
  returns: v.union(studentScheduleRecordValidator, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireStudentUser(user);
    const entries = normalizeScheduleEntries(args.entries);
    const existing = await ctx.db
      .query("studentSchedules")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (args.expectedRevision !== (existing ? scheduleRevision(existing) : null)) {
      throw new ConvexError("Your saved schedule changed. Review the latest schedule before saving again.");
    }
    const now = Math.max(Date.now(), (existing?.updatedAt ?? 0) + 1);
    const lunchPeriod =
      args.lunchPeriod ??
      existing?.lunchPeriod ??
      resolveLunchPeriod(undefined, entries);
    if (!lunchPeriod) {
      throw new ConvexError(
        "Choose either Period 4 or Period 5 for lunch before saving.",
      );
    }
    assertNoLunchCourseConflict(entries, lunchPeriod);

    const coursesById = new Map<Id<"courses">, Doc<"courses">>();
    for (const entry of entries) {
      normalizeScheduleClassName(entry.className);
      if (!entry.courseId) continue;
      const course = await ctx.db.get(entry.courseId);
      if (!course) throw new ConvexError("One or more selected courses were not found.");
      coursesById.set(entry.courseId, course);
    }

    const oldEntries = existing
      ? await ctx.db
          .query("studentScheduleEntries")
          .withIndex("by_scheduleId_and_weekday_and_periodNumber", (q) =>
            q.eq("scheduleId", existing._id),
          )
          .take(60)
      : [];
    const resolvedEntries = entries.map((entry) => ({
      ...entry,
      className: entry.courseId
        ? coursesById.get(entry.courseId)!.title
        : normalizeScheduleClassName(entry.className),
    }));
    const previousSnapshot: MaterialScheduleSnapshot | null = existing
      ? {
          isPublic: existing.isPublic,
          lunchPeriod:
            existing.lunchPeriod ?? resolveLunchPeriod(undefined, oldEntries),
          entries: oldEntries.map(({ weekday, periodNumber, courseId, className }) => ({
            weekday,
            periodNumber,
            courseId,
            className,
          })),
        }
      : null;
    const nextSnapshot: MaterialScheduleSnapshot = {
      isPublic: args.isPublic,
      lunchPeriod,
      entries: resolvedEntries,
    };
    if (existing && !scheduleMateriallyChanged(previousSnapshot, nextSnapshot)) {
      return await serializeScheduleForUser(ctx, user._id);
    }
    const scheduleId =
      existing?._id ??
      (await ctx.db.insert("studentSchedules", {
        userId: user._id,
        isPublic: args.isPublic,
        lunchPeriod,
        createdAt: now,
        updatedAt: now,
      }));

    if (existing) {
      await ctx.db.patch(existing._id, {
        isPublic: args.isPublic,
        lunchPeriod,
        updatedAt: now,
      });
    }

    for (const entry of oldEntries) {
      await ctx.db.delete(entry._id);
    }

    for (const entry of resolvedEntries) {
      await ctx.db.insert("studentScheduleEntries", {
        scheduleId,
        userId: user._id,
        courseId: entry.courseId,
        weekday: entry.weekday,
        periodNumber: entry.periodNumber,
        className: entry.className,
        createdAt: now,
        updatedAt: now,
      });
    }

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "schedule.updated",
      entityId: scheduleId,
      meta: {
        userId: user._id,
        isPublic: args.isPublic,
        lunchPeriod,
        entryCount: entries.length,
      },
    });

    await enqueueFriendScheduleChangeNotifications(ctx, {
      user,
      previous: previousSnapshot,
      next: nextSnapshot,
      scheduleUpdatedAt: now,
    });

    return await serializeScheduleForUser(ctx, user._id);
  },
});
