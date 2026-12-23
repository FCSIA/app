import { userSummary } from "../summaries";
import { clubChannelHref } from "../../../shared/routes";
import { STAFF_ROLES } from "../../../shared/roles";
import { mergedStream, stream } from "convex-helpers/server/stream";
import schema from "../schema";
import { AUDIT_ACTIONS, AUDIT_CATEGORIES, AUDIT_ENTITY_TYPES, auditActionInfo, auditEntityKey, auditCategory, isFlexAudit, type AuditCategory } from "../../../shared/audit";
import { auditByActor, auditByCategory, auditIndexReady } from "./_aggregates";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  viewerWithRoles,
} from "../../lib/currentUser";
import {
  auditEventValidator,
  auditPageValidator,
  auditEventSerializer,
  toAuditEvent,
  toAuditEvents,
} from "./_lib";

import { auditFilters, auditMatcher, auditRecordMatcher } from "./_filters";
import { workshopFromCancellation } from "./_context";

const auditFilterOptionsValidator = v.object({
  actions: v.array(v.string()),
  entityTypes: v.array(v.string()),
});

const entityPreviewValidator = v.object({
  kind: v.string(),
  title: v.string(),
  subtitle: v.union(v.string(), v.null()),
  body: v.union(v.string(), v.null()),
  href: v.union(v.string(), v.null()),
  hrefLabel: v.union(v.string(), v.null()),
  fields: v.array(v.object({ label: v.string(), value: v.string() })),
});

function metaRecord(meta: unknown): Record<string, unknown> {
  return typeof meta === "object" && meta !== null && !Array.isArray(meta)
    ? (meta as Record<string, unknown>)
    : {};
}

/** Resolves the current context of whiteboard audit rows for reviewers. */
async function resolveEntityPreview(ctx: QueryCtx, row: Doc<"auditEvents">) {
  if (row.entityType !== "ClubWhiteboard" || !row.entityId) return null;
  const boardId = ctx.db.normalizeId("clubWhiteboards", row.entityId);
  const board = boardId ? await ctx.db.get(boardId) : null;
  if (!board) return null;
  const [club, channel] = await Promise.all([
    ctx.db.get(board.clubId),
    ctx.db.get(board.channelId),
  ]);
  const meta = metaRecord(row.meta);
  const changes = Array.isArray(meta.changes) ? meta.changes : [];
  const text = changes
    .map((change) => metaRecord(change).textPreview)
    .filter(
      (value): value is string =>
        typeof value === "string" && value.trim() !== "",
    )
    .join("\n");
  const count = (key: string) =>
    typeof meta[key] === "number" ? String(meta[key]) : "0";
  return {
    kind: "whiteboard",
    title: `“${board.title}”`,
    subtitle: [club?.name, channel ? `#${channel.name}` : "deleted channel"]
      .filter(Boolean)
      .join(" · "),
    body: text || null,
    href: channel
      ? clubChannelHref(board.clubId, board.channelId, { whiteboardId: board._id })
      : null,
    hrefLabel: channel ? "Open whiteboard" : null,
    fields:
      row.action === "CLUB_WHITEBOARD_EDITED" ||
      row.action === "CLUB_WHITEBOARD_RESTORED"
        ? [
            { label: "Created", value: count("created") },
            { label: "Updated", value: count("updated") },
            { label: "Deleted", value: count("deleted") },
            { label: "Restored", value: count("restored") },
          ]
        : [],
  };
}

// Actor autocomplete has no cursor UI. Use the name/ID index directly so a
// person beyond the first roster scan can still be suggested.
export const suggestActors = query({
  args: { search: v.string(), limit: v.number() },
  returns: v.array(schema.doc("users").pick("_id", "firstName", "lastName", "preferredName", "avatarUrl", "uniqueId")),
  handler: async (ctx, args) => {
    if (!await viewerWithRoles(ctx, STAFF_ROLES)) return [];
    const text = args.search.trim().toLowerCase();
    if (text.length > 500 || !Number.isFinite(args.limit)) return [];
    const limit = Math.max(1, Math.min(10, Math.floor(args.limit)));
    const people = text
      ? await ctx.db.query("users").withSearchIndex("search_users", q => q.search("searchText", text)).take(limit)
      : await ctx.db.query("users").withIndex("by_lastName_and_firstName").take(limit);
    return people.map(person => userSummary(person, "uniqueId"));
  },
});

