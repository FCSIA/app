import { expect, test } from "vitest";
import { rosterPreview } from "./roster-csv";

test("one bad row holds back the whole file", () => {
  const preview = rosterPreview({
    headers: ["Student ID", "Grade"],
    issues: [],
    rows: [
      { line: 2, cells: ["S1", "10"], value: { uniqueId: "S1" }, issues: [] },
      { line: 3, cells: ["", "11"], issues: ["Student ID is required."] },
    ],
  });
  expect(preview).toMatchObject({ rows: [{ uniqueId: "S1" }], totalRows: 2, invalidRows: 1 });
  expect(preview.issues).toEqual([{ row: 3, message: "Student ID is required." }]);
});
