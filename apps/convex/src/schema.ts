import { auditEventsTargetValidator } from "./audit/_spec";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { feedbackMetadataValidator } from "./moderation/feedbackMetadata";
import { analyticsDailyValidator } from "./analytics/validators";
import { decisionsValidator } from "./onboarding/validators";
import { wrappedSummaryValidator } from "./wrapped/_lib";
import {
  appRoleValidator,
  courseCatalogSourceValidator,
  courseTermValidator,
  feedbackStatusValidator,
  githubSyncStateValidator,
  friendshipStatusValidator,
  friendShareLinkModeValidator,
  notificationCategoryValidator,
  notificationPreferenceLevelValidator,
  pathwayValidator,
  pushDevicePlatformValidator,
  pushPermissionValidator,
  scheduleLunchPeriodValidator,
  schoolDayDatePlanModeValidator,
  scheduleWeekdayValidator,
  schoolDayTemplateKindValidator,
  clubMemberRoleValidator,
  clubRolePermissionsValidator,
  inviteStatusValidator,
  nativePushPlatformValidator,
  storedNotificationSubjectValidator,
  externalCalendarProviderValidator,
  externalCalendarSubscriptionStatusValidator,
  clubChannelVisibilityValidator,
  clubChannelAudienceKindValidator,
  clubChannelPostingPolicyValidator,
  clubChannelPollOptionValidator,
  clubJoinPolicyValidator,
  clubUnitJoinPolicyValidator,
  clubUnitMemberRoleValidator,
  clubPeopleGroupRuleKindValidator,
  clubJoinRequestStatusValidator,
  clubMentionKindValidator,
  clubChannelReactionValidator,
  eventStatusValidator,
  eventTypeValidator,
  eventAttendanceStatusValidator,
  approvalStatusValidator,
  calendarSourceValidator,
  flexFridayTypeValidator,
  flexSessionTypeValidator,
  flexAttendanceStatusValidator,
  seedProfileValidator,
  seedRunStatusValidator,
} from "./validators";

