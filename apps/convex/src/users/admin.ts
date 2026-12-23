import { removeSafetyRecords } from "./_safety";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import { components, internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "../_generated/server";
import { logAuditEvent } from "../audit/_lib";
import { settleSponsorApprovals } from "../events/approvals";
import {
  getCurrentAppUser,
  requireAnyRole,
  viewerWithRoles,
} from "../../lib/currentUser";
import {
  ADMIN_ROLES,
  STAFF_ROLES,
  SUPER_ADMIN_ROLES,
  isPrivilegedAccount,
  isStudent,
  isSuperAdmin,
  sameRoles,
  type AppRole,
} from "../../../shared/roles";
import {
  appRoleValidator,
  pathwayValidator,
  type Pathway,
} from "../validators";
import {
  authComponent,
  createAuth,
} from "../auth";
import { getStoredUserCount, incrementUserCounts } from "../stats";
import {
  createLinkedUser,
  createUserResultValidator,
  buildStudentEmail,
  generateTemporaryPassword,
  isGradeLevelOutOfRange,
  normalizeUniqueId,
  adminUserProfileValidator,
  applyRoleChange,
  assertCanActOn,
  assertCanResetPassword,
  betterAuthRoleForAppRoles,
  isPrivilegeReduction,
  revokeBetterAuthSessions,
  setBetterAuthPassword,
  syncBetterAuthRole,
  studentExportRowValidator,
  userImportResultValidator,
  userImportRowResultValidator,
  toAdminUserProfile,
  userRoleGroupValidator,
  writeUserNames,
} from "./_lib";
import { assertCsvRowCount, recordAuditBestEffort, runCsvRows } from "./_csvRows";
import { parseUserSearch } from "../../../shared/admin-user-filters";
import { rosterDetailsValidator, rosterFilterValidator, userRoster } from "./_roster";
import { MAX_BULK_USER_DELETION_SIZE } from "../../../shared/limits";

const studentImportRowValidator = v.object({
  uniqueId: v.string(),
  firstName: v.string(),
  lastName: v.string(),
  gradeLevel: v.optional(v.number()),
  major: v.optional(pathwayValidator),
  minor: v.optional(pathwayValidator),
  email: v.optional(v.string()),
});

const studentBulkUpdateRowValidator = v.object({
  uniqueId: v.string(),
  gradeLevel: v.optional(v.union(v.number(), v.null())),
  major: v.optional(v.union(pathwayValidator, v.null())),
  minor: v.optional(v.union(pathwayValidator, v.null())),
});

const administratorImportRowValidator = v.object({
  uniqueId: v.string(),
  firstName: v.string(),
  lastName: v.string(),
  email: v.string(),
});

const userListRowValidator = adminUserProfileValidator.extend({
  roster: v.optional(rosterDetailsValidator),
});

export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    // Exact record target for admin links. Authorization still comes from the session.
    userId: v.optional(v.string()),
    roleGroup: v.optional(userRoleGroupValidator),
    roster: v.optional(v.object({
      schoolYear: v.number(),
      filters: rosterFilterValidator,
      search: v.optional(v.string()),
    })),
  },
  returns: paginationResultValidator(userListRowValidator),
  handler: async (ctx, args) => {
    const actor = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!actor) {
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      };
    }

    const year = args.roster?.schoolYear;
    if (year !== undefined && (!Number.isInteger(year) || year < 2000 || year > 2100)) {
      throw new ConvexError("Invalid school year.");
    }
    const roster = userRoster(ctx, year);

    if (args.userId !== undefined) {
      const id = ctx.db.normalizeId("users", args.userId);
      const uniqueId = normalizeUniqueId(args.userId);
      const target = id ? await ctx.db.get(id) : await ctx.db.query("users")
        .withIndex("by_uniqueId", (q) => q.eq("uniqueId", uniqueId))
        .unique();
      return { page: target ? [await roster.serialize(target)] : [], isDone: true, continueCursor: "" };
    }

    const parsed = parseUserSearch(args.roster?.search ?? "");
    const plainSearch = args.search?.trim() || undefined;
    if (parsed.error || (plainSearch && plainSearch.length > 500)) {
      return { page: [], isDone: true, continueCursor: "" };
    }

    const terms = [
      ...parsed.terms,
      ...(plainSearch?.split(/\s+/).map((value) => ({ field: "text" as const, value, exclude: false })) ?? []),
    ];
    const page = await roster.page(args.roleGroup ?? "all", args.roster?.filters ?? {}, terms, args.paginationOpts);
    return { ...page, page: await Promise.all(page.page.map(roster.serialize)) };
  },
});

