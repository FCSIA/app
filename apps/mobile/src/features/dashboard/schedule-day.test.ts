import { describe, expect, test } from "vitest";
import {
  compactClockRange,
  countdownLabel,
  daysUntil,
  durationLabel,
  nextSchoolDateKey,
  resolvedBlockTitle,
  schoolDayLabel,
  schoolDayProgress,
  secondsUntil,
  walkTiming,
  type ScheduleDay,
} from "./schedule-day";

const block = (periodNumber: number, startTime: string, endTime: string) => ({
  key: String(periodNumber), kind: "PERIOD", periodNumber, label: `Period ${periodNumber}`, displayLabel: `Period ${periodNumber}`, startTime, endTime, entry: null,
});
const day = {
  dateKey: "2026-12-22",
  blocks: [block(2, "09:00", "09:45"), block(1, "08:10", "08:55")],
} as unknown as ScheduleDay;
/** A time at the school, which is on Eastern Standard Time in December. */
const at = (time: string) => new Date(`2026-12-22T${time}:00-05:00`);
const titles = (time: string) => {
  const { current, next, finished } = schoolDayProgress(day, at(time));
  return [current && resolvedBlockTitle(current), next && resolvedBlockTitle(next), finished];
};

describe("school day progress", () => {
  test("follows the clock from before school to the last bell", () => {
    expect(titles("07:00")).toEqual([undefined, "Period 1", false]);
    expect(titles("08:10")).toEqual(["Period 1", "Period 2", false]);
    expect(titles("08:55")).toEqual([undefined, "Period 2", false]);
    expect(titles("09:44")).toEqual(["Period 2", undefined, false]);
    expect(titles("09:45")).toEqual([undefined, undefined, true]);
  });

  test("counts as passing time only between two classes", () => {
    expect(["07:00", "08:10", "08:57", "09:45"].map((time) => schoolDayProgress(day, at(time)).passing))
      .toEqual([false, false, true, false]);
  });

  test("a day without classes is already finished", () => {
    expect(schoolDayProgress({ ...day, blocks: [] }, at("08:10")).finished).toBe(true);
  });
});

test("the next school day passes over weekends and month ends", () => {
  expect(nextSchoolDateKey("2026-12-22")).toBe("2026-12-23");
  expect(nextSchoolDateKey("2026-12-25")).toBe("2026-12-28");
  expect(nextSchoolDateKey("2026-12-26")).toBe("2026-12-28");
  expect(nextSchoolDateKey("2026-12-30", 2)).toBe("2027-01-04");
});

test("days are named by how far away they are", () => {
  const now = at("16:00");
  expect(schoolDayLabel("2026-12-22", now)).toBe("Today");
  expect(schoolDayLabel("2026-12-23", now)).toBe("Tomorrow");
  expect(schoolDayLabel("2026-12-28", now)).toBe("Monday");
  expect(schoolDayLabel("2027-01-04", now)).toBe("Monday, Jan 4");
});

test("a break is counted in whole days, however late it is today", () => {
  expect(daysUntil("2027-01-05", at("08:00"))).toBe(14);
  expect(daysUntil("2027-01-05", at("23:30"))).toBe(14);
  expect(daysUntil("2026-12-23", at("23:30"))).toBe(1);
});

test("times stay short", () => {
  expect([0, 45, 60, 65].map(durationLabel)).toEqual(["0 min", "45 min", "1 hr", "1 hr 5 min"]);
  expect(compactClockRange("12:45", "13:30")).toBe("12:45 – 1:30");
  expect(compactClockRange("12:45", "13:30", true)).toBe("12:45 – 13:30");
});

test("countdowns follow the seconds", () => {
  const now = new Date("2026-12-22T08:56:20-05:00");
  expect(secondsUntil("09:00", now)).toBe(220);
  expect([220, 5, -3, 3600].map(countdownLabel)).toEqual(["3:40", "0:05", "0:00", "1 hr"]);
});

test("a walk says when to leave", () => {
  expect(walkTiming(2, "09:49", at("09:30"))).toEqual({ onTime: true, text: "Leave by 9:47 AM" });
  expect(walkTiming(2, "09:49", at("09:47"))).toEqual({ onTime: true, text: "Leave now to be on time" });
  expect(walkTiming(3, "09:49", at("09:48"))).toEqual({ onTime: false, text: "Leave now, about 2 min late" });
});
