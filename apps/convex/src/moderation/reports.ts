import { clubSummary, userSummary } from "../summaries";
import {
  ADMIN_MODERATION_HREF,
  REPORT_HREF,
  adminFeedbackHref,
  announcementHref,
  clubChannelHref,
  eventHref,
} from "../../../shared/routes";
import {
  isSuperAdmin,
  MODERATION_READER_ROLES,
  STAFF_ROLES,
  SUPER_ADMIN_ROLES,
} from "../../../shared/roles";
import { displayName } from '../../../shared/user-name';
import { canRetryGithubSync } from '../../../shared/feedback-sync';
import { paginationOptsValidator, paginationResultValidator, type PaginationOptions } from "convex/server";
import { mergedStream, stream } from "convex-helpers/server/stream";
import { Migrations } from "@convex-dev/migrations";
import { STAFF_FEEDBACK_STATUS_LABELS } from "../../../shared/feedback-status";
import { nameSearchValues } from "../../../shared/user-name";
import { MAX_FEEDBACK_IMAGES } from "../../../shared/limits";
import { ConvexError, v } from "convex/values";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { components, internal } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import {
  getCurrentAppUser,
  getMaybeCurrentAppUser,
  requireAnyRole,
  viewerWithRoles,
} from "../../lib/currentUser";
import { logAuditEvent } from "../audit/_lib";
import { schema } from "../schema";
import {
  activeAdmins,
  deliverMany,
  deliverNotification,
} from "../notifications/delivery";
import { resolveChannel } from "../clubs/channelGate";
import {
  normalizeFeedbackResponse,
  normalizeModerationReportReason,
} from "./reportValidation";
import { contentRateLimiter } from "../rateLimits";
import { consumeStagedFeedbackImages } from "../uploads/feedbackImages";
import { feedbackMetadataValidator, validateFeedbackMetadata } from "./feedbackMetadata";
import type { FeedbackMetadata } from "../../../shared/feedback-metadata";
import { canReviewFeedback } from "./feedbackAccess";
import { requestGithubIssuePush, sameGithubIssueState } from "./feedbackGithub";

const genericReportContentTypeValidator = v.union(
  v.literal("GENERAL"),
  v.literal("ANNOUNCEMENT"),
  v.literal("EVENT"),
);
const MAX_FEEDBACK_RESPONSES_PER_REPORT = 25;
const moderationReportStatusValidator = schema.doc("moderationReports").fields.status;

const userRefValidator = v.object({
  _id: v.id("users"),
  firstName: v.string(),
  lastName: v.string(),
  preferredName: v.optional(v.string()),
  avatarUrl: v.optional(v.string()),
  uniqueId: v.string(),
});

const reportValidator = schema.doc("moderationReports").extend({
  submitter: v.union(userRefValidator, v.null()),
  reportedUser: v.union(userRefValidator, v.null()),
  club: v.union(
    v.object({
      _id: v.id("clubs"),
      name: v.string(),
    }),
    v.null(),
  ),
  images: v.array(
    v.object({
      _id: v.id("feedbackReportImages"),
      storageId: v.id("_storage"),
      mimeType: v.string(),
      size: v.number(),
      url: v.string(),
    }),
  ),
  responses: v.array(
    schema.doc("feedbackReportResponses").extend({
      author: v.object({
        firstName: v.string(),
        lastName: v.string(),
        preferredName: v.optional(v.string()),
        avatarUrl: v.optional(v.string()),
      }),
    }),
  ),
});

const myFeedbackValidator = v.object({
  _id: v.id("moderationReports"),
  reason: v.string(),
  status: moderationReportStatusValidator,
  reviewNote: v.optional(v.string()),
  reviewedAt: v.optional(v.number()),
  createdAt: v.number(),
  responses: v.array(
    v.object({
      _id: v.id("feedbackReportResponses"),
      body: v.string(),
      createdAt: v.number(),
    }),
  ),
});

const reportListArgs = {
  status: v.optional(moderationReportStatusValidator),
  clubId: v.optional(v.id("clubs")),
  isEscalated: v.optional(v.boolean()),
};