export const count = query({
  args: {
    roleGroup: v.optional(userRoleGroupValidator),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const actor = await viewerWithRoles(ctx, STAFF_ROLES);
    if (!actor) {
      return 0;
    }

    const roleGroup = args.roleGroup ?? "all";

    const storedCount = await getStoredUserCount(ctx, roleGroup);
    if (storedCount !== null) return storedCount;

    // Old deployments do not have the newer role-group counters yet. Keep the
    // count exact until `internal.stats.rebuildUserCounts` runs once.
    const users =
      roleGroup === "students"
        ? await ctx.db
            .query("users")
            .withIndex("by_isStudent_and_lastName_and_firstName", (q) =>
              q.eq("isStudent", true),
            )
            .take(10000)
        : roleGroup === "teachers"
          ? await ctx.db
              .query("users")
              .withIndex("by_isTeacherStaff_and_lastName_and_firstName", (q) =>
                q.eq("isTeacherStaff", true),
              )
              .take(10000)
          : roleGroup === "student-admin"
            ? await ctx.db
                .query("users")
                .withIndex(
                  "by_isStudentAdmin_and_lastName_and_firstName",
                  (q) => q.eq("isStudentAdmin", true),
                )
                .take(10000)
            : roleGroup === "other"
              ? await ctx.db
                  .query("users")
                  .withIndex("by_isOtherRole_and_lastName_and_firstName", (q) =>
                    q.eq("isOtherRole", true),
                  )
                  .take(10000)
              : await ctx.db
                  .query("users")
                  .withIndex("by_lastName_and_firstName")
                  .take(10000);

    return users.length;
  },
});

export const createUser = mutation({
  args: {
    uniqueId: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    gradeLevel: v.optional(v.number()),
    major: v.optional(pathwayValidator),
    minor: v.optional(pathwayValidator),
    email: v.optional(v.string()),
    password: v.optional(v.string()),
    roles: v.optional(v.array(appRoleValidator)),
  },
  returns: createUserResultValidator,
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, ADMIN_ROLES);

    const requestedRoles: AppRole[] = args.roles?.length ? args.roles : ["STUDENT"];
    if (isPrivilegedAccount(requestedRoles) && !isSuperAdmin(actor)) {
      throw new ConvexError("Only super admins can create admin accounts.");
    }

    const result = await createLinkedUser(ctx, {
      ...args,
      roles: requestedRoles,
    });

    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "user.created",
      entityId: result.user._id,
      meta: { roles: requestedRoles },
    });

    return result;
  },
});

type UserImportRowResult = Infer<typeof userImportRowResultValidator>;
type UserImportResult = Infer<typeof userImportResultValidator>;

const studentBulkUpdateRowResultValidator = v.union(
  v.object({ kind: v.literal("updated") }),
  v.object({ kind: v.literal("skipped"), error: v.optional(v.string()) }),
);
type StudentBulkUpdateRowResult = Infer<typeof studentBulkUpdateRowResultValidator>;

const studentBulkUpdateResultValidator = v.object({
  updated: v.number(),
  skipped: v.number(),
  errors: v.array(v.string()),
});
type StudentBulkUpdateResult = Infer<typeof studentBulkUpdateResultValidator>;

function foldImportRow(
  results: UserImportResult,
  rowNumber: number,
  outcome: UserImportRowResult,
) {
  if (outcome.kind === "created") {
    results.created += 1;
    if (outcome.credential) results.generatedCredentials.push(outcome.credential);
  } else {
    results.skipped += 1;
    if (outcome.error) results.errors.push(`Row ${rowNumber}: ${outcome.error}`);
  }
}

