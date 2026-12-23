import { expect, test } from "vitest";
import { strictPreview } from "./roster-csv";

test("one bad row holds back an update or administrator file", () => {
  const preview = strictPreview({
    headers: ["Student ID", "Grade"],
    issues: [],
    rows: [
      { line: 2, cells: ["S1", "10"], value: { uniqueId: "S1" }, issues: [] },
      { line: 3, cells: ["", "11"], issues: ["Student ID is required."] },
    ],
  });
  expect(preview).toMatchObject({ rows: [{ uniqueId: "S1" }], totalRows: 2, invalidRows: 1 });
  expect(preview.blockingIssues).toEqual([{ row: 3, message: "Student ID is required." }]);
});