async function serializeReport(
  ctx: QueryCtx,
  report: Doc<"moderationReports">,
) {
  const [people, images, responses] = await Promise.all([
    readReportPeople(ctx, report),
    ctx.db.query("feedbackReportImages")
      .withIndex("by_reportId_and_createdAt", (q) => q.eq("reportId", report._id))
      .take(MAX_FEEDBACK_IMAGES),
    listFeedbackResponses(ctx, report._id),
  ]);
  const [serializedImages, serializedResponses] = await Promise.all([
    Promise.all(images.map(async (image) => ({
      _id: image._id,
      storageId: image.storageId,
      mimeType: image.mimeType,
      size: image.size,
      url: (await ctx.storage.getUrl(image.storageId)) ?? "",
    }))),
    Promise.all(responses.map(async (response) => {
      const author = await ctx.db.get(response.authorId);
      return {
        ...response,
        author: {
          firstName: author?.firstName ?? "School",
          lastName: author?.lastName ?? "staff",
          preferredName: author?.preferredName,
          avatarUrl: author?.avatarUrl,
        },
      };
    })),
  ]);

  return {
    ...report,
    ...people,
    images: serializedImages,
    responses: serializedResponses,
  };
}

async function listFeedbackResponses(
  ctx: QueryCtx,
  reportId: Id<"moderationReports">,
) {
  return await ctx.db
    .query("feedbackReportResponses")
    .withIndex("by_reportId_and_createdAt", (q) => q.eq("reportId", reportId))
    .take(MAX_FEEDBACK_RESPONSES_PER_REPORT);
}

async function createReport(
  ctx: MutationCtx,
  user: Doc<"users">,
  input: {
    contentType: "GENERAL" | "ANNOUNCEMENT" | "EVENT" | "CLUB_CHANNEL_MESSAGE";
    contentId: string;
    reason: string;
    appVersion?: string;
    clientMetadata?: FeedbackMetadata;
    reportedUserId?: Id<"users">;
    clubId?: Id<"clubs">;
    imageUploadIds?: Id<"feedbackImageUploads">[];
  },
) {
  const rate = await contentRateLimiter.limit(ctx, "reportsByUser", {
    key: user._id,
  });
  if (!rate.ok) throw new ConvexError("Too many reports. Try again later.");
  const reportId = await ctx.db.insert("moderationReports", {
    submitterId: user._id,
    contentType: input.contentType,
    queue: queueForContent(input.contentType),
    ...(input.contentType === "GENERAL" ? { imageCount: input.imageUploadIds?.length ?? 0, responseCount: 0 } : {}),
    contentId: input.contentId,
    reason: input.reason,
    ...(input.appVersion ? { appVersion: input.appVersion } : {}),
    ...(input.clientMetadata ? { clientMetadata: input.clientMetadata } : {}),
    reportedUserId: input.reportedUserId,
    clubId: input.clubId,
    status: "PENDING",
    isEscalated: false,
    ...(input.contentType === "GENERAL"
      ? { githubIssueSyncState: "PENDING" as const, githubIssueSyncQueuedAt: Date.now() }
      : {}),
    createdAt: Date.now(),
  });
  if (input.imageUploadIds) {
    await consumeStagedFeedbackImages(ctx, {
      imageUploadIds: input.imageUploadIds,
      uploaderId: user._id,
      reportId,
    });
  }

  const isFeedback = input.contentType === "GENERAL";
  const recipients = (await activeAdmins(ctx)).filter((admin) =>
    isFeedback ? isSuperAdmin(admin) : true,
  );

  await deliverMany(
    ctx,
    recipients.map((admin) => admin._id),
    {
      category: isFeedback ? "FEEDBACK" : "CONTENT_MODERATED",
      title: isFeedback ? "Feedback submitted" : "Moderation report submitted",
      body: `${displayName(user)} submitted ${isFeedback ? "feedback" : "a moderation report"}.`,
      href: isFeedback ? adminFeedbackHref(reportId) : ADMIN_MODERATION_HREF,
      subject: { kind: "moderationReport", reportId },
    },
  );

  await logAuditEvent(ctx, {
    actorId: user._id,
    action: "REPORT_SUBMITTED",
    entityId: reportId,
    meta: { contentType: input.contentType, contentId: input.contentId },
  });

  if (isFeedback) {
    await ctx.scheduler.runAfter(0, internal.moderation.feedbackGithub.syncFeedbackIssue, {
      reportId,
    });
  }

  return reportId;
}

type ReportQueue = NonNullable<Doc<"moderationReports">["queue"]>;