export const requireStudentImportActor = internalQuery({
  args: {},
  returns: v.id("users"),
  handler: async (ctx): Promise<Id<"users">> => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, ADMIN_ROLES);
    return actor._id;
  },
});

export const importStudentRow = internalMutation({
  args: {
    row: studentImportRowValidator,
  },
  returns: userImportRowResultValidator,
  handler: async (ctx, args): Promise<UserImportRowResult> => {
    const { row } = args;
    const uniqueId = normalizeUniqueId(row.uniqueId);
    const firstName = row.firstName.trim();
    const lastName = row.lastName.trim();

    const skip = (error?: string): UserImportRowResult => ({
      kind: "skipped",
      ...(error === undefined ? {} : { error }),
    });

    if (!uniqueId || !firstName || !lastName) {
      return skip("missing first name, last name, or student id");
    }
    if (uniqueId.length < 3) {
      return skip(
        `Student ID '${uniqueId}' is too short. It must be at least 3 characters.`,
      );
    }
    if (row.gradeLevel != null && isGradeLevelOutOfRange(row.gradeLevel)) {
      return skip(
        `Grade level must be between 9 and 12. Received "${row.gradeLevel}"`,
      );
    }
    if (row.major && row.minor && row.major === row.minor) {
      return skip("Minor pathway must be different from major pathway");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_uniqueId", (q) => q.eq("uniqueId", uniqueId))
      .unique();

    if (existing) {
      return skip();
    }

    const email = row.email?.trim() || buildStudentEmail(uniqueId);
    const temporaryPassword = generateTemporaryPassword();

    // Let failures escape so this student's entire transaction rolls back.
    await createLinkedUser(ctx, {
      uniqueId,
      firstName,
      lastName,
      gradeLevel: row.gradeLevel,
      major: row.major,
      minor: row.minor,
      email,
      password: temporaryPassword,
      roles: ["STUDENT"],
    });

    return {
      kind: "created",
      credential: {
        firstName,
        lastName,
        uniqueId,
        email,
        temporaryPassword,
      },
    };
  },
});

export const updateStudentRow = internalMutation({
  args: {
    row: studentBulkUpdateRowValidator,
  },
  returns: studentBulkUpdateRowResultValidator,
  handler: async (ctx, args): Promise<StudentBulkUpdateRowResult> => {
    const uniqueId = normalizeUniqueId(args.row.uniqueId);
    const skip = (error?: string): StudentBulkUpdateRowResult => ({
      kind: "skipped",
      ...(error === undefined ? {} : { error }),
    });

    if (!uniqueId) return skip("missing student ID");
    if (
      args.row.gradeLevel === undefined &&
      args.row.major === undefined &&
      args.row.minor === undefined
    ) {
      return skip("no fields to update");
    }
    if (
      args.row.gradeLevel !== undefined &&
      args.row.gradeLevel !== null &&
      isGradeLevelOutOfRange(args.row.gradeLevel)
    ) {
      return skip("grade level must be between 9 and 12");
    }

    const student = await ctx.db
      .query("users")
      .withIndex("by_uniqueId", (q) => q.eq("uniqueId", uniqueId))
      .unique();
    if (!student || !student.isStudent) return skip(`student ID '${uniqueId}' was not found`);

    const major = args.row.major === undefined ? student.major : args.row.major ?? undefined;
    const minor = args.row.minor === undefined ? student.minor : args.row.minor ?? undefined;
    if (major && minor && major === minor) {
      return skip("minor pathway must be different from major pathway");
    }

    const updates: {
      gradeLevel?: number;
      major?: Pathway;
      minor?: Pathway;
      updatedAt: number;
    } = { updatedAt: Date.now() };
    if (args.row.gradeLevel !== undefined) updates.gradeLevel = args.row.gradeLevel ?? undefined;
    if (args.row.major !== undefined) updates.major = args.row.major ?? undefined;
    if (args.row.minor !== undefined) updates.minor = args.row.minor ?? undefined;
    await ctx.db.patch(student._id, updates);

    return { kind: "updated" };
  },
});

export const logStudentImportAudit = internalMutation({
  args: {
    actorId: v.id("users"),
    created: v.number(),
    skipped: v.number(),
    generatedPasswords: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    await logAuditEvent(ctx, {
      actorId: args.actorId,
      action: "USER_CSV_IMPORT",
      meta: {
        created: args.created,
        skipped: args.skipped,
        generatedPasswords: args.generatedPasswords,
      },
    });
    return null;
  },
});

export const logStudentBulkUpdateAudit = internalMutation({
  args: {
    actorId: v.id("users"),
    updated: v.number(),
    skipped: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    await logAuditEvent(ctx, {
      actorId: args.actorId,
      action: "USER_CSV_BULK_UPDATED",
      entityId: "bulk",
      meta: { updated: args.updated, skipped: args.skipped },
    });
    return null;
  },
});

export const importStudents = action({
  args: {
    rows: v.array(studentImportRowValidator),
  },
  returns: userImportResultValidator,
  handler: async (ctx, args): Promise<UserImportResult> => {
    const actorId: Id<"users"> = await ctx.runQuery(
      internal.users.admin.requireStudentImportActor,
      {},
    );
    assertCsvRowCount(args.rows.length, {
      none: "Import at least one student.",
      tooMany: "Import at most 200 students at a time.",
    });

    const results: UserImportResult = {
      created: 0,
      skipped: 0,
      errors: [],
      generatedCredentials: [],
    };
    const rows = await runCsvRows(args.rows, {
      duplicateError: (uniqueId) => `Duplicate student ID '${uniqueId}' in this CSV.`,
      processRow: (row): Promise<UserImportRowResult> =>
        ctx.runMutation(internal.users.admin.importStudentRow, { row }),
    });
    for (const { rowNumber, outcome } of rows) foldImportRow(results, rowNumber, outcome);

    await recordAuditBestEffort("student import", () =>
      ctx.runMutation(internal.users.admin.logStudentImportAudit, {
        actorId,
        created: results.created,
        skipped: results.skipped,
        generatedPasswords: true,
      }),
    );

    return results;
  },
});

export const updateStudents = action({
  args: {
    rows: v.array(studentBulkUpdateRowValidator),
  },
  returns: studentBulkUpdateResultValidator,
  handler: async (ctx, args): Promise<StudentBulkUpdateResult> => {
    const actorId: Id<"users"> = await ctx.runQuery(
      internal.users.admin.requireStudentImportActor,
      {},
    );
    assertCsvRowCount(args.rows.length, {
      none: "Import at least one student update.",
      tooMany: "Update at most 200 students at a time.",
    });

    const results: StudentBulkUpdateResult = { updated: 0, skipped: 0, errors: [] };
    const rows = await runCsvRows(args.rows, {
      duplicateError: (uniqueId) => `duplicate student ID '${uniqueId}' in this CSV`,
      processRow: (row): Promise<StudentBulkUpdateRowResult> =>
        ctx.runMutation(internal.users.admin.updateStudentRow, { row }),
    });
    for (const { rowNumber, outcome } of rows) {
      if (outcome.kind === "updated") {
        results.updated += 1;
      } else {
        results.skipped += 1;
        if (outcome.error) results.errors.push(`Row ${rowNumber}: ${outcome.error}`);
      }
    }

    await recordAuditBestEffort("student bulk update", () =>
      ctx.runMutation(internal.users.admin.logStudentBulkUpdateAudit, {
        actorId,
        updated: results.updated,
        skipped: results.skipped,
      }),
    );
    return results;
  },
});

export const requireAdministratorImportActor = internalQuery({
  args: {},
  returns: v.id("users"),
  handler: async (ctx): Promise<Id<"users">> => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, SUPER_ADMIN_ROLES);
    return actor._id;
  },
});

