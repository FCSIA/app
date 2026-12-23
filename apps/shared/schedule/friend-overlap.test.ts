import { describe, expect, it } from "vitest";
import { countTogether, friendDayRows, schoolDayIsOver, togetherSummary, upcomingSchoolDays } from "./friend-overlap";

const entry = (periodNumber: number, className: string, courseId: string | null = null) => ({
  weekday: "MONDAY",
  periodNumber,
  className,
  courseId,
});
const blocks = [
  { kind: "CLASS", periodNumber: 1, entry: entry(1, "Biology", "bio") },
  { kind: "CLASS", periodNumber: 2, entry: entry(2, "Study hall") },
  { kind: "LUNCH", periodNumber: 4, entry: null },
  { kind: "CLASS", periodNumber: 6, entry: null },
];
const friend = (id: string, entries: ReturnType<typeof entry>[], lunchPeriod: "PERIOD_4" | "PERIOD_5") => ({
  user: { _id: id },
  schedule: { lunchPeriod, entries },
});

describe("friend overlap", () => {
  it("matches classes by course, then by name, and counts lunch apart", () => {
    const rows = friendDayRows(
      blocks,
      [
        friend("a", [entry(1, "Bio (renamed)", "bio"), entry(2, " study HALL ")], "PERIOD_4"),
        friend("b", [entry(1, "Biology", "other")], "PERIOD_5"),
      ],
      "MONDAY",
    );
    const counts = countTogether(rows);
    expect(counts.get("a")).toEqual({ classes: 2, lunch: true });
    expect(counts.get("b")).toBeUndefined();
    expect(togetherSummary(counts.get("a"), "Monday")).toBe("2 classes together · same lunch");
    expect(togetherSummary(counts.get("b"), "Monday")).toBe("No overlap Monday");
  });

  it("does not count two empty periods as being together", () => {
    const rows = friendDayRows(blocks.slice(3), [friend("a", [], "PERIOD_4")], "MONDAY");
    expect(rows[0]?.together).toEqual([]);
  });

  it("skips weekends when listing school days", () => {
    expect(upcomingSchoolDays(3, new Date("2026-09-11T16:00:00Z"))).toEqual(["2026-09-11", "2026-09-14", "2026-09-15"]);
  });

  it("knows when the day has ended", () => {
    const day = [{ endTime: "09:00" }, { endTime: "15:30" }];
    expect(schoolDayIsOver(day, new Date("2026-09-11T19:29:00Z"))).toBe(false);
    expect(schoolDayIsOver(day, new Date("2026-09-11T19:30:00Z"))).toBe(true);
    expect(schoolDayIsOver([], new Date("2026-12-23T19:30:00Z"))).toBe(false);
  });
});