type QueueFilters = {
  status?: Doc<"moderationReports">["status"];
  clubId?: Id<"clubs">;
  isEscalated?: boolean;
  search?: string;
};

function queueForContent(contentType: string): ReportQueue {
  return contentType === "GENERAL" ? "FEEDBACK" : "MODERATION";
}

const reportSummaryValidator = reportValidator.pick(
  "_id", "_creationTime", "contentType", "contentId", "status", "reason",
  "isEscalated", "reviewNote", "reviewedAt", "createdAt", "appVersion",
  "githubIssueUrl", "githubIssueSyncState", "imageCount", "responseCount",
  "submitter", "reportedUser", "club",
);

async function readReportPeople(ctx: QueryCtx, report: Doc<"moderationReports">) {
  const [submitter, reportedUser, club] = await Promise.all([
    ctx.db.get(report.submitterId),
    report.reportedUserId ? ctx.db.get(report.reportedUserId) : null,
    report.clubId ? ctx.db.get(report.clubId) : null,
  ]);
  return {
    submitter: submitter ? userSummary(submitter, "uniqueId") : null,
    reportedUser: reportedUser ? userSummary(reportedUser, "uniqueId") : null,
    club: club ? clubSummary(club) : null,
  };
}

async function summarizeReport(ctx: QueryCtx, report: Doc<"moderationReports">) {
  return {
    _id: report._id,
    _creationTime: report._creationTime,
    contentType: report.contentType,
    contentId: report.contentId,
    status: report.status,
    reason: report.reason,
    isEscalated: report.isEscalated,
    reviewNote: report.reviewNote,
    reviewedAt: report.reviewedAt,
    createdAt: report.createdAt,
    appVersion: report.appVersion,
    githubIssueUrl: report.githubIssueUrl,
    githubIssueSyncState: report.githubIssueSyncState,
    imageCount: report.imageCount,
    responseCount: report.responseCount,
    ...await readReportPeople(ctx, report),
  };
}

function reportStream(ctx: QueryCtx, queue: ReportQueue, args: QueueFilters) {
  const reports = stream(ctx.db, schema).query("moderationReports");
  const ordered = (value: ReportQueue | undefined) => args.status
    ? reports.withIndex("by_queue_and_status_and_createdAt", (q) => q.eq("queue", value).eq("status", args.status!)).order("desc")
    : reports.withIndex("by_queue_and_createdAt", (q) => q.eq("queue", value)).order("desc");
  const historical = ordered(undefined).filterWith(async (report) => queueForContent(report.contentType) === queue);
  const source = mergedStream([ordered(queue), historical], ["createdAt"]);
  if (args.clubId === undefined && args.isEscalated === undefined && !args.search) return source;
  return source.filterWith(async (report) => {
    if (args.clubId !== undefined && args.clubId !== report.clubId) return false;
    if (args.isEscalated !== undefined && args.isEscalated !== report.isEscalated) return false;
    if (!args.search) return true;

    const submitter = await ctx.db.get(report.submitterId);
    const values = queue === "FEEDBACK"
      ? [report.reason, ...nameSearchValues(submitter), STAFF_FEEDBACK_STATUS_LABELS[report.status]]
      : [report.reason, report.contentType, ...nameSearchValues(submitter), report.status];
    const matches = (fields: string[]) => fields.map((value) => value.trim()).filter(Boolean).join(" ").toLowerCase().includes(args.search!);
    if (matches(values)) return true;
    if (queue !== "FEEDBACK" || report.responseCount === 0) return false;
    const responses = await listFeedbackResponses(ctx, report._id);
    return matches([...values, ...responses.map((response) => response.body)]);
  });
}

const emptyPage = { page: [], isDone: true, continueCursor: "" };

async function getQueuePage(ctx: QueryCtx, queue: ReportQueue, args: QueueFilters, pagination: PaginationOptions) {
  const search = args.search?.trim().toLowerCase();
  if (search && search.length > 500) return emptyPage;
  // Text that reaches response bodies may read up to 25 additional rows per
  // candidate. Keep both the history scan and the response work bounded.
  const maxRows = search ? 80 : 400;
  const page = await reportStream(ctx, queue, { ...args, search }).paginate({
    ...pagination,
    numItems: Math.max(1, Math.min(pagination.numItems, 50)),
    maximumRowsRead: Math.max(2, Math.min(pagination.maximumRowsRead ?? maxRows, maxRows)),
    maximumBytesRead: Math.min(pagination.maximumBytesRead ?? 2 * 1024 * 1024, 2 * 1024 * 1024),
  });
  return { ...page, page: await Promise.all(page.page.map((report) => summarizeReport(ctx, report))) };
}