export const importAdministratorRow = internalMutation({
  args: {
    row: administratorImportRowValidator,
  },
  returns: userImportRowResultValidator,
  handler: async (ctx, args): Promise<UserImportRowResult> => {
    const uniqueId = normalizeUniqueId(args.row.uniqueId);
    const firstName = args.row.firstName.trim();
    const lastName = args.row.lastName.trim();
    const email = args.row.email.trim();

    const skip = (error?: string): UserImportRowResult => ({
      kind: "skipped",
      ...(error === undefined ? {} : { error }),
    });

    if (!uniqueId || !firstName || !lastName || !email) {
      return skip("missing first name, last name, administrator ID, or email");
    }
    if (uniqueId.length < 3) {
      return skip(
        `Administrator ID '${uniqueId}' is too short. It must be at least 3 characters.`,
      );
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_uniqueId", (q) => q.eq("uniqueId", uniqueId))
      .unique();
    if (existing) return skip();

    const temporaryPassword = generateTemporaryPassword();
    await createLinkedUser(ctx, {
      uniqueId,
      firstName,
      lastName,
      email,
      password: temporaryPassword,
      roles: ["ADMIN"],
    });

    return {
      kind: "created",
      credential: {
        firstName,
        lastName,
        uniqueId,
        email,
        temporaryPassword,
      },
    };
  },
});

export const logAdministratorImportAudit = internalMutation({
  args: {
    actorId: v.id("users"),
    created: v.number(),
    skipped: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    await logAuditEvent(ctx, {
      actorId: args.actorId,
      action: "ADMINISTRATOR_CSV_IMPORT",
      meta: {
        created: args.created,
        skipped: args.skipped,
        generatedPasswords: true,
      },
    });
    return null;
  },
});

export const importAdministrators = action({
  args: {
    rows: v.array(administratorImportRowValidator),
  },
  returns: userImportResultValidator,
  handler: async (ctx, args): Promise<UserImportResult> => {
    const actorId: Id<"users"> = await ctx.runQuery(
      internal.users.admin.requireAdministratorImportActor,
      {},
    );
    assertCsvRowCount(args.rows.length, {
      none: "Import at least one administrator.",
      tooMany: "Import at most 200 administrators at a time.",
    });

    const results: UserImportResult = {
      created: 0,
      skipped: 0,
      errors: [],
      generatedCredentials: [],
    };
    const rows = await runCsvRows(args.rows, {
      duplicateError: (uniqueId) => `Duplicate administrator ID '${uniqueId}' in this CSV.`,
      processRow: (row): Promise<UserImportRowResult> =>
        ctx.runMutation(internal.users.admin.importAdministratorRow, { row }),
    });
    for (const { rowNumber, outcome } of rows) foldImportRow(results, rowNumber, outcome);

    await recordAuditBestEffort("administrator import", () =>
      ctx.runMutation(internal.users.admin.logAdministratorImportAudit, {
        actorId,
        created: results.created,
        skipped: results.skipped,
      }),
    );

    return results;
  },
});

const exportSnapshotValidator = v.object({ through: v.number(), viewerId: v.id("users") });

export const exportStudentsPage = query({
  args: {
    paginationOpts: v.object({ cursor: v.union(v.string(), v.null()), numItems: v.number() }),
    snapshot: v.optional(exportSnapshotValidator),
  },
  returns: paginationResultValidator(studentExportRowValidator).extend({
    snapshot: exportSnapshotValidator,
  }),
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, SUPER_ADMIN_ROLES);
    const { cursor } = args.paginationOpts;
    if (cursor !== null && (!args.snapshot || args.snapshot.viewerId !== actor._id)) {
      throw new ConvexError("The roster export session changed. Start the export again.");
    }

    // Creation order is immutable. Later pages can observe committed edits or
    // deletions to that initial population, but new accounts can't enter it.
    const snapshot = cursor !== null && args.snapshot ? args.snapshot : {
      through: (await ctx.db.query("users").withIndex("by_creation_time").order("desc").first())?._creationTime ?? 0,
      viewerId: actor._id,
    };
    const page = await ctx.db.query("users")
      .withIndex("by_creation_time", (q) => q.lte("_creationTime", snapshot.through))
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(args.paginationOpts.numItems, 250)),
      });
    return { ...page, snapshot, page: page.page.filter((user) => user.isStudent).map(studentExportRow) };
  },
});