export const list = query({
  args: { limit: v.optional(v.number()), ...auditFilters },
  returns: v.array(auditEventValidator),
  handler: async (ctx, args) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer)
      return [];
    const matches = auditMatcher(args);
    const rows = await ctx.db
      .query("auditEvents")
      .withIndex("by_createdAt")
      .order("desc")
      .take(Math.min(Math.max(args.limit ?? 100, 1), 500));
    return (await toAuditEvents(ctx, rows.filter(auditRecordMatcher(args)))).filter(matches);
  },
});

export const listFilterOptions = query({
  args: {},
  returns: auditFilterOptionsValidator,
  handler: async (ctx) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer)
      return { actions: [], entityTypes: [] };
    return {
      actions: Object.keys(AUDIT_ACTIONS).sort((a, b) => auditActionInfo(a)!.label.localeCompare(auditActionInfo(b)!.label)),
      entityTypes: AUDIT_ENTITY_TYPES.filter((type, index, types) => types.findIndex((candidate) => auditEntityKey(candidate) === auditEntityKey(type)) === index),
    };
  },
});

export const listPage = query({
  // Existing clients use native Convex cursors; retain this endpoint while
  // open browser sessions transition to the stream cursor protocol below.
  args: { paginationOpts: paginationOptsValidator, ...auditFilters },
  returns: auditPageValidator,
  handler: async (ctx, args) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer)
      return { page: [], isDone: true, continueCursor: "" };
    const matches = auditMatcher(args);
    const result = await ctx.db.query("auditEvents")
      .withIndex("by_createdAt", (q) => {
        const lower = args.startAt === undefined ? q : q.gte("createdAt", args.startAt);
        return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt);
      }).order("desc").paginate(args.paginationOpts);
    return { ...result, page: (await toAuditEvents(ctx, result.page.filter(auditRecordMatcher(args)))).filter(matches) };
  },
});

const workshopEnrollmentActions = [
  'FLEX_WORKSHOP_REGISTERED',
  'FLEX_REGISTRATION_REMOVED',
  'FLEX_WORKSHOP_ASSIGNED',
] as const;

function workshopActivityStream(
  ctx: QueryCtx,
  workshopId: Id<'flexWorkshops'>,
  { startAt, endAt }: { startAt?: number; endAt?: number },
) {
  const db = stream(ctx.db, schema);
  const enrollment = (scope: Id<'flexWorkshops'> | undefined, action: (typeof workshopEnrollmentActions)[number]) =>
    db.query('auditEvents').withIndex('by_workshopId_and_action_and_createdAt', (q) => {
      const scoped = q.eq('workshopId', scope).eq('action', action);
      const lower = startAt === undefined ? scoped : scoped.gte('createdAt', startAt);
      return endAt === undefined ? lower : lower.lte('createdAt', endAt);
    }).order('desc');

  // Older signups and assignments can be scoped through their original record.
  // A later cancellation can supply the scope for a signup after deletion.
  const legacy = workshopEnrollmentActions.filter((action) => action !== 'FLEX_REGISTRATION_REMOVED').map((action) =>
    enrollment(undefined, action).filterWith(async (event) => {
      if (!event.entityId) return false;
      const table = action === 'FLEX_WORKSHOP_ASSIGNED' ? 'flexAssignments' : 'flexRegistrations';
      const id = ctx.db.normalizeId(table, event.entityId);
      const record = id ? await ctx.db.get(id) : null;
      if (record) return record.workshopId === workshopId;
      return action === 'FLEX_WORKSHOP_REGISTERED' &&
        (await workshopFromCancellation(ctx, event.entityId)) === workshopId;
    }),
  );
  const workshopChanges = AUDIT_ENTITY_TYPES.filter((type) => auditEntityKey(type) === 'flexworkshop').map((type) =>
    db.query('auditEvents').withIndex('by_entityType_and_entityId_and_createdAt', (q) => {
      const scoped = q.eq('entityType', type).eq('entityId', workshopId);
      const lower = startAt === undefined ? scoped : scoped.gte('createdAt', startAt);
      return endAt === undefined ? lower : lower.lte('createdAt', endAt);
    }).order('desc'),
  );
  return mergedStream([
    ...workshopEnrollmentActions.map((action) => enrollment(workshopId, action)),
    ...workshopChanges,
    ...legacy,
  ], ['createdAt']);
}

