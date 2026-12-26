import { describe, expect, it } from "vitest";
import {
  NAVIGATION_LOADING_MESSAGES,
  NO_SCHOOL_MESSAGES,
  SPOTLIGHT_LOADING_FACTS,
  SCHOOL_OVER_MESSAGES,
  createNavigationLoadingFactPicker,
  pickDailySchoolMessage,
} from "./index";

function sequenceRandom(values: number[]) {
  let index = 0;
  return () => values[index++ % values.length] ?? 0;
}

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

describe("navigation loading facts", () => {

  it("selects Phoenix facts with app-owned visual metadata", () => {
    const pick = createNavigationLoadingFactPicker(sequenceRandom([0, 0]));
    expect(pick()).toMatchObject({ category: "phoenix", visual: "phoenix" });
  });

  it("selects spotlight facts separately from Phoenix facts", () => {
    const pick = createNavigationLoadingFactPicker(sequenceRandom([0.05, 0]));
    expect(pick()).toMatchObject({ category: "spotlight" });
    expect(pick().visual).toBeUndefined();
  });

  it("selects standard facts outside the spotlight and Phoenix thresholds", () => {
    const pick = createNavigationLoadingFactPicker(sequenceRandom([0.5, 0]));
    expect(pick()).toMatchObject({ category: "standard" });
  });

  it("keeps spotlight facts out of the standard pool", () => {
    SPOTLIGHT_LOADING_FACTS.forEach((fact) => {
      expect(NAVIGATION_LOADING_MESSAGES).not.toContain(fact.text);
    });
  });

  it("falls back to an unseen fact when the spotlight pool is exhausted", () => {
    const pick = createNavigationLoadingFactPicker(sequenceRandom([0.05, 0]));
    const ids = Array.from({ length: 13 }, () => pick().id);

    expect(new Set(ids)).toHaveLength(ids.length);
  });

  it.each([
    [50, 7],
    [50, 1_337],
  ])("keeps the previous 30 facts fresh across a %i-pick sample", (sampleSize, seed) => {
    const pick = createNavigationLoadingFactPicker(seededRandom(seed));
    const facts = Array.from({ length: sampleSize }, () => pick());

    facts.forEach((fact, index) => {
      const previousIds = facts
        .slice(Math.max(0, index - 30), index)
        .map((previousFact) => previousFact.id);
      expect(previousIds).not.toContain(fact.id);
    });
  });
});

describe("school day messages", () => {
  it("picks a stable message from the matching context", () => {
    const seed = "student-1:2026-08-29";

    expect(NO_SCHOOL_MESSAGES).toContain(pickDailySchoolMessage("no-school", seed));
    expect(SCHOOL_OVER_MESSAGES).toContain(pickDailySchoolMessage("school-over", seed));
    expect(pickDailySchoolMessage("school-over", seed)).toBe(
      pickDailySchoolMessage("school-over", seed),
    );
  });
});