function studentExportRow(student: Doc<"users">) {
  return {
    firstName: student.firstName,
    lastName: student.lastName,
    uniqueId: student.uniqueId,
    email: student.email ?? buildStudentEmail(student.uniqueId),
    gradeLevel: student.gradeLevel ?? null,
    major: student.major ?? null,
    minor: student.minor ?? null,
  };
}

// Older mobile builds still expect an array. Fail explicitly at their
// transport ceiling so those builds cannot unknowingly share a partial file.
export const exportStudents = query({
  args: {},
  returns: v.array(studentExportRowValidator),
  handler: async (ctx) => {
    if (!await viewerWithRoles(ctx, SUPER_ADMIN_ROLES)) return [];
    const students = await ctx.db.query("users")
      .withIndex("by_isStudent_and_lastName_and_firstName", (q) => q.eq("isStudent", true))
      .take(5001);
    if (students.length > 5000) {
      throw new ConvexError("This roster requires paged export. Use the current app to export it.");
    }
    return students.map(studentExportRow);
  },
});

export const setFeedbackReviewer = mutation({
  args: {
    userId: v.id("users"),
    enabled: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, SUPER_ADMIN_ROLES);

    const target = await ctx.db.get(args.userId);
    if (!target) throw new ConvexError("User not found.");
    if (!isStudent(target)) {
      throw new ConvexError("Feedback review access is reserved for student developers.");
    }

    await ctx.db.patch(target._id, {
      canReviewFeedback: args.enabled,
      updatedAt: Date.now(),
    });
    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "USER_FEEDBACK_REVIEW_ACCESS_UPDATED",
      entityId: target._id,
      meta: { enabled: args.enabled },
    });

    return null;
  },
});

