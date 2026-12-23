import { isStudent } from "../../../shared/roles";
import { schoolDateKey } from "../../../shared/school-time";
import { logAuditEvent } from "../audit/_lib";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { getCurrentAppUser, getMaybeCurrentAppUser } from "../../lib/currentUser";
import { canAssignFlexStudents } from "./permissions";

function isActiveStudent(user: { isActive: boolean; isStudent: boolean; roles: string[] }) {
  return user.isActive && (user.isStudent || isStudent(user));
}

export const getMyRegistrations = query({
  args: {},
  handler: async (ctx) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return [];
    const registrations = await ctx.db
      .query("flexRegistrations")
      .withIndex("by_studentId", (q) => q.eq("studentId", user._id))
      .collect();

    return Promise.all(
      registrations.map(async (registration) => {
        const workshop = await ctx.db.get(registration.workshopId);
        if (!workshop) {
          return { ...registration, workshop: null };
        }

        const links = await ctx.db
          .query("flexWorkshopSessions")
          .withIndex("by_workshopId_and_sessionId", (q) =>
            q.eq("workshopId", workshop._id),
          )
          .collect();

        const sessions = await Promise.all(
          links.map(async (link) => {
            const session = await ctx.db.get(link.sessionId);
            if (!session) return null;
            const flexFriday = await ctx.db.get(session.flexFridayId);
            return {
              session: {
                ...session,
                flexFriday,
              },
            };
          }),
        );

        return {
          ...registration,
          workshop: {
            ...workshop,
            sessions: sessions.filter((s): s is NonNullable<typeof s> => s !== null),
          },
        };
      }),
    );
  },
});

export const getMyAssignments = query({
  args: {},
  handler: async (ctx) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return [];
    const assignments = await ctx.db
      .query("flexAssignments")
      .withIndex("by_studentId", (q) => q.eq("studentId", user._id))
      .collect();

    return Promise.all(
      assignments.map(async (assignment) => {
        const workshop = await ctx.db.get(assignment.workshopId);
        if (!workshop) {
          return { ...assignment, workshop: null };
        }

        const links = await ctx.db
          .query("flexWorkshopSessions")
          .withIndex("by_workshopId_and_sessionId", (q) =>
            q.eq("workshopId", workshop._id),
          )
          .collect();

        const sessions = await Promise.all(
          links.map(async (link) => {
            const session = await ctx.db.get(link.sessionId);
            if (!session) return null;
            const flexFriday = await ctx.db.get(session.flexFridayId);
            return {
              session: {
                ...session,
                flexFriday,
              },
            };
          }),
        );

        return {
          ...assignment,
          workshop: {
            ...workshop,
            sessions: sessions.filter((s): s is NonNullable<typeof s> => s !== null),
          },
        };
      }),
    );
  },
});

export const register = mutation({
  args: {
    workshopId: v.id("flexWorkshops"),
  },
  returns: v.id("flexRegistrations"),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);

    if (!isStudent(user)) {
      throw new ConvexError("Only students can register for workshops");
    }

    const workshop = await ctx.db.get(args.workshopId);
    if (!workshop) throw new ConvexError("Workshop not found");

    const existingRegistration = await ctx.db
      .query("flexRegistrations")
      .withIndex("by_workshopId_and_studentId", (q) =>
        q.eq("workshopId", args.workshopId).eq("studentId", user._id),
      )
      .first();

    if (existingRegistration) {
      throw new ConvexError("Already registered for this workshop");
    }

    const workshopLinks = await ctx.db
      .query("flexWorkshopSessions")
      .withIndex("by_workshopId_and_sessionId", (q) => q.eq("workshopId", args.workshopId))
      .collect();
    const sessionIds = workshopLinks.map((l) => l.sessionId);
    if (sessionIds.length === 0) {
      throw new ConvexError("Workshop is not attached to any sessions");
    }

    const sessions = await Promise.all(sessionIds.map((id) => ctx.db.get(id)));
    if (sessions.some((session) => session?.sessionType === "TEACHER_ASSIGNED")) {
      throw new ConvexError("Teachers choose who is in this workshop");
    }
    // A workshop's sessions all belong to one Friday.
    const flexFridayId = sessions.find((session) => session !== null)?.flexFridayId;
    const friday = flexFridayId ? await ctx.db.get(flexFridayId) : null;
    if (!friday) throw new ConvexError("Workshop not found");
    if (schoolDateKey(friday.date) < schoolDateKey()) {
      throw new ConvexError("This Flex Friday is over");
    }

    const myRegs = await ctx.db
      .query("flexRegistrations")
      .withIndex("by_studentId", (q) => q.eq("studentId", user._id))
      .collect();
    const myAssignments = await ctx.db
      .query("flexAssignments")
      .withIndex("by_studentId", (q) => q.eq("studentId", user._id))
      .collect();

    for (const row of [...myRegs, ...myAssignments]) {
      const otherLinks = await ctx.db
        .query("flexWorkshopSessions")
        .withIndex("by_workshopId_and_sessionId", (q) => q.eq("workshopId", row.workshopId))
        .collect();
      if (otherLinks.some((l) => sessionIds.includes(l.sessionId))) {
        throw new ConvexError("Already registered for a workshop in one of these sessions");
      }
    }

    if (workshop.capacity !== undefined) {
      if (workshop.capacity < 1) {
        throw new ConvexError("Workshop is at full capacity");
      }
      const capacityCheckLimit = workshop.capacity + 1;
      const currentRegistrations = await ctx.db
        .query("flexRegistrations")
        .withIndex("by_workshopId_and_studentId", (q) => q.eq("workshopId", args.workshopId))
        .take(capacityCheckLimit);
      const currentAssignments = await ctx.db
        .query("flexAssignments")
        .withIndex("by_workshopId_and_studentId", (q) => q.eq("workshopId", args.workshopId))
        .take(capacityCheckLimit);

      if (
        currentRegistrations.length + currentAssignments.length >=
        workshop.capacity
      ) {
        throw new ConvexError("Workshop is at full capacity");
      }
    }

    const registrationId = await ctx.db.insert("flexRegistrations", {
      workshopId: args.workshopId,
      studentId: user._id,
      createdAt: Date.now(),
    });

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "FLEX_WORKSHOP_REGISTERED",
      entityId: registrationId,
      workshopId: workshop._id,
      meta: { workshopTitle: workshop.title },
    });

    return registrationId;
  },
});