export const schema = defineSchema({
  snakeScores: defineTable({
    userId: v.id("users"),
    mode: v.union(v.literal("small"), v.literal("medium"), v.literal("large"), v.literal("extra-large")),
    score: v.number(),
  }).index("by_user_mode", ["userId", "mode"]).index("by_mode_score", ["mode", "score"]),
  appStats: defineTable({
    key: v.string(),
    users: v.number(),
    students: v.number(),
    staff: v.number(),
    teachers: v.optional(v.number()),
    studentAdmins: v.optional(v.number()),
    other: v.optional(v.number()),
    roleGroupCountsReady: v.optional(v.boolean()),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  courseCatalogMetadata: defineTable({
    key: v.string(),
    departments: v.array(v.string()),
    courseCount: v.number(),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  // Keep email-derived tokens out of the directory index used by students,
  // and off user documents read on every authenticated request.
  rosterSearch: defineTable({
    userId: v.id("users"),
    tokens: v.string(),
  }).searchIndex("search_tokens", { searchField: "tokens" }),

  users: defineTable({
    // Only newly provisioned accounts are invited automatically; legacy accounts opt in.
    onboardingVersion: v.optional(v.number()),
    authUserId: v.optional(v.string()),
    tokenIdentifier: v.optional(v.string()),
    uniqueId: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    preferredName: v.optional(v.string()),
    gradeLevel: v.optional(v.number()),
    major: v.optional(pathwayValidator),
    minor: v.optional(pathwayValidator),
    email: v.optional(v.string()),
    roles: v.array(appRoleValidator),
    isStudent: v.boolean(),
    isTeacherStaff: v.boolean(),
    isStudentAdmin: v.boolean(),
    isOtherRole: v.boolean(),
    canReviewFeedback: v.optional(v.boolean()),
    // Developer designation: shows a wrench badge beside the user's name.
    // Only editable via `users.admin.setDeveloper` (SUPER_ADMIN).
    isDeveloper: v.optional(v.boolean()),
    isActive: v.boolean(),
    mustResetPassword: v.boolean(),
    dashboardLayout: v.array(v.string()),
    dashboardColumns: v.optional(v.array(v.array(v.string()))),
    dashboardNotes: v.optional(v.array(v.object({
      id: v.string(),
      title: v.string(),
      body: v.string(),
    }))),
    mobileTabLayout: v.optional(v.array(v.string())),
    sidebarLayout: v.optional(v.array(v.string())),
    use24HourTime: v.optional(v.boolean()),
    // The reaction a double tap on a chat message adds; 👍 when unset.
    chatDoubleTapReaction: v.optional(clubChannelReactionValidator),
    avatarUrl: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    customBackgroundUrl: v.optional(v.string()),
    customBackgroundStorageId: v.optional(v.id("_storage")),
    customBackgroundPalette: v.optional(v.array(v.string())),
    // null explicitly disables image tint, including after resampling/replacing it.
    customBackgroundTint: v.optional(v.union(v.string(), v.null())),
    customBackgroundBlur: v.optional(v.number()),
    searchText: v.string(),
    rosterSearchId: v.optional(v.id("rosterSearch")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_rosterSearchId", ["rosterSearchId"])
    .index("by_authUserId", ["authUserId"])
    .index("by_tokenIdentifier", ["tokenIdentifier"])
    .index("by_uniqueId", ["uniqueId"])
    .index("by_email", ["email"])
    .index("by_avatarStorageId", ["avatarStorageId"])
    .index("by_customBackgroundStorageId", ["customBackgroundStorageId"])
    .index("by_isActive", ["isActive"])
    .index("by_lastName_and_firstName", ["lastName", "firstName"])
    .index("by_isStudent_and_lastName_and_firstName", [
      "isStudent",
      "lastName",
      "firstName",
    ])
    .index("by_isTeacherStaff_and_lastName_and_firstName", [
      "isTeacherStaff",
      "lastName",
      "firstName",
    ])
    .index("by_isStudentAdmin_and_lastName_and_firstName", [
      "isStudentAdmin",
      "lastName",
      "firstName",
    ])
    .index("by_isOtherRole_and_lastName_and_firstName", [
      "isOtherRole",
      "lastName",
      "firstName",
    ])
    .searchIndex("search_users", {
      searchField: "searchText",
      filterFields: [
        "isStudent",
        "isTeacherStaff",
        "isStudentAdmin",
        "isOtherRole",
      ],
    }),

  // Stage 1 of typing the audit log: the enforced validator only widens
  // (the system marker and impersonating admin move out of `meta`), and the
  // per-action target from audit/_spec.ts is staged so the deploy doesn't
  // block on a scan. Once `audit.migrations.typeAuditEvents` has rewritten
  // older rows and a redeploy reports the stage as validated, the target
  // replaces this validator (docs/features/audit-log.md, "Typed events").
  auditEvents: defineTable({
    client: v.optional(v.literal("cli")),
    actorId: v.optional(v.id("users")),
    source: v.optional(v.literal("system")),
    impersonatedByUserId: v.optional(v.id("users")),
    category: v.optional(v.string()),
    workshopId: v.optional(v.id("flexWorkshops")),
    action: v.string(),
    entityType: v.string(),
    entityId: v.optional(v.string()),
    meta: v.optional(v.any()),
    createdAt: v.number(),
  })
    .staged(auditEventsTargetValidator())
    .index("by_createdAt", ["createdAt"])
    .index("by_actorId_and_createdAt", ["actorId", "createdAt"])
    .index("by_category_and_createdAt", ["category", "createdAt"])
    .index("by_action_and_createdAt", ["action", "createdAt"])
    .index("by_workshopId_and_action_and_createdAt", ["workshopId", "action", "createdAt"])
    .index("by_entityType_and_createdAt", ["entityType", "createdAt"])
    .index("by_entityType_and_entityId_and_createdAt", [
      "entityType",
      "entityId",
      "createdAt",
    ]),

  auditIndexState: defineTable({
    key: v.string(),
    ready: v.boolean(),
  }).index("by_key", ["key"]),

  loginFailures: defineTable({
    accountKey: v.string(),
    failureCount: v.number(),
    lockedUntil: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_accountKey", ["accountKey"]),

  notificationDeliveries: defineTable({
    userId: v.id("users"),
    // Widen-first: channel deliveries written before receipt reconciliation do
    // not have these fields. Readers treat those legacy rows conservatively
    // until the notification migration has completed.
    channelId: v.optional(v.id("clubChannels")),
    sourceCreatedAt: v.optional(v.number()),
    category: notificationCategoryValidator,
    title: v.string(),
    body: v.string(),
    href: v.string(),
    subject: storedNotificationSubjectValidator,
    isRead: v.boolean(),
    // When the recipient first read it. Absent on rows read before this was recorded.
    readAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_userId_and_createdAt", ["userId", "createdAt"])
    .index("by_userId_and_isRead_and_createdAt", [
      "userId",
      "isRead",
      "createdAt",
    ])
    // For a production rollout, introduce this index as staged in the widen
    // release, wait for backfill, then enable the receipt-reconciliation code.
    .index("by_userId_and_channelId_and_isRead_and_sourceCreatedAt", [
      "userId",
      "channelId",
      "isRead",
      "sourceCreatedAt",
    ]),

  notificationPreferences: defineTable({
    userId: v.id("users"),
    category: notificationCategoryValidator,
    // Legacy mirror of `level !== "OFF"`, retired by
    // notifications/migrations:foldPreferenceEnabledIntoLevel. Staged below.
    enabled: v.optional(v.boolean()),
    level: notificationPreferenceLevelValidator,
    locked: v.boolean(),
    clubId: v.optional(v.string()),
    channelId: v.optional(v.string()),
    announcementId: v.optional(v.string()),
    eventId: v.optional(v.string()),
    scopeKey: v.string(),
    isMuted: v.optional(v.boolean()),
    mutedUntil: v.optional(v.union(v.number(), v.null())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId_and_category_and_scopeKey", [
      "userId",
      "category",
      "scopeKey",
    ])
    .staged({ enabled: undefined }),

  notificationPushSubscriptions: defineTable({
    userId: v.id("users"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    userAgent: v.optional(v.string()),
    // The browser install that registered this endpoint. Absent on rows
    // registered before devices reported themselves.
    deviceId: v.optional(v.string()),
    enabled: v.boolean(),
    failureCount: v.number(),
    lastError: v.optional(v.string()),
    lastSentAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId_and_endpoint", ["userId", "endpoint"])
    .index("by_endpoint", ["endpoint"])
    .index("by_userId_and_enabled", ["userId", "enabled"])
    .index("by_userId_and_deviceId", ["userId", "deviceId"]),

  // What each browser install last reported about its own push state. Push
  // services cannot tell us when a device drops its subscription (Apple keeps
  // accepting sends to a dead endpoint for over a week), so this is the only
  // record of whether a device can actually receive push.
  // A user's Do Not Disturb. The row exists only while it is on: expiry deletes
  // it, so readers never compare against the clock.
  userStatuses: defineTable({
    userId: v.id("users"),
    // When Do Not Disturb ends; null means until the user turns it off.
    dndUntil: v.union(v.number(), v.null()),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  // The last hour, day, and week each user was active, overwritten in place.
  // Only used to write each anonymous activity mark once; it holds no history.
  userActivity: defineTable({
    userId: v.id("users"),
    lastHourKey: v.string(),
    lastDay: v.string(),
    lastWeek: v.string(),
    lastDayByPlatform: v.object({
      ios: v.optional(v.string()),
      android: v.optional(v.string()),
      desktop: v.optional(v.string()),
    }),
  }).index("by_userId", ["userId"]),

  // One anonymous mark per person per active hour (no user id), counted by the
  // nightly analytics rollup and deleted as it is counted.
  activityMarks: defineTable({
    day: v.string(),
    hour: v.number(),
    platform: pushDevicePlatformValidator,
    // What this mark is the first of for its person: this hour (the heatmap),
    // day (daily actives), week (weekly actives), or day on this platform.
    newHour: v.boolean(),
    newDay: v.boolean(),
    newWeek: v.boolean(),
    newPlatformDay: v.boolean(),
  }).index("by_day", ["day"]),

  // Daily rollups for the superadmin Analytics tab. See analytics/validators.ts.
  analyticsDaily: defineTable(analyticsDailyValidator).index("by_kind_and_day", [
    "kind",
    "day",
  ]),

  notificationPushDevices: defineTable({
    userId: v.id("users"),
    deviceId: v.string(),
    platform: pushDevicePlatformValidator,
    standalone: v.boolean(),
    permission: pushPermissionValidator,
    // Absent when the browser's subscription could not be read.
    subscribed: v.optional(v.boolean()),
    // The user turned push off on this device with Disable push.
    optedOut: v.optional(v.boolean()),
    lastSubscribedAt: v.optional(v.number()),
    userAgent: v.optional(v.string()),
    lastSeenAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId_and_deviceId", ["userId", "deviceId"])
    .index("by_lastSeenAt", ["lastSeenAt"]),

  notificationNativePushTokens: defineTable({
    userId: v.id("users"),
    token: v.string(),
    platform: nativePushPlatformValidator,
    deviceId: v.optional(v.string()),
    deviceName: v.optional(v.string()),
    enabled: v.boolean(),
    failureCount: v.number(),
    lastError: v.optional(v.string()),
    lastSentAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId_and_token", ["userId", "token"])
    .index("by_token", ["token"])
    .index("by_userId_and_enabled", ["userId", "enabled"]),

  courses: defineTable({
    slug: v.string(),
    title: v.string(),
    courseNumbers: v.array(v.string()),
    department: v.string(),
    pathway: v.optional(pathwayValidator),
    catalogSource: courseCatalogSourceValidator,
    term: v.optional(courseTermValidator),
    gradeText: v.optional(v.string()),
    minGrade: v.optional(v.number()),
    maxGrade: v.optional(v.number()),
    prerequisitesText: v.optional(v.string()),
    summary: v.optional(v.string()),
    majorTopics: v.optional(v.string()),
    essentialSkills: v.optional(v.string()),
    studentWorkload: v.optional(v.string()),
    teacherWorkload: v.optional(v.string()),
    searchText: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_title", ["title"])
    .index("by_department_and_title", ["department", "title"])
    .index("by_pathway_and_minGrade_and_maxGrade", [
      "pathway",
      "minGrade",
      "maxGrade",
    ])
    .searchIndex("search_courses", {
      searchField: "searchText",
      filterFields: ["department", "pathway"],
    }),

  onboardingStates: defineTable({
    userId: v.id('users'),
    version: v.number(),
    startedAt: v.optional(v.number()),
    deferredAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    decisions: decisionsValidator,
  }).index('by_userId', ['userId']),

  studentSchedules: defineTable({
    userId: v.id("users"),
    isPublic: v.boolean(),
    // Widen-first migration: readers resolve missing legacy values while the
    // backfill runs, and every current write stores one exclusive assignment.
    lunchPeriod: v.optional(scheduleLunchPeriodValidator),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_lunchPeriod", ["lunchPeriod"]),

  studentScheduleEntries: defineTable({
    scheduleId: v.id("studentSchedules"),
    userId: v.id("users"),
    courseId: v.union(v.id("courses"), v.null()),
    weekday: scheduleWeekdayValidator,
    periodNumber: v.number(),
    className: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_scheduleId_and_weekday_and_periodNumber", [
      "scheduleId",
      "weekday",
      "periodNumber",
    ])
    .index("by_userId", ["userId"])
    .index("by_courseId", ["courseId"]),

  // People someone chose not to see in club chat or hear from as a friend.
  userBlocks: defineTable({
    blockerId: v.id("users"),
    blockedId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_blockerId_and_blockedId", ["blockerId", "blockedId"])
    .index("by_blockedId", ["blockedId"]),

  // The school makes accounts, so a super admin finishes each deletion.
  accountDeletionRequests: defineTable({
    userId: v.id("users"),
    requestedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_requestedAt", ["requestedAt"]),

  studentScheduleFriends: defineTable({
    requesterId: v.id("users"),
    addresseeId: v.id("users"),
    status: friendshipStatusValidator,
    createdAt: v.number(),
    acceptedAt: v.optional(v.number()),
  })
    .index("by_requesterId_and_addresseeId", ["requesterId", "addresseeId"])
    .index("by_addresseeId_and_requesterId", ["addresseeId", "requesterId"])
    .index("by_requesterId_and_status_and_acceptedAt", [
      "requesterId",
      "status",
      "acceptedAt",
    ])
    .index("by_addresseeId_and_status_and_acceptedAt", [
      "addresseeId",
      "status",
      "acceptedAt",
    ]),

  studentFriendShareLinks: defineTable({
    ownerId: v.id("users"),
    tokenDigest: v.string(),
    tokenHint: v.string(),
    mode: friendShareLinkModeValidator,
    expiresAt: v.number(),
    revokedAt: v.optional(v.number()),
    useCount: v.number(),
    lastUsedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_ownerId_and_createdAt", ["ownerId", "createdAt"])
    .index("by_tokenDigest", ["tokenDigest"]),

  studentScheduleGroups: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_ownerId_and_createdAt", ["ownerId", "createdAt"]),

  studentScheduleGroupMembers: defineTable({
    groupId: v.id("studentScheduleGroups"),
    userId: v.id("users"),
    addedAt: v.number(),
  })
    .index("by_groupId_and_addedAt", ["groupId", "addedAt"])
    .index("by_groupId_and_userId", ["groupId", "userId"])
    .index("by_userId_and_addedAt", ["userId", "addedAt"]),

  schoolDayBlocks: defineTable({
    weekday: scheduleWeekdayValidator,
    label: v.string(),
    periodNumber: v.optional(v.number()),
    startTime: v.string(),
    endTime: v.string(),
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_weekday_and_startTime", ["weekday", "startTime"]),

  schoolDayTemplates: defineTable({
    name: v.string(),
    kind: schoolDayTemplateKindValidator,
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_name", ["name"])
    .index("by_kind_and_name", ["kind", "name"]),

  schoolDayTemplateBlocks: defineTable({
    templateId: v.id("schoolDayTemplates"),
    position: v.number(),
    label: v.string(),
    periodNumber: v.optional(v.number()),
    startTime: v.string(),
    endTime: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_templateId_and_position", ["templateId", "position"]),

  schoolScheduleSettings: defineTable({
    key: v.string(),
    regularTemplateId: v.id("schoolDayTemplates"),
    academicYearStartDateKey: v.optional(v.string()),
    academicYearEndDateKey: v.optional(v.string()),
    updatedById: v.id("users"),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  schoolDayDateOverrides: defineTable({
    dateKey: v.string(),
    name: v.string(),
    sourceTemplateId: v.optional(v.id("schoolDayTemplates")),
    mode: v.optional(schoolDayDatePlanModeValidator),
    kind: v.optional(schoolDayTemplateKindValidator),
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_dateKey", ["dateKey"])
    .index("by_sourceTemplateId", ["sourceTemplateId"]),

  schoolDayDateBlocks: defineTable({
    overrideId: v.id("schoolDayDateOverrides"),
    position: v.number(),
    label: v.string(),
    periodNumber: v.optional(v.number()),
    startTime: v.string(),
    endTime: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_overrideId_and_position", ["overrideId", "position"]),

  announcements: defineTable({
    authorId: v.id("users"),
    title: v.string(),
    body: v.string(),
    // Optional for compatibility with existing plain-text announcements.
    // New announcements retain a plain-text summary in `body` for search and
    // notifications, while this canonical source drives formatted rendering.
    bodyMarkdown: v.optional(v.string()),
    targetType: v.union(
      v.literal("SCHOOL_WIDE"),
      v.literal("GRADE"),
      v.literal("PATHWAY"),
      v.literal("CLUB"),
      v.literal("INTERSECTION"),
    ),
    targetGrade: v.optional(v.number()),
    targetGrades: v.array(v.number()),
    targetPathway: v.optional(v.string()),
    targetMajorPathways: v.array(v.string()),
    targetMinorPathways: v.array(v.string()),
    clubId: v.optional(v.id("clubs")),
    // Expiry is not a status: an ACTIVE announcement whose `expiresAt` has
    // passed is expired.
    status: v.union(
      v.literal("PENDING_APPROVAL"),
      v.literal("ACTIVE"),
      v.literal("ARCHIVED"),
      v.literal("REJECTED"),
    ),
    allowComments: v.boolean(),
    isAdminGeneral: v.boolean(),
    createdAt: v.number(),
    expiresAt: v.optional(v.number()),
    approvedAt: v.optional(v.number()),
    approvedById: v.optional(v.id("users")),
    submittedById: v.optional(v.id("users")),
    rejectionNote: v.optional(v.string()),
    promotedUntil: v.optional(v.number()),
    embedUrls: v.optional(v.array(v.string())),
    // Denormalized so the feed can show "3 comments" without reading every
    // comment body. Maintained by the comment mutations; `undefined` on rows
    // written before the counter existed, which serialization falls back to
    // counting until `backfillCommentCount` has run.
    commentCount: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_clubId_and_createdAt", ["clubId", "createdAt"])
    .index("by_clubId", ["clubId"])
    .index("by_status", ["status"])
    .index("by_authorId_and_status", ["authorId", "status"])
    .index("by_clubId_and_status", ["clubId", "status"])
    .index("by_status_and_createdAt", ["status", "createdAt"]),

  comments: defineTable({
    announcementId: v.id("announcements"),
    authorId: v.id("users"),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_announcementId", ["announcementId"]),

  announcementReads: defineTable({
    announcementId: v.id("announcements"),
    userId: v.id("users"),
    readAt: v.number(),
  })
    .index("by_announcementId", ["announcementId"])
    .index("by_userId", ["userId"])
    .index("by_announcementId_and_userId", ["announcementId", "userId"]),

  announcementBookmarks: defineTable({
    announcementId: v.id("announcements"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_announcementId_and_userId", ["announcementId", "userId"]),

  announcementPins: defineTable({
    announcementId: v.id("announcements"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_announcementId_and_userId", ["announcementId", "userId"]),

  clubs: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    logoStorageId: v.optional(v.id("_storage")),
    bannerUrl: v.optional(v.string()),
    bannerStorageId: v.optional(v.id("_storage")),
    accentColor: v.optional(v.string()),
    overview: v.optional(v.string()),
    joinPolicy: clubJoinPolicyValidator,
    memberLimit: v.optional(v.number()),
    joinCode: v.optional(v.string()),
    joinCodeUpdatedAt: v.optional(v.number()),
    joinCodeExpiresAt: v.optional(v.number()),
    isActive: v.boolean(),
    autoCreateUnitChannels: v.optional(v.boolean()),
    volunteerTrackingEnabled: v.optional(v.boolean()),
    volunteerAnalyticsReady: v.optional(v.boolean()),
    volunteerAnalyticsBackfillAt: v.optional(v.number()),
    // Denormalized so a club list does not have to read every member and
    // channel row to show "42 members". Maintained by the membership and
    // channel mutations; `undefined` on rows written before the counters
    // existed, which club summaries fall back to counting until
    // `backfillClubCounts` has run.
    memberCount: v.optional(v.number()),
    channelCount: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_isActive", ["isActive"])
    .index("by_logoStorageId", ["logoStorageId"])
    .index("by_bannerStorageId", ["bannerStorageId"])
    .index("by_isActive_and_name", ["isActive", "name"]),

  clubMembers: defineTable({
    clubId: v.id("clubs"),
    userId: v.id("users"),
    role: v.optional(clubMemberRoleValidator),
    // Custom club titles retain the established LEADER capability. The title
    // itself lives separately so renaming it updates every assignment.
    customRoleId: v.optional(v.id("clubRoles")),
    roleId: v.optional(v.id("clubRoles")),
    joinedAt: v.number(),
  })
    .index("by_userId_and_joinedAt", ["userId", "joinedAt"])
    .index("by_clubId", ["clubId"])
    .index("by_clubId_and_roleId", ["clubId", "roleId"])
    .index("by_clubId_and_customRoleId", ["clubId", "customRoleId"])
    .index("by_clubId_and_userId", ["clubId", "userId"])
    .index("by_userId_and_clubId", ["userId", "clubId"]),

  clubRoles: defineTable({
    clubId: v.id("clubs"),
    name: v.string(),
    // Legacy role-to-unit linkage. Roles and structure are now independent;
    // this remains optional until stored rows are cleaned up.
    leaderUnitId: v.optional(v.id("clubUnits")),
    permissions: v.optional(clubRolePermissionsValidator),
    isDefault: v.optional(v.boolean()),
    showInDirectory: v.optional(v.boolean()),
    position: v.optional(v.number()),
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId_and_name", ["clubId", "name"])
    .index("by_clubId_and_position", ["clubId", "position"])
    .index("by_clubId_and_isDefault", ["clubId", "isDefault"]),

  clubVolunteerLogs: defineTable({
    clubId: v.id("clubs"),
    userId: v.id("users"),
    activity: v.string(),
    serviceDate: v.string(),
    minutes: v.number(),
    notes: v.optional(v.string()),
    proofStorageId: v.id("_storage"),
    status: approvalStatusValidator,
    submittedAt: v.number(),
    reviewedById: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    reviewerNote: v.optional(v.string()),
  })
    .index("by_clubId_and_userId_and_submittedAt", ["clubId", "userId", "submittedAt"])
    .index("by_clubId_and_status_and_submittedAt", ["clubId", "status", "submittedAt"])
    .index("by_clubId_and_submittedAt", ["clubId", "submittedAt"])
    .index("by_clubId_and_userId_and_status_and_submittedAt", ["clubId", "userId", "status", "submittedAt"])
    .index("by_proofStorageId", ["proofStorageId"]),

  clubVolunteerTotals: defineTable({
    clubId: v.id("clubs"),
    userId: v.id("users"),
    approvedMinutes: v.number(),
    approvedCount: v.number(),
    pendingMinutes: v.number(),
    pendingCount: v.number(),
    declinedCount: v.number(),
  }).index("by_clubId_and_userId", ["clubId", "userId"]),

  clubUnits: defineTable({
    clubId: v.id("clubs"),
    parentUnitId: v.optional(v.id("clubUnits")),
    name: v.string(),
    kind: v.optional(v.string()),
    description: v.optional(v.string()),
    joinPolicy: clubUnitJoinPolicyValidator,
    joinCode: v.optional(v.string()),
    joinCodeUpdatedAt: v.optional(v.number()),
    position: v.number(),
    isActive: v.boolean(),
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId_and_parentUnitId_and_position", [
      "clubId",
      "parentUnitId",
      "position",
    ])
    .index("by_parentUnitId_and_isActive_and_position", [
      "parentUnitId",
      "isActive",
      "position",
    ])
    .index("by_clubId_and_isActive_and_position", [
      "clubId",
      "isActive",
      "position",
    ]),

  announcementImages: defineTable({
    announcementId: v.id("announcements"),
    storageId: v.id("_storage"),
    mimeType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_announcementId_and_createdAt", ["announcementId", "createdAt"])
    .index("by_storageId", ["storageId"]),

  clubUnitMembers: defineTable({
    clubId: v.id("clubs"),
    unitId: v.id("clubUnits"),
    userId: v.id("users"),
    // Legacy fields retained only for widen-migrate-narrow compatibility.
    // Current membership semantics are presence-only.
    role: v.optional(clubUnitMemberRoleValidator),
    title: v.optional(v.string()),
    joinedAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_unitId_and_userId", ["unitId", "userId"])
    .index("by_userId_and_clubId", ["userId", "clubId"])
    .index("by_clubId_and_unitId", ["clubId", "unitId"]),

  clubSponsors: defineTable({
    clubId: v.id("clubs"),
    userId: v.id("users"),
    addedAt: v.number(),
  })
    .index("by_clubId", ["clubId"])
    .index("by_userId", ["userId"])
    .index("by_clubId_and_userId", ["clubId", "userId"])
    .index("by_userId_and_clubId", ["userId", "clubId"]),

  clubInvites: defineTable({
    clubId: v.id("clubs"),
    senderId: v.id("users"),
    recipientId: v.id("users"),
    status: inviteStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId_and_recipientId", ["clubId", "recipientId"])
    .index("by_recipientId_and_status_and_updatedAt", [
      "recipientId",
      "status",
      "updatedAt",
    ]),

  clubJoinRequests: defineTable({
    clubId: v.id("clubs"),
    requesterId: v.id("users"),
    status: clubJoinRequestStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId_and_status", ["clubId", "status"])
    .index("by_clubId_and_requesterId_and_status", [
      "clubId",
      "requesterId",
      "status",
    ]),

  clubChannels: defineTable({
    clubId: v.id("clubs"),
    // Navigation placement is independent from access filters.
    ownerUnitId: v.optional(v.id("clubUnits")),
    // Optional during rollout; settings normalizes sibling positions when a
    // manager reorders a channel group.
    position: v.optional(v.number()),
    // Current access model. Role and unit filters are ANDed; explicitly
    // selected people are an OR exception. A unit match includes assignments
    // at the selected unit or any ancestor of it.
    accessPolicyVersion: v.optional(v.literal(2)),
    accessRoleIds: v.optional(v.array(v.id("clubRoles"))),
    accessUnitId: v.optional(v.id("clubUnits")),
    // Legacy audience fields retained while stored channels are widened.
    audienceKind: v.optional(clubChannelAudienceKindValidator),
    audienceUnitId: v.optional(v.id("clubUnits")),
    includeDescendants: v.optional(v.boolean()),
    includeAncestorLeaders: v.optional(v.boolean()),
    postingPolicy: v.optional(clubChannelPostingPolicyValidator),
    // Whiteboards are on unless a channel manager turns them off; absent
    // means on.
    whiteboardsEnabled: v.optional(v.boolean()),
    name: v.string(),
    description: v.optional(v.string()),
    visibility: clubChannelVisibilityValidator,
    createdById: v.id("users"),
    // Legacy denormalized activity marker. New writes derive compact activity
    // from the indexed message stream so hot channels do not contend on, or
    // invalidate every subscription to, this otherwise stable channel row.
    lastMessageAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId_and_visibility", ["clubId", "visibility"])
    .index("by_clubId_and_ownerUnitId", ["clubId", "ownerUnitId"]),

  clubChannelMemberships: defineTable({
    channelId: v.id("clubChannels"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_channelId", ["channelId"])
    .index("by_channelId_and_userId", ["channelId", "userId"])
    .index("by_userId", ["userId"]),

  clubChannelReadReceipts: defineTable({
    clubId: v.id("clubs"),
    channelId: v.id("clubChannels"),
    userId: v.id("users"),
    lastReadAt: v.number(),
  })
    .index("by_userId_and_clubId", ["userId", "clubId"])
    .index("by_userId_and_channelId", ["userId", "channelId"]),

  // Named whiteboards owned by a channel. Access always follows the channel.
  // Board rows hold only list-facing state: drawing advances the board's
  // clock (below) and refreshes `updatedAt` at most every 30 seconds, so the
  // board list is not re-run on every stroke. Archiving hides a board;
  // nothing is ever hard-deleted.
  clubWhiteboards: defineTable({
    clubId: v.id("clubs"),
    channelId: v.id("clubChannels"),
    title: v.string(),
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
    updatedById: v.optional(v.id("users")),
    // Indexed so active and archived boards are read separately; archived
    // boards are unlimited and must never crowd active ones out of a query.
    isArchived: v.boolean(),
    archivedAt: v.optional(v.number()),
    archivedById: v.optional(v.id("users")),
  }).index("by_channelId_and_isArchived_and_updatedAt", [
    "channelId",
    "isArchived",
    "updatedAt",
  ]),

  // A board's high-churn write state. `seq` is a per-board logical clock: every
  // accepted element write takes the next value, so clients can follow
  // changes with an ordered "after seq N" subscription instead of re-reading
  // the whole board. Wall-clock time cannot serve that purpose because
  // concurrent mutations may commit out of timestamp order.
  clubWhiteboardClocks: defineTable({
    boardId: v.id("clubWhiteboards"),
    seq: v.number(),
    liveElementCount: v.number(),
    // The latest edit, copied onto the board row at most every 30 seconds.
    lastEditedAt: v.optional(v.number()),
    lastEditedById: v.optional(v.id("users")),
    activityRefreshScheduled: v.optional(v.boolean()),
  }).index("by_boardId", ["boardId"]),

  // Exact per-channel board counts, maintained by every create, archive,
  // unarchive, and channel cleanup. Enforces the active-board limit and labels
  // the unbounded archive without scanning it.
  clubWhiteboardChannelCounts: defineTable({
    channelId: v.id("clubChannels"),
    active: v.number(),
    archived: v.number(),
  }).index("by_channelId", ["channelId"]),

  // Member-facing version history. Consecutive saves by the same person are
  // coalesced into one revision (like document editors), and so is the
  // revision's audit row; `clubWhiteboardHistory` keeps every write.
  clubWhiteboardRevisions: defineTable({
    boardId: v.id("clubWhiteboards"),
    actorId: v.id("users"),
    kind: v.union(v.literal("EDIT"), v.literal("RESTORE")),
    fromSeq: v.number(),
    toSeq: v.number(),
    created: v.number(),
    updated: v.number(),
    deleted: v.number(),
    restored: v.number(),
    restoredToSeq: v.optional(v.number()),
    auditEventId: v.optional(v.id("auditEvents")),
    startedAt: v.number(),
    updatedAt: v.number(),
  }).index("by_boardId_and_toSeq", ["boardId", "toSeq"]),

  // Small preview image per board, kept apart from the board row so list
  // subscriptions never re-read image bytes when someone draws.
  clubWhiteboardThumbnails: defineTable({
    boardId: v.id("clubWhiteboards"),
    dataUrl: v.string(),
    updatedAt: v.number(),
  }).index("by_boardId", ["boardId"]),

  // Latest state of each Excalidraw element. `data` is the element's JSON so
  // arbitrary editor fields never collide with Convex field-name rules.
  // Erased elements stay as tombstones for a day so stale clients cannot
  // resurrect them, then are pruned; history keeps every version.
  clubWhiteboardElements: defineTable({
    boardId: v.id("clubWhiteboards"),
    elementId: v.string(),
    seq: v.number(),
    version: v.number(),
    versionNonce: v.number(),
    isDeleted: v.boolean(),
    data: v.string(),
    updatedById: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_boardId_and_elementId", ["boardId", "elementId"])
    .index("by_boardId_and_seq", ["boardId", "seq"])
    .index("by_boardId_and_isDeleted", ["boardId", "isDeleted"])
    .index("by_isDeleted_and_updatedAt", ["isDeleted", "updatedAt"]),

  // Append-only record of every accepted element write, retained for
  // moderation so staff can reconstruct the board as of any audited edit.
  clubWhiteboardHistory: defineTable({
    boardId: v.id("clubWhiteboards"),
    seq: v.number(),
    elementId: v.string(),
    isDeleted: v.boolean(),
    data: v.string(),
    actorId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_boardId_and_seq", ["boardId", "seq"])
    .index("by_boardId_and_elementId_and_seq", ["boardId", "elementId", "seq"]),

  // High-churn pointer positions, kept apart from the board row so cursor
  // movement never invalidates element or board subscriptions. Only the
  // board's own cursor subscription reads this table.
  clubWhiteboardCursors: defineTable({
    boardId: v.id("clubWhiteboards"),
    userId: v.id("users"),
    // Absent until the viewer's pointer enters the canvas; the row alone
    // still marks them as present on the board.
    x: v.optional(v.number()),
    y: v.optional(v.number()),
    button: v.union(v.literal("up"), v.literal("down")),
    updatedAt: v.number(),
  })
    .index("by_boardId_and_userId", ["boardId", "userId"])
    .index("by_boardId_and_updatedAt", ["boardId", "updatedAt"]),

  // Who has a board open, refreshed at most every ten seconds per viewer, so
  // the board list's "people here now" never re-runs on pointer movement.
  clubWhiteboardPresence: defineTable({
    boardId: v.id("clubWhiteboards"),
    userId: v.id("users"),
    lastSeenAt: v.number(),
  })
    .index("by_boardId_and_userId", ["boardId", "userId"])
    .index("by_boardId_and_lastSeenAt", ["boardId", "lastSeenAt"]),

  clubTags: defineTable({
    clubId: v.id("clubs"),
    name: v.string(),
    slug: v.string(),
    createdById: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_clubId", ["clubId"])
    .index("by_clubId_and_slug", ["clubId", "slug"]),

  clubTagMembers: defineTable({
    tagId: v.id("clubTags"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_tagId", ["tagId"])
    .index("by_userId", ["userId"]),

  clubPeopleGroups: defineTable({
    clubId: v.id("clubs"),
    name: v.string(),
    description: v.optional(v.string()),
    position: v.number(),
    createdById: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId_and_position", ["clubId", "position"])
    .index("by_clubId_and_name", ["clubId", "name"]),

  clubPeopleGroupRules: defineTable({
    clubId: v.id("clubs"),
    groupId: v.id("clubPeopleGroups"),
    kind: clubPeopleGroupRuleKindValidator,
    roleId: v.optional(v.id("clubRoles")),
    userId: v.optional(v.id("users")),
    unitId: v.optional(v.id("clubUnits")),
    createdAt: v.number(),
  })
    .index("by_groupId", ["groupId"])
    .index("by_clubId_and_groupId", ["clubId", "groupId"]),

  clubChannelMessages: defineTable({
    channelId: v.id("clubChannels"),
    authorId: v.id("users"),
    parentMessageId: v.optional(v.id("clubChannelMessages")),
    replyToMessageId: v.optional(v.id("clubChannelMessages")),
    body: v.string(),
    bodyMarkdown: v.optional(v.string()),
    bodyRich: v.optional(v.any()),
    clientGeneratedId: v.optional(v.string()),
    clientSentAt: v.optional(v.number()),
    isPinned: v.boolean(),
    pinnedAt: v.optional(v.number()),
    pollQuestion: v.optional(v.string()),
    pollOptions: v.optional(v.array(clubChannelPollOptionValidator)),
    deletedAt: v.optional(v.number()),
    editedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_channelId_and_createdAt", ["channelId", "createdAt"])
    .index("by_channelId_and_parentMessageId_and_createdAt", [
      "channelId",
      "parentMessageId",
      "createdAt",
    ])
    .index("by_channelId_and_isPinned_and_pinnedAt", [
      "channelId",
      "isPinned",
      "pinnedAt",
    ])
    .index("by_authorId_and_createdAt", ["authorId", "createdAt"])
    .index("by_authorId_and_clientGeneratedId", ["authorId", "clientGeneratedId"])
    .searchIndex("search_body", {
      searchField: "body",
      filterFields: ["channelId"],
    }),

  clubChannelMessagePollVotes: defineTable({
    messageId: v.id("clubChannelMessages"),
    userId: v.id("users"),
    optionId: v.string(),
    createdAt: v.number(),
  })
    .index("by_messageId_and_optionId", ["messageId", "optionId"])
    .index("by_messageId_and_userId", ["messageId", "userId"]),

  clubChannelMessageAttachments: defineTable({
    messageId: v.id("clubChannelMessages"),
    storageId: v.optional(v.id("_storage")),
    uploaderId: v.optional(v.id("users")),
    fileName: v.string(),
    fileUrl: v.string(),
    mimeType: v.optional(v.string()),
    size: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_messageId_and_createdAt", ["messageId", "createdAt"])
    .index("by_storageId", ["storageId"]),

  clubChannelAttachmentUploads: defineTable({
    uploaderId: v.id("users"),
    storageId: v.id("_storage"),
    fileName: v.string(),
    mimeType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_storageId", ["storageId"])
    .index("by_uploaderId_and_createdAt", ["uploaderId", "createdAt"]),

  feedbackImageUploads: defineTable({
    uploaderId: v.id("users"),
    storageId: v.id("_storage"),
    mimeType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_storageId", ["storageId"])
    .index("by_uploaderId_and_createdAt", ["uploaderId", "createdAt"]),

  volunteerProofUploads: defineTable({
    uploaderId: v.id("users"),
    storageId: v.id("_storage"),
    mimeType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_storageId", ["storageId"])
    .index("by_uploaderId_and_createdAt", ["uploaderId", "createdAt"]),

  announcementImageUploads: defineTable({
    uploaderId: v.id("users"),
    storageId: v.id("_storage"),
    mimeType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_storageId", ["storageId"])
    .index("by_uploaderId_and_createdAt", ["uploaderId", "createdAt"]),

  uploadIntents: defineTable({
    uploaderId: v.id("users"),
    purpose: v.union(
      v.literal("CHAT_ATTACHMENT"),
      v.literal("CLUB_IMAGE"),
      v.literal("USER_IMAGE"),
      v.literal("FEEDBACK_IMAGE"),
      v.literal("ANNOUNCEMENT_IMAGE"),
      v.literal("SCHEDULE_OCR"),
      v.literal("VOLUNTEER_PROOF"),
    ),
    storageId: v.optional(v.id("_storage")),
    createdAt: v.number(),
    expiresAt: v.number(),
    claimedAt: v.optional(v.number()),
  })
    .index("by_storageId", ["storageId"])
    .index("by_uploaderId_and_createdAt", ["uploaderId", "createdAt"]),

  uploadUsage: defineTable({
    uploaderId: v.id("users"),
    uploadIntentId: v.id("uploadIntents"),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_uploadIntentId", ["uploadIntentId"])
    .index("by_uploaderId_and_createdAt", ["uploaderId", "createdAt"]),

  // Tenor share pages resolved to their GIF media, so each pasted link is
  // fetched once rather than by every viewer. Unresolvable links are retried
  // after an hour.
  chatGifLinkResolutions: defineTable({
    url: v.string(),
    mediaUrl: v.union(v.string(), v.null()),
    resolvedAt: v.number(),
  }).index("by_url", ["url"]),

  clubChannelMessageReactions: defineTable({
    messageId: v.id("clubChannelMessages"),
    userId: v.id("users"),
    emoji: v.string(),
    createdAt: v.number(),
  })
    .index("by_messageId_and_emoji", ["messageId", "emoji"])
    .index("by_messageId_and_userId_and_emoji", [
      "messageId",
      "userId",
      "emoji",
    ])
    .index("by_messageId_and_emoji_and_userId", [
      "messageId",
      "emoji",
      "userId",
    ])
    .index("by_userId_and_createdAt", ["userId", "createdAt"])
    .index("by_messageId_and_createdAt", ["messageId", "createdAt"]),

  clubChannelMessageMentions: defineTable({
    messageId: v.id("clubChannelMessages"),
    userId: v.optional(v.id("users")),
    tagId: v.optional(v.id("clubTags")),
    roleId: v.optional(v.id("clubRoles")),
    unitId: v.optional(v.id("clubUnits")),
    kind: clubMentionKindValidator,
    token: v.string(),
    createdAt: v.number(),
  })
    .index("by_messageId_and_userId", ["messageId", "userId"])
    .index("by_userId", ["userId"]),

  // Everyone a message pinged, with group mentions resolved when it was
  // posted. Chat highlights a message for exactly the people it notified.
  clubChannelMessageMentionRecipients: defineTable({
    messageId: v.id("clubChannelMessages"),
    userId: v.id("users"),
    createdAt: v.number(),
  }).index("by_messageId_and_userId", ["messageId", "userId"]),

  eventCategories: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),

  events: defineTable({
    authorId: v.id("users"),
    ownerId: v.optional(v.id("users")),
    clubId: v.optional(v.id("clubs")),
    categoryId: v.optional(v.id("eventCategories")),
    status: eventStatusValidator,
    type: eventTypeValidator,
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    flyerUrl: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    registrationOpensAt: v.optional(v.number()),
    registrationClosesAt: v.optional(v.number()),
    allowedMajorPathways: v.array(pathwayValidator),
    allowedMinorPathways: v.array(pathwayValidator),
    requiredMajorWorkshopCount: v.number(),
    // Never read; removed by events/migrations:dropUnusedLifecycleFields.
    isInactive: v.optional(v.boolean()),
    deactivatedAt: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clubId", ["clubId"])
    .index("by_clubId_and_status", ["clubId", "status"])
    .index("by_status", ["status"])
    .index("by_status_and_startAt", ["status", "startAt"])
    .index("by_startAt", ["startAt"])
    // DRAFT and APPROVED were never set on an event; sponsors' decisions live
    // on `eventApprovals`.
    .staged({
      status: v.union(
        v.literal("PENDING_APPROVAL"),
        v.literal("PUBLISHED"),
        v.literal("CANCELLED"),
      ),
      isInactive: undefined,
      deactivatedAt: undefined,
    }),

  eventApprovals: defineTable({
    eventId: v.id("events"),
    sponsorId: v.id("users"),
    status: approvalStatusValidator,
    note: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_eventId_and_sponsorId", ["eventId", "sponsorId"])
    .index("by_eventId_and_status", ["eventId", "status"])
    .index("by_sponsorId_and_status", ["sponsorId", "status"]),

  calendarEntries: defineTable({
    shortSpan: v.optional(v.boolean()),
    allDay: v.optional(v.boolean()),
    eventId: v.optional(v.id("events")),
    flexFridayId: v.optional(v.id("flexFridays")),
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    tags: v.array(v.string()),
    source: calendarSourceValidator,
    createdById: v.optional(v.id("users")),
    createdAt: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_flexFridayId", ["flexFridayId"])
    .index("by_startAt", ["startAt"])
    .index("by_source_span_start", ["source", "shortSpan", "startAt"])
    .index("by_owner_source_span_start", ["createdById", "source", "shortSpan", "startAt"])
    .index("by_source_and_startAt", ["source", "startAt"])
    .index("by_createdById_and_source_and_startAt", ["createdById", "source", "startAt"])
    .index("by_source_and_endAt", ["source", "endAt"])
    .index("by_createdById_and_source_and_endAt", ["createdById", "source", "endAt"]),

  calendarInvites: defineTable({
    shortSpan: v.optional(v.boolean()),
    startAt: v.optional(v.number()),
    endAt: v.optional(v.number()),
    calendarEntryId: v.id("calendarEntries"),
    senderId: v.id("users"),
    recipientId: v.id("users"),
    status: inviteStatusValidator,
    createdAt: v.number(),
    respondedAt: v.optional(v.number()),
  })
    .index("by_recipient_status_span_start", ["recipientId", "status", "shortSpan", "startAt"])
    .index("by_calendarEntryId", ["calendarEntryId"])
    .index("by_calendarEntryId_and_recipientId", [
      "calendarEntryId",
      "recipientId",
    ])
    .index("by_recipientId_and_status_and_createdAt", [
      "recipientId",
      "status",
      "createdAt",
    ]),

  externalCalendarSubscriptions: defineTable({
    userId: v.id("users"),
    provider: externalCalendarProviderValidator,
    displayName: v.string(),
    feedUrl: v.string(),
    status: externalCalendarSubscriptionStatusValidator,
    lastSyncedAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    // Digest of the imported events at the last successful sync. A refresh
    // that parses to the same digest skips reconciling the event rows.
    eventsHash: v.optional(v.string()),
    nextRefreshAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId_and_createdAt", ["userId", "createdAt"])
    .index("by_status_and_nextRefreshAt", ["status", "nextRefreshAt"]),

  externalCalendarEvents: defineTable({
    shortSpan: v.optional(v.boolean()),
    subscriptionId: v.id("externalCalendarSubscriptions"),
    userId: v.id("users"),
    externalId: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    allDay: v.optional(v.boolean()),
    url: v.optional(v.string()),
    tags: v.array(v.string()),
    lastSeenAt: v.number(),
  })
    .index("by_subscriptionId_and_externalId", ["subscriptionId", "externalId"])
    .index("by_user_span_start", ["userId", "shortSpan", "startAt"])
    .index("by_userId_and_startAt", ["userId", "startAt"])
    .index("by_userId_and_endAt", ["userId", "endAt"])
    .index("by_subscriptionId_and_lastSeenAt", [
      "subscriptionId",
      "lastSeenAt",
    ]),

  flexFridays: defineTable({
    date: v.number(),
    type: flexFridayTypeValidator,
    gradeLevel: v.optional(v.number()),
    pathway: v.optional(pathwayValidator),
    isSchoolDay: v.boolean(),
    notes: v.optional(v.string()),
    // Denormalized so listing fifty Fridays does not read every session row of
    // each one to count them. Maintained by the session mutations; `undefined`
    // on rows written before the counter existed, which the list falls back to
    // counting until `backfillFlexSessionCount` has run.
    sessionCount: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_date", ["date"]),

  flexSessions: defineTable({
    flexFridayId: v.id("flexFridays"),
    title: v.string(),
    description: v.optional(v.string()),
    startTime: v.string(),
    endTime: v.string(),
    sessionType: flexSessionTypeValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_flexFridayId", ["flexFridayId"]),

  flexWorkshops: defineTable({
    teacherId: v.optional(v.id("users")),
    title: v.string(),
    description: v.optional(v.string()),
    location: v.optional(v.string()),
    capacity: v.optional(v.number()),
    targetGrades: v.array(v.number()),
    targetMajorPathways: v.array(pathwayValidator),
    targetMinorPathways: v.array(pathwayValidator),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),

  flexWorkshopSessions: defineTable({
    workshopId: v.id("flexWorkshops"),
    sessionId: v.id("flexSessions"),
    createdAt: v.number(),
  })
    .index("by_workshopId_and_sessionId", ["workshopId", "sessionId"])
    .index("by_sessionId", ["sessionId"]),

  flexRegistrations: defineTable({
    workshopId: v.id("flexWorkshops"),
    studentId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_workshopId_and_studentId", ["workshopId", "studentId"])
    .index("by_studentId", ["studentId"]),

  flexAssignments: defineTable({
    workshopId: v.id("flexWorkshops"),
    studentId: v.id("users"),
    assignedBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_workshopId_and_studentId", ["workshopId", "studentId"])
    .index("by_studentId", ["studentId"]),

  flexAttendances: defineTable({
    workshopId: v.id("flexWorkshops"),
    studentId: v.id("users"),
    flexFridayId: v.id("flexFridays"),
    // Copied from the Friday, independent of when staff mark attendance.
    // Friday dates are fixed on creation. A future reschedule must update
    // matching attendance rows as well.
    fridayDate: v.optional(v.number()),
    status: flexAttendanceStatusValidator,
    markedById: v.id("users"),
    markedAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_workshopId_and_studentId", ["workshopId", "studentId"])
    .index("by_studentId_and_fridayDate", ["studentId", "fridayDate"])
    .index("by_flexFridayId", ["flexFridayId"]),

  moderationKeywordRules: defineTable({
    keyword: v.string(),
    addedById: v.id("users"),
    isActive: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_keyword", ["keyword"])
    .index("by_isActive", ["isActive"])
    .index("by_isActive_and_createdAt", ["isActive", "createdAt"]),

  moderationReports: defineTable({
    submitterId: v.id("users"),
    contentType: v.string(),
    queue: v.optional(v.union(v.literal("FEEDBACK"), v.literal("MODERATION"))),
    imageCount: v.optional(v.number()),
    responseCount: v.optional(v.number()),
    contentId: v.string(),
    clubId: v.optional(v.id("clubs")),
    reportedUserId: v.optional(v.id("users")),
    reason: v.string(),
    // IN_REVIEW is general feedback only: a reviewer has picked it up. GitHub
    // keeps the issue open, as for PENDING.
    status: feedbackStatusValidator,
    isEscalated: v.boolean(),
    // Recorded with general feedback so staff can reproduce the issue against
    // the same in-app release. Optional preserves existing report records.
    appVersion: v.optional(v.string()),
    clientMetadata: v.optional(feedbackMetadataValidator),
    reviewNote: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
    // These fields are populated only for GENERAL feedback mirrored to GitHub.
    // They are optional so existing reports remain valid during the migration.
    githubIssueNumber: v.optional(v.number()),
    githubIssueUrl: v.optional(v.string()),
    githubIssueSyncState: v.optional(githubSyncStateValidator),
    githubIssueSyncError: v.optional(v.union(v.string(), v.null())),
    // When the current PENDING sync was queued, so a sync that died without
    // recording an outcome can be retried. Absent on reports queued before.
    githubIssueSyncQueuedAt: v.optional(v.number()),
    // Set while a push is mirroring the status onto the linked issue; at most
    // one runs per report. Disagreeing GitHub events are ignored meanwhile.
    // A push renews it every round, so one left to lapse has died.
    githubIssuePushingSince: v.optional(v.number()),
    githubIssueCreatedAt: v.optional(v.number()),
    // The newest issue `updated_at` the app has accounted for, on GitHub's
    // clock. Only GitHub timestamps go here, so events compare like with like.
    githubIssueStateUpdatedAt: v.optional(v.number()),
    // When staff set a status the issue does not show yet, on Convex's clock.
    // Cleared once a push mirrors it or a newer GitHub change replaces it.
    githubIssueDecidedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_githubIssuePushingSince", ["githubIssuePushingSince"])
    .index("by_createdAt", ["createdAt"])
    .index("by_status_and_createdAt", ["status", "createdAt"])
    .index("by_queue_and_createdAt", ["queue", "createdAt"])
    .index("by_queue_and_status_and_createdAt", ["queue", "status", "createdAt"])
    .index("by_clubId_and_createdAt", ["clubId", "createdAt"])
    .index("by_githubIssueNumber", ["githubIssueNumber"])
    .index("by_submitterId_and_contentType_and_createdAt", [
      "submitterId",
      "contentType",
      "createdAt",
    ]),

  feedbackReportImages: defineTable({
    githubAssetUrl: v.optional(v.string()),
    reportId: v.id("moderationReports"),
    storageId: v.id("_storage"),
    mimeType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  })
    .index("by_reportId_and_createdAt", ["reportId", "createdAt"])
    .index("by_storageId", ["storageId"]),

  feedbackReportResponses: defineTable({
    reportId: v.id("moderationReports"),
    authorId: v.id("users"),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_reportId_and_createdAt", ["reportId", "createdAt"]),

  wrappedSnapshots: defineTable({
    userId: v.id("users"),
    schoolYearStart: v.number(),
    schoolYearLabel: v.string(),
    rangeStart: v.number(),
    rangeEnd: v.number(),
    schemaVersion: v.number(),
    summary: wrappedSummaryValidator,
    messagesSent: v.number(),
    channelsEngaged: v.number(),
    friends: v.number(),
    clubs: v.number(),
    flexCredits: v.number(),
    pathwayFlexCredits: v.number(),
    reactionsReceived: v.number(),
    longestStreak: v.number(),
    generatedAt: v.number(),
  })
    .index("by_userId_and_schoolYearStart", ["userId", "schoolYearStart"])
    .index("by_schoolYearStart", ["schoolYearStart"]),

  seedRuns: defineTable({
    key: v.string(),
    runId: v.string(),
    phase: v.string(),
    status: v.optional(seedRunStatusValidator),
    profile: v.optional(seedProfileValidator),
    cursor: v.optional(v.union(v.string(), v.null())),
    startedAt: v.number(),
    updatedAt: v.number(),
    completedAt: v.optional(v.union(v.number(), v.null())),
    error: v.optional(v.union(v.string(), v.null())),
  }).index("by_key", ["key"]),

  seedCredentials: defineTable({
    runId: v.string(),
    uniqueId: v.string(),
    temporaryPassword: v.string(),
    createdAt: v.number(),
  })
    .index("by_runId_and_createdAt", ["runId", "createdAt"])
    .index("by_createdAt", ["createdAt"]),
});

export default schema;
