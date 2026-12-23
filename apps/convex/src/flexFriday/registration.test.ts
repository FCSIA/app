/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { insertUser } from "../../test/fixtures";
import { api } from "../_generated/api";
import schema from "../schema";

vi.mock("../../lib/currentUser", async (original) =>
  (await import("../../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");
const { registration, workshops, attendance } = api.flexFriday;
const DAY = 86_400_000;

async function setup({ daysAway = 7, sessionType = "STUDENT_CHOICE" as "STUDENT_CHOICE" | "TEACHER_ASSIGNED" } = {}) {
  const t = convexTest(schema, modules);
  const rows = await t.run(async (ctx) => {
    const teacher = await insertUser(ctx, { uniqueId: "teacher", roles: ["TEACHER"] });
    const alex = await insertUser(ctx, { uniqueId: "alex" });
    const casey = await insertUser(ctx, { uniqueId: "casey" });
    const flexFridayId = await ctx.db.insert("flexFridays", {
      date: Date.now() + daysAway * DAY, type: "ALL_STUDENT", isSchoolDay: true, createdAt: 1,
    });
    const sessionId = await ctx.db.insert("flexSessions", {
      flexFridayId, title: "Morning", startTime: "09:00", endTime: "10:00",
      sessionType, createdAt: 1, updatedAt: 1,
    });
    return { teacher, alex, casey, flexFridayId, sessionId };
  });
  const as = (subject: string) => t.withIdentity({ subject });
  const teacher = as(rows.teacher);
  const addWorkshop = (title: string, capacity?: number) =>
    teacher.mutation(workshops.create, { flexFridayId: rows.flexFridayId, title, capacity, sessionIds: [rows.sessionId] });
  return { ...rows, teacher, alex: as(rows.alex), casey: as(rows.casey), alexId: rows.alex, addWorkshop };
}

describe("workshop sign-up", () => {
  test("puts a student on the teacher's roster, and takes them off again", async () => {
    const { teacher, alex, alexId, addWorkshop } = await setup();
    const workshopId = await addWorkshop("Robotics");
    const roster = async () => (await teacher.query(attendance.getRoster, { workshopId }))?.registrations.map((row) => row.studentId);

    await alex.mutation(registration.register, { workshopId });
    expect(await roster()).toEqual([alexId]);
    expect((await alex.query(registration.getMyRegistrations, {})).map((row) => row.workshopId)).toEqual([workshopId]);

    await alex.mutation(registration.unregister, { workshopId });
    expect(await roster()).toEqual([]);
  });

  test("stops at the seat limit and says why", async () => {
    const { alex, casey, addWorkshop } = await setup();
    const workshopId = await addWorkshop("Robotics", 1);
    await alex.mutation(registration.register, { workshopId });
    await expect(casey.mutation(registration.register, { workshopId })).rejects.toMatchObject({ data: "Workshop is at full capacity" });
  });

  test("allows one workshop per session", async () => {
    const { alex, addWorkshop } = await setup();
    await alex.mutation(registration.register, { workshopId: await addWorkshop("Robotics") });
    await expect(alex.mutation(registration.register, { workshopId: await addWorkshop("Chess") }))
      .rejects.toMatchObject({ data: "Already registered for a workshop in one of these sessions" });
  });

  test("leaves teacher-assigned sessions to teachers", async () => {
    const { teacher, alex, alexId, addWorkshop } = await setup({ sessionType: "TEACHER_ASSIGNED" });
    const workshopId = await addWorkshop("Study hall");
    await expect(alex.mutation(registration.register, { workshopId })).rejects.toMatchObject({ data: "Teachers choose who is in this workshop" });
    await teacher.mutation(registration.assign, { workshopId, studentId: alexId });
    expect((await alex.query(registration.getMyAssignments, {})).map((row) => row.workshopId)).toEqual([workshopId]);
  });

  test("stays open on the day and closes after it", async () => {
    const today = await setup({ daysAway: 0 });
    await today.alex.mutation(registration.register, { workshopId: await today.addWorkshop("Robotics") });
    const past = await setup({ daysAway: -2 });
    await expect(past.alex.mutation(registration.register, { workshopId: await past.addWorkshop("Robotics") }))
      .rejects.toMatchObject({ data: "This Flex Friday is over" });
  });
});

test("students cannot add workshops", async () => {
  const { alex, flexFridayId, sessionId } = await setup();
  await expect(alex.mutation(workshops.create, { flexFridayId, title: "Nope", sessionIds: [sessionId] })).rejects.toThrow();
});