export const unregister = mutation({
  args: { workshopId: v.id("flexWorkshops") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);

    const registration = await ctx.db
      .query("flexRegistrations")
      .withIndex("by_workshopId_and_studentId", (q) =>
        q.eq("workshopId", args.workshopId).eq("studentId", user._id),
      )
      .first();

    if (!registration) throw new ConvexError("Registration not found");

    const workshop = await ctx.db.get(registration.workshopId);
    await ctx.db.delete(registration._id);

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "FLEX_REGISTRATION_REMOVED",
      entityId: registration._id,
      workshopId: registration.workshopId,
      meta: workshop ? { workshopTitle: workshop.title } : undefined,
    });
    return null;
  },
});

export const assign = mutation({
  args: {
    workshopId: v.id("flexWorkshops"),
    studentId: v.id("users"),
  },
  returns: v.id("flexAssignments"),
  handler: async (ctx, args) => {
    const user = await getCurrentAppUser(ctx);

    if (!canAssignFlexStudents(user.roles)) {
      throw new ConvexError("Unauthorized to assign students");
    }

    const workshop = await ctx.db.get(args.workshopId);
    if (!workshop) throw new ConvexError("Workshop not found");

    const student = await ctx.db.get(args.studentId);
    if (!student || !isActiveStudent(student)) {
      throw new ConvexError("Student not found");
    }

    const workshopLinks = await ctx.db
      .query("flexWorkshopSessions")
      .withIndex("by_workshopId_and_sessionId", (q) => q.eq("workshopId", args.workshopId))
      .collect();
    const sessionIds = workshopLinks.map((link) => link.sessionId);
    if (sessionIds.length === 0) {
      throw new ConvexError("Workshop is not attached to any sessions");
    }

    const existingRegistration = await ctx.db
      .query("flexRegistrations")
      .withIndex("by_workshopId_and_studentId", (q) =>
        q.eq("workshopId", args.workshopId).eq("studentId", args.studentId),
      )
      .first();

    if (existingRegistration) {
      throw new ConvexError("Student is already registered for this workshop");
    }

    const existingAssignment = await ctx.db
      .query("flexAssignments")
      .withIndex("by_workshopId_and_studentId", (q) =>
        q.eq("workshopId", args.workshopId).eq("studentId", args.studentId),
      )
      .first();

    if (existingAssignment) {
      throw new ConvexError("Student is already assigned to this workshop");
    }

    const [studentRegistrations, studentAssignments] = await Promise.all([
      ctx.db
        .query("flexRegistrations")
        .withIndex("by_studentId", (q) => q.eq("studentId", args.studentId))
        .collect(),
      ctx.db
        .query("flexAssignments")
        .withIndex("by_studentId", (q) => q.eq("studentId", args.studentId))
        .collect(),
    ]);

    for (const row of [...studentRegistrations, ...studentAssignments]) {
      if (row.workshopId === args.workshopId) continue;
      const otherLinks = await ctx.db
        .query("flexWorkshopSessions")
        .withIndex("by_workshopId_and_sessionId", (q) => q.eq("workshopId", row.workshopId))
        .collect();
      if (otherLinks.some((link) => sessionIds.includes(link.sessionId))) {
        throw new ConvexError("Student already has a workshop in one of these sessions");
      }
    }

    if (workshop.capacity !== undefined) {
      const currentRegistrations = await ctx.db
        .query("flexRegistrations")
        .withIndex("by_workshopId_and_studentId", (q) => q.eq("workshopId", args.workshopId))
        .collect();
      const currentAssignments = await ctx.db
        .query("flexAssignments")
        .withIndex("by_workshopId_and_studentId", (q) => q.eq("workshopId", args.workshopId))
        .collect();

      if (
        currentRegistrations.length + currentAssignments.length >=
        workshop.capacity
      ) {
        throw new ConvexError("Workshop is at full capacity");
      }
    }

    const assignmentId = await ctx.db.insert("flexAssignments", {
      workshopId: args.workshopId,
      studentId: args.studentId,
      assignedBy: user._id,
      createdAt: Date.now(),
    });

    await logAuditEvent(ctx, {
      actorId: user._id,
      action: "FLEX_WORKSHOP_ASSIGNED",
      entityId: assignmentId,
      workshopId: workshop._id,
      meta: { workshopTitle: workshop.title, studentId: student._id },
    });

    return assignmentId;
  },
});