/**
 * Grants or revokes the developer designation (wrench badge). Only a
 * SUPER_ADMIN may change it; the flag is never accepted from any self-service
 * mutation, so regular users cannot set it on themselves.
 */
export const setDeveloper = mutation({
  args: {
    userId: v.id("users"),
    enabled: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, SUPER_ADMIN_ROLES);

    const target = await ctx.db.get(args.userId);
    if (!target) throw new ConvexError("User not found.");
    if (target.isDeveloper === true && args.enabled) return null;
    if (!target.isDeveloper && !args.enabled) return null;

    await ctx.db.patch(target._id, {
      isDeveloper: args.enabled,
      updatedAt: Date.now(),
    });
    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "USER_DEVELOPER_STATUS_UPDATED",
      entityId: target._id,
      meta: { enabled: args.enabled },
    });

    return null;
  },
});

export const activate = mutation({
  args: {
    userId: v.id("users"),
  },
  returns: adminUserProfileValidator,
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, ADMIN_ROLES);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    assertCanActOn(actor, target);

    if (!target.authUserId) {
      throw new ConvexError("User is not linked to an auth account.");
    }

    const { auth, headers } = await authComponent.getAuth(createAuth, ctx);
    await auth.api.unbanUser({
      body: { userId: target.authUserId },
      headers,
    });

    await ctx.db.patch(target._id, {
      isActive: true,
      updatedAt: Date.now(),
    });

    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "user.activated",
      entityId: target._id,
    });

    const updated = await ctx.db.get(target._id);
    if (!updated) {
      throw new ConvexError("User not found.");
    }
    return toAdminUserProfile(updated);
  },
});

export const deactivate = mutation({
  args: {
    userId: v.id("users"),
  },
  returns: adminUserProfileValidator,
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, ADMIN_ROLES);

    if (actor._id === args.userId) {
      throw new ConvexError("You cannot deactivate your own account.");
    }

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    assertCanActOn(actor, target);

    if (!target.authUserId) {
      throw new ConvexError("User is not linked to an auth account.");
    }

    const { auth, headers } = await authComponent.getAuth(createAuth, ctx);
    await auth.api.banUser({
      body: {
        userId: target.authUserId,
        banReason: "Account deactivated in Innovation Academy",
      },
      headers,
    });
    await revokeBetterAuthSessions(ctx, target.authUserId);

    await ctx.db.patch(target._id, {
      isActive: false,
      updatedAt: Date.now(),
    });
    // A deactivated sponsor can no longer approve club events.
    await settleSponsorApprovals(ctx, target._id);

    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "user.deactivated",
      entityId: target._id,
    });

    const updated = await ctx.db.get(target._id);
    if (!updated) {
      throw new ConvexError("User not found.");
    }
    return toAdminUserProfile(updated);
  },
});

