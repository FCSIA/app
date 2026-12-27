import { expect, test } from "vitest";
import { staffShortcutItems } from "./staff-shortcuts";

test("staff shortcuts prioritize administration only when the menu offers it", () => {
  const school = ["/announcements", "/flex-friday", "/courses", "/route-finder"];
  const select = (paths: string[]) => staffShortcutItems(paths.map((path) => ({ path }))).map(({ path }) => path);
  expect(select(school)).toEqual(["/announcements", "/flex-friday", "/route-finder"]);
  expect(select([...school, "/admin/feedback"])).toEqual(["/admin/feedback", "/announcements", "/flex-friday", "/route-finder"]);
  expect(select([...school, "/admin", "/admin/school-day", "/admin/feedback"])).toEqual([
    "/admin/school-day", "/admin/feedback", "/announcements", "/admin",
  ]);
});
