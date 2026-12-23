/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { FunctionReturnType } from "convex/server";
import { expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";
import { insertUser } from "../../test/fixtures";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");
const reports = api.moderation.reports;
const firstPage = { cursor: null, numItems: 20 };

async function fixture() {
  const t = convexTest(schema, modules);
  const [reviewer, student] = await t.run(async (ctx) => [
    await insertUser(ctx, { uniqueId: "reviewer", roles: ["SUPER_ADMIN"] }),
    await insertUser(ctx, { uniqueId: "student" }),
  ]);
  return { t, reviewer, student, admin: t.withIdentity({ subject: reviewer }) };
}

test("backfilling mixed legacy reports twice preserves queue membership and response search", async () => {
  const { t, admin, student, reviewer } = await fixture();
  const ids = await t.run(async (ctx) => {
    const report = { submitterId: student, createdAt: 1, contentId: "id", status: "PENDING" as const,
      reason: "Review", isEscalated: false };
    const feedback = await ctx.db.insert("moderationReports", { ...report, contentType: "GENERAL" });
    const moderation = await ctx.db.insert("moderationReports", { ...report, contentType: "ANNOUNCEMENT" });
    await ctx.db.insert("feedbackReportResponses", {
      reportId: feedback, authorId: reviewer, body: "Follow-up", createdAt: 2,
    });
    return { feedback, moderation };
  });
  const checkQueues = async () => {
    const results = await admin.query(reports.listFeedbackPage, { paginationOpts: firstPage, search: "follow-up" });
    expect(results.page.map(row => row._id)).toEqual([ids.feedback]);
    expect((await admin.query(reports.listPage, { paginationOpts: firstPage })).page.map(row => row._id))
      .toEqual([ids.moderation]);
  };
  await checkQueues();
  for (let run = 0; run < 2; run++) {
    await t.mutation(internal.moderation.reports.backfillReportQueues, {
      oneBatchOnly: true, cursor: null, dryRun: false,
    });
    await checkQueues();
    await t.run(async (ctx) => {
      expect(await ctx.db.get(ids.feedback)).toMatchObject({ queue: "FEEDBACK", responseCount: 1, imageCount: 0 });
      expect(await ctx.db.get(ids.moderation)).toMatchObject({ queue: "MODERATION" });
    });
  }
});

test.each(["GENERAL", "ANNOUNCEMENT"])("a legacy %s report survives 205 newer reports in the other queue", async (contentType) => {
  const { t, admin, student } = await fixture();
  const target = await t.run(async (ctx) => {
    const write = (kind: string, createdAt: number) => ctx.db.insert("moderationReports", {
      contentType: kind, contentId: "item", createdAt, submitterId: student,
      status: "PENDING", reason: "Synthetic", isEscalated: false,
    });
    const report = await write(contentType, 0);
    for (let index = 1; index <= 205; index++) {
      await write(contentType === "GENERAL" ? "ANNOUNCEMENT" : "GENERAL", index);
    }
    return report;
  });
  const query = contentType === "GENERAL" ? reports.listFeedbackPage : reports.listPage;
  expect((await admin.query(query, { paginationOpts: firstPage, status: "PENDING" })).page.map((report) => report._id)).toEqual([target]);
  const anonymous = await t.query(query, { paginationOpts: firstPage });
  expect(anonymous).toMatchObject({ isDone: true, page: [] });
});

test("feedback keeps response text searchable beyond 200 without returning response history on the list", async () => {
  const { t, admin, student, reviewer } = await fixture();
  const target = await t.run(async (ctx) => {
    const write = (createdAt: number) => ctx.db.insert("moderationReports", {
      queue: "FEEDBACK", contentType: "GENERAL", contentId: "item", createdAt, submitterId: student,
      status: "PENDING", reason: "Synthetic feedback", isEscalated: false,
    });
    const reportId = await write(0);
    for (let index = 1; index <= 205; index++) await write(index);
    await ctx.db.insert("feedbackReportResponses", {
      reportId, authorId: reviewer, body: "Xylophone notes", createdAt: 1,
    });
    return reportId;
  });
  let cursor: string | null = null;
  const ids: Id<"moderationReports">[] = [];
  let batch = 0;
  for (; batch < 10; batch++) {
    const result: FunctionReturnType<typeof reports.listFeedbackPage> = await admin.query(reports.listFeedbackPage, {
      paginationOpts: { ...firstPage, cursor },
      search: "xylophone",
      status: "PENDING",
    });
    for (const report of result.page) {
      expect(report).not.toHaveProperty("responses");
      expect(report).not.toHaveProperty("images");
      ids.push(report._id);
    }
    if (result.isDone) break;
    cursor = result.continueCursor;
  }
  expect(batch).toBeGreaterThan(0);
  expect(ids).toEqual([target]);
  const detail = await admin.query(reports.getFeedback, { reportId: target });
  expect(detail?.responses[0]?.body).toBe("Xylophone notes");
  expect(await admin.query(reports.getReport, { reportId: target })).toBeNull();
});

test("an older moderation decision is refused even after the report leaves its original queue view", async () => {
  const { t, admin, student } = await fixture();
  const reportId = await t.run((ctx) => ctx.db.insert("moderationReports", {
    queue: "MODERATION", contentType: "ANNOUNCEMENT", contentId: "item", createdAt: 1,
    submitterId: student, status: "PENDING", reason: "Synthetic", isEscalated: false,
  }));
  await admin.mutation(reports.update, { reportId, status: "RESOLVED", expectedStatus: "PENDING", reviewNote: "First review" });
  await expect(admin.mutation(reports.update, {
    reportId, status: "DISMISSED", expectedStatus: "PENDING", reviewNote: "Stale review",
  })).rejects.toThrow(/updated by someone else/);
  expect(await admin.query(reports.getReport, { reportId })).toMatchObject({ status: "RESOLVED", reviewNote: "First review" });
  expect(await admin.query(reports.pendingCount, {})).toBe(0);
});

test("staff who decide on reports see the reported message, and nobody else does", async () => {
  const { t, admin, student } = await fixture();
  const { reportId, messageId, teacher } = await t.run(async (ctx) => {
    const teacher = await insertUser(ctx, { uniqueId: "teacher", roles: ["TEACHER"] });
    const clubId = await ctx.db.insert("clubs", {
      name: "Robotics", joinPolicy: "REQUEST", isActive: true, createdAt: 1, updatedAt: 1,
    });
    const channelId = await ctx.db.insert("clubChannels", {
      clubId, name: "officers", visibility: "PRIVATE", createdById: student, createdAt: 1, updatedAt: 1,
    });
    const messageId = await ctx.db.insert("clubChannelMessages", {
      channelId, authorId: student, body: "The reported words", isPinned: false, createdAt: 1, updatedAt: 1,
    });
    const reportId = await ctx.db.insert("moderationReports", {
      queue: "MODERATION", contentType: "CLUB_CHANNEL_MESSAGE", contentId: messageId, clubId, createdAt: 1,
      submitterId: student, reportedUserId: student, status: "PENDING", reason: "Rude", isEscalated: false,
    });
    return { reportId, messageId, teacher };
  });
  expect(await admin.query(reports.getReportedContent, { reportId })).toMatchObject({
    text: "The reported words", place: "#officers in Robotics", isDeleted: false, deletableMessageId: messageId,
  });
  for (const viewer of [t, t.withIdentity({ subject: student }), t.withIdentity({ subject: teacher })]) {
    expect(await viewer.query(reports.getReportedContent, { reportId })).toBeNull();
  }
  await t.run((ctx) => ctx.db.patch(messageId, { deletedAt: 2 }));
  expect(await admin.query(reports.getReportedContent, { reportId })).toMatchObject({
    text: "", isDeleted: true, deletableMessageId: null,
  });
});
