import { describe, expect, it } from "vitest";
import { auditRuns } from "./audit-runs";

const at = (minute: number, extra: Partial<{ action: string; actorId: string }> = {}) => ({
  id: `e${minute}`,
  action: "UPDATED",
  entityType: "SchoolDayBlock",
  actorId: "a",
  createdAt: new Date(2026, 11, 22, 18, minute).toISOString(),
  ...extra,
});

describe("auditRuns", () => {
  it("folds three or more of the same change by the same person", () => {
    const runs = auditRuns([at(9), at(8), at(7)]);
    expect(runs).toHaveLength(1);
    expect(runs[0]!.lead.id).toBe("e9");
    expect(runs[0]!.events.map((event) => event.id)).toEqual(["e9", "e8", "e7"]);
  });
  it("leaves a pair as two rows", () => {
    expect(auditRuns([at(9), at(8)])).toHaveLength(2);
  });
  it("splits on another person, another action, or a long pause", () => {
    expect(auditRuns([at(9), at(8, { actorId: "b" }), at(7)])).toHaveLength(3);
    expect(auditRuns([at(9), at(8, { action: "DELETED" }), at(7)])).toHaveLength(3);
    expect(auditRuns([at(59), at(58), at(40)])).toHaveLength(3);
  });
  it("keeps every event", () => {
    const events = [at(30), at(29), at(28), at(5), at(4, { actorId: "b" })];
    expect(auditRuns(events).flatMap((run) => run.events)).toEqual(events);
  });
});
