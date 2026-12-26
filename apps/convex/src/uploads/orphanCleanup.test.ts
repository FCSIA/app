/// <reference types="vite/client" />

import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { internal } from "../_generated/api";
import schema from "../schema";

const modules = import.meta.glob("/src/**/*.*s");

afterEach(() => {
  vi.useRealTimers();
});

describe("orphanCleanup.sweep", () => {
  test("preserves submitted and staged volunteer proof images past the grace window while deleting orphans", async () => {
    vi.useFakeTimers();
    const start = Date.UTC(2026, 11, 1, 12, 0, 0);
    vi.setSystemTime(start);

    const t = convexTest(schema, modules);
    const { submittedProofId, stagedProofId, orphanId } = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {
        uniqueId: "student-1",
        firstName: "Alex",
        lastName: "Student",
        roles: ["STUDENT"],
        isStudent: true,
        isTeacherStaff: false,
        isStudentAdmin: false,
        isOtherRole: false,
        isActive: true,
        mustResetPassword: false,
        dashboardLayout: [],
        searchText: "Alex Student",
        createdAt: start,
        updatedAt: start,
      });
      const clubId = await ctx.db.insert("clubs", {
        name: "Robotics",
        joinPolicy: "OPEN",
        isActive: true,
        volunteerTrackingEnabled: true,
        createdAt: start,
        updatedAt: start,
      });

      const submittedProofId = await ctx.storage.store(new Blob(["submitted"], { type: "image/png" }));
      const stagedProofId = await ctx.storage.store(new Blob(["staged"], { type: "image/png" }));
      const orphanId = await ctx.storage.store(new Blob(["orphan"], { type: "image/png" }));

      await ctx.db.insert("clubVolunteerLogs", {
        clubId,
        userId,
        activity: "Build day",
        serviceDate: "2026-12-01",
        minutes: 60,
        proofStorageId: submittedProofId,
        status: "PENDING",
        submittedAt: start,
      });

      await ctx.db.insert("volunteerProofUploads", {
        uploaderId: userId,
        storageId: stagedProofId,
        mimeType: "image/png",
        size: 6,
        createdAt: start,
      });

      return { submittedProofId, stagedProofId, orphanId };
    });

    vi.setSystemTime(start + 25 * 60 * 60 * 1000);
    await t.mutation(internal.uploads.orphanCleanup.sweep, {});

    const stored = await t.run(async (ctx) => ({
      submitted: await ctx.db.system.get("_storage", submittedProofId),
      staged: await ctx.db.system.get("_storage", stagedProofId),
      orphan: await ctx.db.system.get("_storage", orphanId),
    }));

    expect(stored.submitted).not.toBeNull();
    expect(stored.staged).not.toBeNull();
    expect(stored.orphan).toBeNull();
  });
});