export const listFilteredPage = query({
  args: { paginationOpts: paginationOptsValidator, ...auditFilters, workshopId: v.optional(v.string()) },
  returns: auditPageValidator,
  handler: async (ctx, args) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer)
      return { page: [], isDone: true, continueCursor: "" };
    const workshopId = args.workshopId ? ctx.db.normalizeId("flexWorkshops", args.workshopId) : null;
    if (args.workshopId && !workshopId) return { page: [], isDone: true, continueCursor: "" };
    const matches = auditMatcher(args);
    const db = stream(ctx.db, schema);
    const actorId = args.actorId ? ctx.db.normalizeId("users", args.actorId) : null;
    if (args.actorId && !actorId) return { page: [], isDone: true, continueCursor: "" };
    const ready = (await ctx.db.query("auditIndexState").withIndex("by_key", (q) => q.eq("key", "v1")).unique())?.ready;
    // Prefer exact identities/records; never page a global feed and then
    // discard a sparse batch in the browser. Legacy text filters remain supported.
    const source = actorId
      ? db.query("auditEvents").withIndex("by_actorId_and_createdAt", (q) => { const lower = args.startAt === undefined ? q.eq("actorId", actorId) : q.eq("actorId", actorId).gte("createdAt", args.startAt); return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt); })
      : args.entityType && args.recordId
        ? db.query("auditEvents").withIndex("by_entityType_and_entityId_and_createdAt", (q) => { const lower = args.startAt === undefined ? q.eq("entityType", args.entityType!).eq("entityId", args.recordId!) : q.eq("entityType", args.entityType!).eq("entityId", args.recordId!).gte("createdAt", args.startAt); return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt); })
        : args.category && args.category !== "general" && args.category !== "flex" && ready
          ? db.query("auditEvents").withIndex("by_category_and_createdAt", (q) => { const lower = args.startAt === undefined ? q.eq("category", args.category!) : q.eq("category", args.category!).gte("createdAt", args.startAt); return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt); })
          : args.action
            ? db.query("auditEvents").withIndex("by_action_and_createdAt", (q) => { const lower = args.startAt === undefined ? q.eq("action", args.action!) : q.eq("action", args.action!).gte("createdAt", args.startAt); return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt); })
            : args.entityType
              ? db.query("auditEvents").withIndex("by_entityType_and_createdAt", (q) => { const lower = args.startAt === undefined ? q.eq("entityType", args.entityType!) : q.eq("entityType", args.entityType!).gte("createdAt", args.startAt); return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt); })
              : db.query("auditEvents").withIndex("by_createdAt", (q) => { const lower = args.startAt === undefined ? q : q.gte("createdAt", args.startAt); return args.endAt === undefined ? lower : lower.lte("createdAt", args.endAt); });
    // Legacy lower-case and FLEX_* spellings remain queryable under one label.
    // Merge their ordered indexes before pagination rather than losing old rows.
    const aliases = args.entityType ? [...new Set([args.entityType, ...AUDIT_ENTITY_TYPES.filter((type) => auditEntityKey(type) === auditEntityKey(args.entityType!))])] : [];
    const actions = [...new Set(args.actions ?? [])];
    const categories = [...new Set(args.categories ?? [])];
    const workshopStream = workshopId ? workshopActivityStream(ctx, workshopId, args) : null;
    const ordered = workshopStream ?? (aliases.length && !actorId
      ? mergedStream(aliases.map((type) => args.recordId
        ? db.query('auditEvents').withIndex('by_entityType_and_entityId_and_createdAt', (q) => { const lower = args.startAt === undefined ? q.eq('entityType', type).eq('entityId', args.recordId!) : q.eq('entityType', type).eq('entityId', args.recordId!).gte('createdAt', args.startAt); return args.endAt === undefined ? lower : lower.lte('createdAt', args.endAt); }).order('desc')
        : db.query('auditEvents').withIndex('by_entityType_and_createdAt', (q) => { const lower = args.startAt === undefined ? q.eq('entityType', type) : q.eq('entityType', type).gte('createdAt', args.startAt); return args.endAt === undefined ? lower : lower.lte('createdAt', args.endAt); }).order('desc')), ['createdAt'])
      : actions.length && !actorId
        ? mergedStream(actions.map((action) => db.query('auditEvents').withIndex('by_action_and_createdAt', (q) => { const lower = args.startAt === undefined ? q.eq('action', action) : q.eq('action', action).gte('createdAt', args.startAt); return args.endAt === undefined ? lower : lower.lte('createdAt', args.endAt); }).order('desc')), ['createdAt'])
        : categories.length && ready && !actorId
          ? mergedStream(categories.map((category) => db.query('auditEvents').withIndex('by_category_and_createdAt', (q) => { const lower = args.startAt === undefined ? q.eq('category', category) : q.eq('category', category).gte('createdAt', args.startAt); return args.endAt === undefined ? lower : lower.lte('createdAt', args.endAt); }).order('desc')), ['createdAt'])
          : source.order('desc'));
    // Reject stored-field mismatches before reading actors and related records.
    const matchesRecord = auditRecordMatcher(args);
    return ordered
      .filterWith(async (row) => matchesRecord(row))
      .map(auditEventSerializer(ctx))
      .filterWith(async (row) => matches(row))
      .paginate({
        ...args.paginationOpts,
        // Clients choose page and scan sizes; keep both bounded so sparse
        // filters return a cursor instead of reading the whole history.
        numItems: Number.isFinite(args.paginationOpts.numItems)
          ? Math.max(1, Math.min(Math.floor(args.paginationOpts.numItems), 100))
          : 50,
        maximumRowsRead: Number.isFinite(args.paginationOpts.maximumRowsRead)
          ? Math.max(2, Math.min(Math.floor(args.paginationOpts.maximumRowsRead!), 100))
          : 100,
        maximumBytesRead: 2 * 1024 * 1024,
      });
  },
});