export const deleteUsers = mutation({
  args: {
    userIds: v.array(v.id("users")),
  },
  returns: v.object({
    deleted: v.number(),
  }),
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, SUPER_ADMIN_ROLES);

    const userIds = Array.from(new Set(args.userIds));
    if (userIds.length === 0) {
      throw new ConvexError("Select at least one user to delete.");
    }
    if (userIds.length > MAX_BULK_USER_DELETION_SIZE) {
      throw new ConvexError(
        `Delete at most ${MAX_BULK_USER_DELETION_SIZE} users at a time.`,
      );
    }
    if (userIds.includes(actor._id)) {
      throw new ConvexError("You cannot delete your own account.");
    }

    const targets = await Promise.all(userIds.map((userId) => ctx.db.get(userId)));
    if (targets.some((target) => !target)) {
      throw new ConvexError("One or more selected users no longer exist.");
    }

    for (const target of targets) {
      if (!target) continue;
      assertCanActOn(actor, target);

      if (target.authUserId) {
        const maintenanceSecret = process.env.BETTER_AUTH_MAINTENANCE_SECRET;
        if (!maintenanceSecret) throw new ConvexError("Auth maintenance is not configured.");
        await ctx.runMutation(components.betterAuth.dev.deleteUserData, {
          userId: target.authUserId,
          maintenanceSecret,
        });
      }
      if (target.avatarStorageId) {
        await ctx.storage.delete(target.avatarStorageId);
      }
      if (target.customBackgroundStorageId) {
        await ctx.storage.delete(target.customBackgroundStorageId);
      }

      const onboarding = await ctx.db.query('onboardingStates')
        .withIndex('by_userId', q => q.eq('userId', target._id)).unique();
      if (onboarding) await ctx.db.delete(onboarding._id);
      if (target.rosterSearchId) await ctx.db.delete(target.rosterSearchId);
      await removeSafetyRecords(ctx, target._id);
      await ctx.db.delete(target._id);
      await incrementUserCounts(ctx, target, -1);
      await settleSponsorApprovals(ctx, target._id);
    }

    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "user.bulk_deleted",
      entityId: "bulk",
      meta: {
        count: targets.length,
        userIds: targets.map((target) => target!._id),
      },
    });

    return { deleted: targets.length };
  },
});

const MAX_STUDENT_ADMINS = 5;

async function saveRoles(
  ctx: MutationCtx,
  actor: Doc<"users">,
  target: Doc<"users">,
  nextRoles: AppRole[],
) {
  if (nextRoles.length === 0) {
    throw new ConvexError("User must have at least one role.");
  }
  if (isPrivilegedAccount(nextRoles) && !isSuperAdmin(actor)) {
    throw new ConvexError("Only super admins can assign admin roles.");
  }
  if (isSuperAdmin(nextRoles) && !isSuperAdmin(target)) {
    throw new ConvexError("Super-admin promotion requires an out-of-band process.");
  }
  if (sameRoles(nextRoles, target.roles)) return toAdminUserProfile(target);

  if (nextRoles.includes("STUDENT_ADMIN") && !target.roles.includes("STUDENT_ADMIN")) {
    const currentStudentAdmins = await ctx.db
      .query("users")
      .withIndex("by_isStudentAdmin_and_lastName_and_firstName", (q) =>
        q.eq("isStudentAdmin", true),
      )
      .take(MAX_STUDENT_ADMINS);
    if (currentStudentAdmins.length >= MAX_STUDENT_ADMINS) {
      throw new ConvexError(
        `Maximum of ${MAX_STUDENT_ADMINS} students can have the Student Admin role.`,
      );
    }
  }

  await applyRoleChange(ctx, actor, target, nextRoles);
  const updated = await ctx.db.get(target._id);
  if (!updated) throw new ConvexError("User not found.");
  return toAdminUserProfile(updated);
}

export const assignRoles = mutation({
  args: {
    userId: v.id("users"),
    roles: v.array(appRoleValidator),
    expectedRoles: v.array(appRoleValidator),
  },
  returns: adminUserProfileValidator,
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, ADMIN_ROLES);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    assertCanActOn(actor, target);

    if (!sameRoles(target.roles, args.expectedRoles)) {
      throw new ConvexError("Roles changed while you were editing. Review the current roles and try again.");
    }
    return saveRoles(ctx, actor, target, [...new Set(args.roles)]);
  },
});