export const listPage = query({
  args: { ...reportListArgs, search: v.optional(v.string()), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(reportSummaryValidator),
  handler: async (ctx, args) => {
    if (!await viewerWithRoles(ctx, MODERATION_READER_ROLES)) return emptyPage;
    return getQueuePage(ctx, "MODERATION", args, args.paginationOpts);
  },
});

export const listFeedbackPage = query({
  args: { status: v.optional(moderationReportStatusValidator), search: v.optional(v.string()), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(reportSummaryValidator),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !canReviewFeedback(user)) return emptyPage;
    return getQueuePage(ctx, "FEEDBACK", args, args.paginationOpts);
  },
});

// Older mobile clients still use the bounded response shape. The current
// queues use listPage and listFeedbackPage for an explicit continuation.
export const list = query({
  args: reportListArgs,
  returns: v.array(reportValidator),
  handler: async (ctx, args) => {
    if (!await viewerWithRoles(ctx, MODERATION_READER_ROLES)) return [];
    const { page } = await reportStream(ctx, "MODERATION", args)
      .paginate({ numItems: 200, cursor: null, maximumRowsRead: 600 });
    return Promise.all(page.map((report) => serializeReport(ctx, report)));
  },
});

export const listFeedback = query({
  args: {},
  returns: v.array(reportValidator),
  handler: async (ctx) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !canReviewFeedback(user)) return [];
    const { page } = await reportStream(ctx, "FEEDBACK", {})
      .paginate({ numItems: 200, cursor: null, maximumRowsRead: 600 });
    return Promise.all(page.map((report) => serializeReport(ctx, report)));
  },
});

export const getReport = query({
  args: { reportId: v.string() },
  returns: v.union(reportSummaryValidator, v.null()),
  handler: async (ctx, args) => {
    if (!await viewerWithRoles(ctx, MODERATION_READER_ROLES)) return null;
    const id = ctx.db.normalizeId("moderationReports", args.reportId);
    const report = id ? await ctx.db.get(id) : null;
    return report && report.contentType !== "GENERAL" ? summarizeReport(ctx, report) : null;
  },
});

const MAX_REPORTED_TEXT_CHARACTERS = 2_000;

/**
 * What a report is about, so the reviewer can judge it without hunting for it.
 * Only for the staff who decide on reports: a reported message may come from a
 * private channel, and teachers can list reports without acting on them.
 */
