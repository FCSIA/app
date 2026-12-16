/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { test, expect, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { insertUser } from "../test/fixtures";
vi.mock("../lib/currentUser", async (original) =>
  (await import("../test/auth")).currentUserFromIdentity(await original()),
);
const modules = import.meta.glob("/src/**/*.*s");
async function fixture() {
  const t = convexTest(schema, modules);
  const id = await t.run((ctx) =>
    insertUser(ctx, { uniqueId: "tester", roles: ["SUPER_ADMIN"] }),
  );
  return { t, id, client: t.withIdentity({ subject: id }) };
}
test("department and pathway intersect across sparse pages and text search", async () => {
  const { t, client } = await fixture();
  await t.run(async (ctx) => {
    for (let i = 0; i < 41; i++)
      await ctx.db.insert("courses", {
        slug: "course" + i,
        title: "Item " + (100 + i),
        courseNumbers: [],
        catalogSource: "COURSE_CATALOG",
        department: "Mixed",
        pathway: i === 40 ? "ENGINEERING" : "HEALTH_SCIENCE",
        minGrade: i === 40 ? 9 : 11,
        searchText: "item",
        createdAt: i,
        updatedAt: i,
      });
  });
  const page = (gradeLevel?: number, cursor: string | null = null) =>
    client.query(api.courses.catalog.listPage, {
      department: "Mixed",
      pathway: "ENGINEERING",
      gradeLevel,
      paginationOpts: { numItems: 40, cursor },
    });
  expect(
    (await page()).page.filter((c) => c.pathway === "HEALTH_SCIENCE"),
  ).toHaveLength(0);
  const text = await client.query(api.courses.catalog.listPage, {
    q: "item", department: "Mixed", pathway: "ENGINEERING", gradeLevel: 9,
    paginationOpts: { numItems: 40, cursor: null },
  });
  expect(text.page.map(course => course.title)).toEqual(["Item 140"]);
  const first = await page(9);
  expect(first.page).toEqual([]);
  expect(first.isDone).toBe(false);
  expect((await page(9, first.continueCursor)).page[0].pathway).toBe(
    "ENGINEERING",
  );
});