export const changeRole = mutation({
  args: {
    userId: v.id("users"),
    role: appRoleValidator,
    enabled: v.boolean(),
  },
  returns: adminUserProfileValidator,
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, ADMIN_ROLES);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new ConvexError("User not found.");
    assertCanActOn(actor, target);
    const roles = new Set(target.roles);
    if (args.enabled) roles.add(args.role);
    else roles.delete(args.role);
    return saveRoles(ctx, actor, target, [...roles]);
  },
});

export const resetPassword = mutation({
  args: {
    userId: v.id("users"),
  },
  returns: v.object({
    temporaryPassword: v.string(),
  }),
  handler: async (ctx, args) => {
    const actor = await getCurrentAppUser(ctx);
    requireAnyRole(actor, STAFF_ROLES);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    assertCanResetPassword(actor, target);

    if (!target.authUserId) {
      throw new ConvexError("User is not linked to an auth account.");
    }

    const temporaryPassword = generateTemporaryPassword();
    await setBetterAuthPassword(ctx, target.authUserId, temporaryPassword);
    await revokeBetterAuthSessions(ctx, target.authUserId);

    await ctx.db.patch(target._id, {
      mustResetPassword: true,
      updatedAt: Date.now(),
    });

    await logAuditEvent(ctx, {
      actorId: actor._id,
      action: "user.password_reset",
      entityId: target._id,
    });

    return { temporaryPassword };
  },
});

export const reconcileBetterAuthRoles = internalMutation({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.object({
    repaired: v.number(),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("users").paginate({
      numItems: 25,
      cursor: args.cursor ?? null,
    });

    let repaired = 0;
    for (const user of page.page) {
      if (!user.authUserId) continue;
      await ctx.runMutation(components.betterAuth.adapter.updateOne, {
        input: {
          model: "user",
          where: [{ field: "_id", value: user.authUserId }],
          update: { role: betterAuthRoleForAppRoles(user.roles) },
        },
      });
      repaired += 1;
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.users.admin.reconcileBetterAuthRoles,
        { cursor: page.continueCursor },
      );
    }

    return {
      repaired,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const rotateAllCredentialAccountsBatch = internalMutation({
  args: {
    acknowledgeBulkSignOut: v.literal(true),
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.object({
    credentials: v.array(
      v.object({
        userId: v.id("users"),
        uniqueId: v.string(),
        temporaryPassword: v.string(),
      }),
    ),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("users").paginate({
      numItems: 10,
      cursor: args.cursor ?? null,
    });
    const credentials = [];

    for (const user of page.page) {
      if (!user.authUserId) continue;
      const credentialAccount = await ctx.runQuery(
        components.betterAuth.adapter.findOne,
        {
          model: "account",
          where: [
            { field: "userId", value: user.authUserId },
            { field: "providerId", value: "credential" },
          ],
        },
      );
      if (!credentialAccount) continue;

      const temporaryPassword = generateTemporaryPassword();
      await setBetterAuthPassword(ctx, user.authUserId, temporaryPassword);
      await revokeBetterAuthSessions(ctx, user.authUserId);
      await ctx.db.patch(user._id, {
        mustResetPassword: true,
        updatedAt: Date.now(),
      });
      await logAuditEvent(ctx, { actorId: "system",
        action: "user.legacy_credential_rotated",
        entityId: user._id,
      });
      credentials.push({
        userId: user._id,
        uniqueId: user.uniqueId,
        temporaryPassword,
      });
    }

    return {
      credentials,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const rebuildPrivateUserSearchIndex = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.object({ updated: v.number(), isDone: v.boolean(), continueCursor: v.string() }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("users").paginate({ numItems: 100, cursor: args.cursor ?? null });
    for (const user of page.page) {
      await writeUserNames(ctx, user, {});
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.users.admin.rebuildPrivateUserSearchIndex, { cursor: page.continueCursor });
    return { updated: page.page.length, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});
