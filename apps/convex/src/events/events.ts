import { EVENT_MANAGER_ROLES, hasAnyRole } from "../../../shared/roles";
import { logAuditEvent } from "../audit/_lib";
import { ConvexError, v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query } from "../_generated/server";
import { getCurrentAppUser } from "../../lib/currentUser";
import { serializeEventDetail, serializeEvents, serializedEventDetailValidator, serializedEventValidator } from "./serialize";
import { publishEvent } from "./_publish";
import { getClubContext, getChannelViewerContext } from "../clubs/access";
import { activeClubSponsorIds, clearPendingApprovals } from "./approvals";
import {
  normalizeEventTitle,
  normalizeOptionalEventDescription,
} from "./contentValidation";

function isAdmin(user: Doc<"users">) {
  return hasAnyRole(user, EVENT_MANAGER_ROLES);
}

export const list = query({
  args: { clubId: v.optional(v.id("clubs")) },
  returns: v.array(serializedEventValidator),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const admin = isAdmin(user);

    let events = args.clubId
      ? admin
        ? await ctx.db
            .query("events")
            .withIndex("by_clubId", (q) => q.eq("clubId", args.clubId))
            .take(200)
        : await ctx.db
            .query("events")
            .withIndex("by_clubId_and_status", (q) =>
              q.eq("clubId", args.clubId).eq("status", "PUBLISHED"),
            )
            .take(200)
      : admin
        ? await ctx.db.query("events").withIndex("by_startAt").order("desc").take(200)
        : await ctx.db
            .query("events")
            .withIndex("by_status_and_startAt", (q) => q.eq("status", "PUBLISHED"))
            .order("desc")
            .take(200);

    events.sort((a, b) => a.startAt - b.startAt);

    return serializeEvents(ctx, events);
  },
});

/** The caller supplies displayed club IDs in batches of at most ten. */
export const nextForClubs = query({
  args: { clubIds: v.array(v.id("clubs")), from: v.number() },
  returns: v.array(v.object({ clubId: v.id("clubs"), title: v.string(), startAt: v.number() })),
  handler: async (ctx, { clubIds, from }) => {
    const user = await getCurrentAppUser(ctx);
    if (clubIds.length > 10) throw new ConvexError("At most ten clubs are allowed");
    const results = await Promise.all([...new Set(clubIds)].map(async (clubId) => {
      // A club left or closed while the page is open just drops out of the answer.
      const club = await ctx.db.get(clubId);
      if (!club?.isActive) return null;
      const context = await getChannelViewerContext(ctx, club, user);
      if (!context.isMember && !context.isSponsor) return null;
      const event = await ctx.db.query("events")
        .withIndex("by_clubId_and_status_and_startAt", q => q.eq("clubId", clubId).eq("status", "PUBLISHED").gte("startAt", from))
        .first();
      return event ? { clubId, title: event.title, startAt: event.startAt } : null;
    }));
    return results.filter((event) => event !== null);
  },
});

/** Small ascending preview for dashboard/agenda consumers. */
export const upcoming = query({
  args: { from: v.number(), to: v.number(), limit: v.number() },
  returns: v.array(serializedEventValidator),
  handler: async (ctx, args) => {
    await getCurrentAppUser(ctx);
    if (args.to < args.from) return [];
    const events = await ctx.db.query("events")
      .withIndex("by_status_and_startAt", (q) => q.eq("status", "PUBLISHED").gte("startAt", args.from).lte("startAt", args.to))
      .order("asc").take(Math.max(1, Math.min(20, Math.floor(args.limit))));
    return serializeEvents(ctx, events);
  },
});

export const get = query({
  args: { eventId: v.id("events") },
  returns: v.union(serializedEventDetailValidator, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const event = await ctx.db.get(args.eventId);
    if (!event) return null;

    const admin = isAdmin(user);
    if (
      event.status !== "PUBLISHED" &&
      !admin &&
      event.authorId !== user?._id
    ) {
      return null;
    }

    return serializeEventDetail(ctx, event);
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    clubId: v.optional(v.id("clubs")),
  },
  returns: v.id("events"),
  handler: async (ctx, args) => {
    const title = normalizeEventTitle(args.title);
    const description = normalizeOptionalEventDescription(args.description);
    const user = await getCurrentAppUser(ctx);
    const admin = isAdmin(user);
    const canCreateGeneral = admin;

    if (!args.clubId && !canCreateGeneral) {
      throw new ConvexError("Insufficient permissions to create general events");
    }

    let isSponsor = false;
    let canCreateClubEvent = false;
    if (args.clubId && !canCreateGeneral) {
      const clubId = args.clubId;
      const context = await getClubContext(ctx, clubId, user);
      isSponsor = context.isSponsor;
      canCreateClubEvent = context.permissions.createEvents;
    }

    const canCreate = canCreateGeneral || canCreateClubEvent;
    if (!canCreate) {
      throw new ConvexError("Insufficient permissions to create this event");
    }

    const status =
      admin || isSponsor || !args.clubId ? "PUBLISHED" : "PENDING_APPROVAL";

    // Only the club's active sponsors can approve, so without one a pending
    // event could never leave PENDING_APPROVAL.
    const clubId = args.clubId;
    const sponsorIds =
      clubId && status === "PENDING_APPROVAL"
        ? await activeClubSponsorIds(ctx, clubId)
        : [];
    if (status === "PENDING_APPROVAL" && sponsorIds.length === 0) {
      throw new ConvexError(
        "This club has no sponsor to approve events yet. Ask a staff member to add one.",
      );
    }

    const eventId = await ctx.db.insert("events", {
      authorId: user._id,
      clubId: args.clubId,
      categoryId: undefined,
      status,
      type: args.clubId ? "CLUB" : "GENERAL",
      title,
      description,
      location: args.location?.trim(),
      flyerUrl: undefined,
      startAt: args.startAt,
      endAt: args.endAt,
      registrationOpensAt: undefined,
      registrationClosesAt: undefined,
      allowedMajorPathways: [],
      allowedMinorPathways: [],
      requiredMajorWorkshopCount: 0,
      publishedAt: status === "PUBLISHED" ? Date.now() : undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    if (status === "PUBLISHED") {
      const event = await ctx.db.get(eventId);
      if (event) await publishEvent(ctx, event);
    }

    for (const sponsorId of sponsorIds) {
      await ctx.db.insert("eventApprovals", {
        eventId,
        sponsorId,
        status: "PENDING",
        createdAt: Date.now(),
      });
    }

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "EVENT_CREATED",
      entityId: eventId,
    });

    return eventId;
  },
});

export const cancel = mutation({
  args: { eventId: v.id("events") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error("Event not found");

    const admin = isAdmin(user);
    if (event.authorId !== user._id && !admin) {
      throw new Error("Cannot cancel this event");
    }
    // Also clears approval requests left by cancellations made before this
    // cleanup existed.
    await clearPendingApprovals(ctx, args.eventId);
    if (event.status === "CANCELLED") return null;

    await ctx.db.patch(args.eventId, {
      status: "CANCELLED",
      updatedAt: Date.now(),
    });

    const calendarRows = await ctx.db
      .query("calendarEntries")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .collect();
    for (const row of calendarRows) {
      await ctx.db.delete(row._id);
    }

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "EVENT_CANCELLED",
      entityId: args.eventId,
    });
    return null;
  },
});