export const getReportedContent = query({
  args: { reportId: v.string() },
  returns: v.union(
    v.object({
      text: v.string(),
      place: v.union(v.string(), v.null()),
      attachmentNames: v.array(v.string()),
      isDeleted: v.boolean(),
      /** Null when the viewer cannot open the place it was posted. */
      href: v.union(v.string(), v.null()),
      /** Set when the viewer may delete the reported message. */
      deletableMessageId: v.union(v.id("clubChannelMessages"), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const viewer = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!viewer) return null;
    const id = ctx.db.normalizeId("moderationReports", args.reportId);
    const report = id ? await ctx.db.get(id) : null;
    if (!report) return null;

    if (report.contentType === "CLUB_CHANNEL_MESSAGE") {
      const messageId = ctx.db.normalizeId("clubChannelMessages", report.contentId);
      const message = messageId ? await ctx.db.get(messageId) : null;
      if (!message) return null;
      const [gate, attachments] = await Promise.all([
        resolveChannel(ctx, viewer, message.channelId, { requireActiveClub: false }),
        ctx.db
          .query("clubChannelMessageAttachments")
          .withIndex("by_messageId_and_createdAt", (q) => q.eq("messageId", message._id))
          .take(10),
      ]);
      const isDeleted = message.deletedAt !== undefined;
      const canOpen = gate.status === "resolved" && gate.club.isActive && gate.access.canView;
      const canDelete = canOpen && !isDeleted && gate.context.permissions.moderateMessages;
      return {
        text: isDeleted
          ? ""
          : [message.body, message.pollQuestion].filter(Boolean).join("\n").slice(0, MAX_REPORTED_TEXT_CHARACTERS),
        place: gate.status === "resolved" ? `#${gate.channel.name} in ${gate.club.name}` : null,
        attachmentNames: isDeleted ? [] : attachments.map((file) => file.fileName),
        isDeleted,
        href: canOpen
          ? clubChannelHref(gate.club._id, gate.channel._id, { messageId: message._id })
          : null,
        deletableMessageId: canDelete ? message._id : null,
      };
    }

    if (report.contentType === "ANNOUNCEMENT" || report.contentType === "EVENT") {
      const isAnnouncement = report.contentType === "ANNOUNCEMENT";
      const announcementId = isAnnouncement ? ctx.db.normalizeId("announcements", report.contentId) : null;
      const eventId = isAnnouncement ? null : ctx.db.normalizeId("events", report.contentId);
      const announcement = announcementId ? await ctx.db.get(announcementId) : null;
      const event = eventId ? await ctx.db.get(eventId) : null;
      const title = announcement?.title ?? event?.title;
      if (title === undefined) return null;
      return {
        text: [title, announcement?.body ?? event?.description]
          .filter(Boolean)
          .join("\n")
          .slice(0, MAX_REPORTED_TEXT_CHARACTERS),
        place: null,
        attachmentNames: [],
        isDeleted: false,
        href: announcement ? announcementHref(announcement._id) : event ? eventHref(event._id) : null,
        deletableMessageId: null,
      };
    }

    // A filtered name is already quoted in the report itself.
    return null;
  },
});

export const pendingCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    if (!await viewerWithRoles(ctx, MODERATION_READER_ROLES)) return 0;
    const limit = 101;
    const indexed = await ctx.db.query("moderationReports")
      .withIndex("by_queue_and_status_and_createdAt", (q) => q.eq("queue", "MODERATION").eq("status", "PENDING"))
      .take(limit);
    if (indexed.length === limit) return limit;
    const historical = await ctx.db.query("moderationReports")
      .withIndex("by_queue_and_status_and_createdAt", (q) => q.eq("queue", undefined).eq("status", "PENDING"))
      .filter((q) => q.neq(q.field("contentType"), "GENERAL"))
      .take(limit - indexed.length);
    return indexed.length + historical.length;
  },
});

const migrations = new Migrations<DataModel>(components.migrations);

export const backfillReportQueues = migrations.define({
  table: "moderationReports",
  batchSize: 40,
  migrateOne: async (ctx, report) => {
    if (report.queue !== undefined) return;
    const queue = queueForContent(report.contentType);
    if (queue === "MODERATION") return { queue };
    const [images, responses] = await Promise.all([
      ctx.db.query("feedbackReportImages")
        .withIndex("by_reportId_and_createdAt", (q) => q.eq("reportId", report._id))
        .take(MAX_FEEDBACK_IMAGES),
      ctx.db.query("feedbackReportResponses")
        .withIndex("by_reportId_and_createdAt", (q) => q.eq("reportId", report._id))
        .take(MAX_FEEDBACK_RESPONSES_PER_REPORT),
    ]);
    return { queue, imageCount: images.length, responseCount: responses.length };
  },
});

/** Direct lookup is independent of the bounded feedback queue. */
export const getFeedback = query({
  args: { reportId: v.string() },
  returns: v.union(reportValidator, v.null()),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user || !canReviewFeedback(user)) return null;
    const id = ctx.db.normalizeId("moderationReports", args.reportId);
    if (!id) return null;
    const report = await ctx.db.get(id);
    if (!report || report.contentType !== "GENERAL") return null;
    return serializeReport(ctx, report);
  },
});

export const listMyFeedback = query({
  args: {},
  returns: v.array(myFeedbackValidator),
  handler: async (ctx) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return [];

    const reports = await ctx.db
      .query("moderationReports")
      .withIndex("by_submitterId_and_contentType_and_createdAt", (q) =>
        q.eq("submitterId", user._id).eq("contentType", "GENERAL"),
      )
      .order("desc")
      .take(100);

    return await Promise.all(
      reports.map(async (report) => ({
        _id: report._id,
        reason: report.reason,
        status: report.status,
        reviewNote: report.reviewNote,
        reviewedAt: report.reviewedAt,
        createdAt: report.createdAt,
        responses: (
          await listFeedbackResponses(ctx, report._id)
        ).map((response) => ({
          _id: response._id,
          body: response.body,
          createdAt: response.createdAt,
        })),
      })),
    );
  },
});

