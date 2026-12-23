import { describe, expect, it } from "vitest";
import { flexSummary, nextFriday } from "./flex-summary";

const friday = (id: string, day: number) => ({ _id: id, date: new Date(2026, 11, day, 9).getTime() });
const booking = (title: string, startTime: string, flexFriday: ReturnType<typeof friday>) => ({
  workshop: { title, sessions: [{ session: { startTime, flexFriday } }] },
});
const clock = (time: string) => time;

describe("Flex Friday on Home", () => {
  it("counts today's Flex Friday as the next one", () => {
    const fridays = [friday("late", 25), friday("today", 18), friday("past", 11)];
    expect(nextFriday(fridays, new Date(2026, 11, 18, 15))?._id).toBe("today");
  });

  it("asks a student without a workshop to pick one", () => {
    const next = friday("next", 25);
    const past = booking("Chess", "13:00", friday("past", 11));
    expect(flexSummary(next, [past, { workshop: null }], clock)).toEqual({
      title: "Pick a workshop",
      subtitle: undefined,
    });
  });

  it("shows the first workshop of the day and how many follow", () => {
    const next = friday("next", 25);
    expect(flexSummary(next, [booking("Chess", "14:00", next), booking("Robots", "13:00", next)], clock)).toEqual({
      title: "Robots",
      subtitle: "13:00 · 1 more",
    });
  });

  it("says when nothing is planned", () => {
    expect(flexSummary(undefined, [], clock).title).toBe("No Flex Friday scheduled");
  });
});
