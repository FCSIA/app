import { expect, test } from "vitest";
import { clockFormat, relativeTime } from "./format";

test("writes times on the chosen clock", () => {
  const start = new Date(2026, 11, 22, 8, 10);
  const end = new Date(2026, 11, 22, 15, 40);
  expect(clockFormat(false).range(start, end)).toBe("8:10 AM–3:40 PM");
  expect(clockFormat(true).range(start, end)).toBe("08:10–15:40");
  expect(clockFormat(true).range(start)).toBe("08:10");
  expect(clockFormat(true).time(null)).toBe("");
});

test("shortens how long ago something was", () => {
  const now = new Date(2026, 11, 22, 12, 0).getTime();
  const ago = (minutes: number) => relativeTime(now - minutes * 60_000, now);
  expect(ago(0)).toBe("now");
  expect(ago(59)).toBe("59m ago");
  expect(ago(60)).toBe("1h ago");
  expect(ago(47 * 60)).toBe("1d ago");
  expect(ago(8 * 24 * 60)).toBe("Dec 14");
  expect(relativeTime(null, now)).toBe("");
});