export const submit = mutation({
  args: {
    contentType: genericReportContentTypeValidator,
    contentId: v.string(),
    reason: v.string(),
    reportedUserId: v.optional(v.id("users")),
    clubId: v.optional(v.id("clubs")),
    imageUploadIds: v.optional(v.array(v.id("feedbackImageUploads"))),
    appVersion: v.optional(v.string()),
    clientMetadata: v.optional(feedbackMetadataValidator),
  },
  returns: v.id("moderationReports"),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    if (
      Array.from(args.contentId).length < 1 ||
      Array.from(args.contentId).length > 128
    )
      throw new ConvexError("Invalid report reference");
    if (args.imageUploadIds && args.contentType !== "GENERAL") {
      throw new ConvexError("Images can only be attached to feedback");
    }
    if (args.appVersion && args.contentType !== "GENERAL") {
      throw new ConvexError("App versions can only be attached to feedback");
    }
    if (args.clientMetadata) {
      if (args.contentType !== "GENERAL") throw new ConvexError("Diagnostics can only be attached to feedback");
      validateFeedbackMetadata(args.clientMetadata);
    }
    const appVersion = args.appVersion?.trim();
    if (appVersion && Array.from(appVersion).length > 64) {
      throw new ConvexError("Invalid app version");
    }
    if (args.contentType === "EVENT") {
      const id = ctx.db.normalizeId("events", args.contentId);
      if (!id || !(await ctx.db.get(id)))
        throw new ConvexError("Event not found");
    }
    if (args.contentType === "ANNOUNCEMENT") {
      const id = ctx.db.normalizeId("announcements", args.contentId);
      if (!id || !(await ctx.db.get(id)))
        throw new ConvexError("Announcement not found");
    }
    return await createReport(ctx, user, {
      ...args,
      ...(appVersion ? { appVersion } : {}),
      reason: normalizeModerationReportReason(args.reason),
    });
  },
});

export const submitClubChannelMessage = mutation({
  args: {
    messageId: v.id("clubChannelMessages"),
    reason: v.string(),
  },
  returns: v.id("moderationReports"),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    const message = await ctx.db.get(args.messageId);
    if (!message) throw new ConvexError("Message not found");
    if (message.deletedAt) throw new ConvexError("Message has been deleted");
    const gate = await resolveChannel(ctx, user, message.channelId, {
      requireActiveClub: false,
    });
    if (gate.status === "channel-not-found") {
      throw new ConvexError("Message not found");
    }
    if (gate.status !== "resolved") throw new ConvexError("Club not found");
    if (!gate.access.canView) throw new ConvexError("Not authorized");
    const { channel } = gate;

    return await createReport(ctx, user, {
      contentType: "CLUB_CHANNEL_MESSAGE",
      contentId: message._id,
      clubId: channel.clubId,
      reportedUserId: message.authorId,
      reason: normalizeModerationReportReason(args.reason),
    });
  },
});

