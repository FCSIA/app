import { describe, expect, it } from "vitest";
import { matchClass, splitCourseFromTitle } from "./calendar-course";

const classes = ["GT Math Y2", "AP Microeconomics", "Peer Facilitation", "AP Psychology", "Organic Chemistry Honors", "Work-Based Learning", "Gifted Internship I, II, III, IV"];

describe("splitCourseFromTitle", () => {
  it("names the class as the schedule does", () => {
    expect(splitCourseFromTitle("Cost Curves/Long Run Costs/Profit Exam [P2-AP Microeconomics-WALLACE]", classes))
      .toEqual({ title: "Cost Curves/Long Run Costs/Profit Exam", course: "AP Microeconomics" });
    expect(splitCourseFromTitle("Alzheimer's Innovation Project [AP Psychology SPOERER Fall 2026]", classes).course).toBe("AP Psychology");
  });

  it("tidies a course that isn't on the schedule", () => {
    expect(splitCourseFromTitle("Essay [P3-World Literature-SMITH]", classes).course).toBe("World Literature");
    expect(splitCourseFromTitle("December Timesheet [WBL Fall 2026]", classes).course).toBe("WBL Fall 2026");
  });

  it("leaves other titles alone", () => {
    expect(splitCourseFromTitle("Winter break", classes)).toEqual({ title: "Winter break", course: null });
    expect(splitCourseFromTitle("[Draft] Essay", classes)).toEqual({ title: "[Draft] Essay", course: null });
  });
});

describe("matchClass", () => {
  it("tells levels apart", () => {
    expect(matchClass("Biology H - LEE", ["Biology", "Biology Honors"])).toBe("Biology Honors");
    expect(matchClass("AP Biology-LEE", ["Biology", "AP Biology"])).toBe("AP Biology");
    expect(matchClass("Biology-LEE", ["Biology Honors", "Biology"])).toBe("Biology");
  });

  it("doesn't guess", () => {
    expect(matchClass("Ceramics", classes)).toBeNull();
    expect(matchClass("AP Research", classes)).toBeNull();
  });
});