export const get = query({
  args: { auditEventId: v.id("auditEvents") },
  returns: v.union(
    v.object({
      ...auditEventValidator.fields,
      entityPreview: v.union(entityPreviewValidator, v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer)
      return null;
    const row = await ctx.db.get(args.auditEventId);
    if (!row) return null;
    const [event, entityPreview] = await Promise.all([
      toAuditEvent(ctx, row),
      resolveEntityPreview(ctx, row),
    ]);
    return { ...event, entityPreview };
  },
});

/** Counts remain unavailable until every historical row has been indexed. */
export const counts = query({
  args: { ...auditFilters, workshopId: v.optional(v.string()) },
  returns: v.object({ total: v.union(v.number(), v.null()), exact: v.boolean(), byCategory: v.array(v.object({ category: v.string(), count: v.number() })) }),
  handler: async (ctx, args) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer || args.workshopId) return { total: null, exact: false, byCategory: [] };
    if (!(await auditIndexReady(ctx))) return { total: null, exact: false, byCategory: [] };
    const byCategory = await Promise.all((Object.keys(AUDIT_CATEGORIES) as AuditCategory[]).map(async (category) => ({
      category,
      count: args.actorId
        ? await auditByActor.count(ctx, { namespace: args.actorId, bounds: {
          lower: { key: [category, args.startAt ?? -Number.MAX_VALUE], inclusive: true },
          upper: { key: [category, args.endAt ?? Number.MAX_VALUE], inclusive: true },
        } })
        : await auditByCategory.count(ctx, { namespace: category, bounds: {
          ...(args.startAt === undefined ? {} : { lower: { key: args.startAt, inclusive: true } }),
          ...(args.endAt === undefined ? {} : { upper: { key: args.endAt, inclusive: true } }),
        } }),
    })));
    const total = byCategory.filter((row) => (!args.categories?.length || args.categories.includes(row.category)) && (!args.category || (args.category === 'general' ? row.category !== 'flex-events' : args.category === 'flex' ? row.category === 'flex-events' : row.category === args.category))).reduce((sum, row) => sum + row.count, 0);
    const exact = !args.query && !args.advancedQuery && !args.actor && !args.action && !args.actions?.length && !args.entityType && !args.entityId && !args.recordId && !args.actorScope;
    return { total, exact, byCategory };
  },
});
