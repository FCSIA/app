import { expect, test } from "vitest";
import { schoolDateKey } from "~/apps/shared/school-time";
import { getDashboardSchoolDay } from "./schedule-day";

test("the dashboard label follows the schedule query across school midnight", () => {
  const label = (instant: string) => getDashboardSchoolDay(schoolDateKey(new Date(instant)));
  expect(label("2026-11-21T04:59:59Z")).toMatchObject({ label: "Friday", isToday: true });
  expect(label("2026-11-21T05:00:00Z")).toMatchObject({ label: "Monday", isToday: false });
  expect(label("2026-11-23T05:00:00Z")).toMatchObject({ label: "Monday", isToday: true });
});