export const update = mutation({
  args: {
    reportId: v.id("moderationReports"),
    status: moderationReportStatusValidator,
    reviewNote: v.string(),
    // The status the reviewer saw. When given, the update is refused if the
    // report has changed since, so concurrent reviewers cannot silently
    // overwrite each other's decisions.
    expectedStatus: v.optional(moderationReportStatusValidator),
  },
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);

    const report = await ctx.db.get(args.reportId);
    if (!report) throw new ConvexError("Report not found");

    const isFeedback = report.contentType === "GENERAL";
    requireAnyRole(
      user,
      isFeedback ? SUPER_ADMIN_ROLES : STAFF_ROLES,
    );
    if (args.status === "IN_REVIEW" && !isFeedback) {
      throw new ConvexError("Only feedback can be marked in review");
    }
    if (args.expectedStatus !== undefined && args.expectedStatus !== report.status) {
      throw new ConvexError(
        "This item was updated by someone else. Check its latest status and try again.",
      );
    }

    const now = Date.now();
    const githubIssueNumber = isFeedback ? report.githubIssueNumber : undefined;
    // Moving between new and in review leaves the issue open, so GitHub has
    // nothing to mirror.
    const issueStateChanged = !sameGithubIssueState(report.status, args.status);
    await ctx.db.patch(args.reportId, {
      status: args.status,
      reviewNote: args.reviewNote,
      // reviewedAt records a decision; starting a review is not one.
      reviewedAt: args.status === "IN_REVIEW" ? undefined : now,
      // A staff decision is the latest word on the linked issue, so GitHub
      // events describing an older issue state cannot overwrite it. This is
      // Convex's clock, so it stays apart from GitHub's issue timestamps.
      ...(githubIssueNumber !== undefined && issueStateChanged
        ? { githubIssueDecidedAt: now }
        : {}),
    });
    if (githubIssueNumber !== undefined && issueStateChanged) {
      await requestGithubIssuePush(ctx, report);
    }

    if (
      isFeedback &&
      report.status === "PENDING" &&
      args.status === "IN_REVIEW"
    ) {
      await deliverNotification(ctx, {
        userId: report.submitterId,
        category: "FEEDBACK",
        title: "Your feedback is being reviewed",
        body: args.reviewNote || "School staff started reviewing your feedback.",
        href: REPORT_HREF,
        subject: { kind: "moderationReport", reportId: report._id },
      });
    }

    if (
      report.contentType === "GENERAL" &&
      report.status !== "RESOLVED" &&
      args.status === "RESOLVED"
    ) {
      await deliverNotification(ctx, {
        userId: report.submitterId,
        category: "FEEDBACK",
        title: "Your feedback was resolved",
        body: args.reviewNote || "School staff reviewed your feedback.",
        href: REPORT_HREF,
        subject: { kind: "moderationReport", reportId: report._id },
      });
    }

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "REPORT_UPDATED",
      entityId: args.reportId,
      meta: { status: args.status, previousStatus: report.status },
    });

    return { success: true };
  },
});

export const retryGithubIssueSync = mutation({
  args: { reportId: v.id("moderationReports") },
  returns: v.object({ success: v.boolean() }),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireAnyRole(user, SUPER_ADMIN_ROLES);
    const report = await ctx.db.get(args.reportId);
    if (!report || report.contentType !== "GENERAL") {
      throw new ConvexError("Feedback not found");
    }
    if (report.githubIssueNumber) {
      throw new ConvexError("This feedback already has a GitHub issue");
    }
    // A sync that died before recording an outcome would otherwise stay
    // PENDING forever, so a queued sync only blocks a retry while it is recent.
    if (!canRetryGithubSync(report, Date.now())) {
      throw new ConvexError("GitHub issue sync is already queued");
    }

    await ctx.db.patch(report._id, {
      githubIssueSyncState: "PENDING",
      githubIssueSyncError: null,
      githubIssueSyncQueuedAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.moderation.feedbackGithub.syncFeedbackIssue, {
      reportId: report._id,
    });
    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "FEEDBACK_GITHUB_ISSUE_RETRY_QUEUED",
      entityId: report._id,
    });
    return { success: true };
  },
});

export const addFeedbackResponse = mutation({
  args: {
    reportId: v.id("moderationReports"),
    body: v.string(),
  },
  returns: v.id("feedbackReportResponses"),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);
    requireAnyRole(user, SUPER_ADMIN_ROLES);

    const report = await ctx.db.get(args.reportId);
    if (!report || report.contentType !== "GENERAL") {
      throw new ConvexError("Feedback not found");
    }

    const body = normalizeFeedbackResponse(args.body);
    const existingResponses = await ctx.db
      .query("feedbackReportResponses")
      .withIndex("by_reportId_and_createdAt", (q) =>
        q.eq("reportId", report._id),
      )
      .take(MAX_FEEDBACK_RESPONSES_PER_REPORT);
    if (existingResponses.length >= MAX_FEEDBACK_RESPONSES_PER_REPORT) {
      throw new ConvexError(
        "This feedback already has the maximum number of staff responses",
      );
    }
    const responseId = await ctx.db.insert("feedbackReportResponses", {
      reportId: report._id,
      authorId: user._id,
      body,
      createdAt: Date.now(),
    });

    await ctx.db.patch(report._id, { responseCount: existingResponses.length + 1 });

    await deliverNotification(ctx, {
      userId: report.submitterId,
      category: "FEEDBACK",
      title: "School staff replied to your feedback",
      body,
      href: REPORT_HREF,
      subject: { kind: "moderationReport", reportId: report._id },
    });

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "FEEDBACK_RESPONSE_ADDED",
      entityId: report._id,
      meta: { responseId },
    });

    return responseId;
  },
});
