import { describe, expect, it } from "vitest";
import { unmarked, withMark } from "./roster-marks";

const marks = [{ studentId: "a", status: "PRESENT" }, { studentId: "b", status: "TARDY" }];

describe("withMark", () => {
  it("replaces a student's mark without adding a second one", () => {
    expect(withMark(marks, { studentId: "a", status: "ABSENT" })).toEqual([
      { studentId: "b", status: "TARDY" },
      { studentId: "a", status: "ABSENT" },
    ]);
  });
  it("clears a mark", () => {
    expect(withMark(marks, { studentId: "b", status: null })).toEqual([{ studentId: "a", status: "PRESENT" }]);
  });
});

describe("unmarked", () => {
  it("leaves out students who already have any mark", () => {
    expect(unmarked([{ _id: "a" }, { _id: "b" }, { _id: "c" }], marks)).toEqual([{ _id: "c" }]);
  });
});
