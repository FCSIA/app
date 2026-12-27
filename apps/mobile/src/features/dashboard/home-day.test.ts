import { expect, test } from "vitest";
import { staffHomeDay, studentHomeDay } from "./home-day";
import type { ScheduleDay } from "./schedule-day";

const today = {
  dateKey: "2026-12-22",
  blocks: [{
    key: "1", label: "Period 1", kind: "PERIOD", startTime: "08:10", endTime: "08:55",
    entry: { className: "Literature and Composition I" },
  }],
} as unknown as ScheduleDay;
const at = (time: string) => new Date(`2026-12-22T${time}:00-05:00`);

test("Home leads with the current or next class and its actual time", () => {
  expect(studentHomeDay(today, undefined, at("08:20"))).toEqual({
    label: "Now",
    title: "Literature and Composition I",
    detail: "8:10 AM – 8:55 AM",
    countdown: "35 min left",
  });
  expect(studentHomeDay(today, undefined, at("08:05"), true)).toEqual({
    label: "Up next",
    title: "Literature and Composition I",
    detail: "Starts at 08:10",
    countdown: "In 5 min",
  });
});

test("after school, Home shows the next school day and its first class", () => {
  expect(studentHomeDay(today, { ...today, dateKey: "2026-12-28" }, at("15:00"))).toEqual({
    label: "Next school day",
    title: "Monday",
    detail: "Literature and Composition I · 8:10 AM",
    countdown: "In 6 days",
  });
  expect(studentHomeDay(today, null, at("15:00"))).toEqual({ title: "No school coming up soon" });
  expect(studentHomeDay(today, undefined, at("15:00"))).toBeUndefined();
});


test("staff see the first and next bells without class titles", () => {
  expect(staffHomeDay(today, undefined, at("08:05"))?.title).toBe("First bell at 8:10 AM");
  expect(staffHomeDay(today, undefined, at("08:20"))?.title).toBe("Next bell at 8:55 AM");
  expect(staffHomeDay(today, { ...today, dateKey: "2026-12-28" }, at("15:00"))).toEqual({
    label: "Next school day",
    title: "Monday",
    detail: "First bell at 8:10 AM",
    countdown: "In 6 days",
  });
});
