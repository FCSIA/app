import { expect, test } from "vitest";
import { textAfterSent } from "./text-after-sent";

test("clears the composer when nothing was typed while sending", () => {
  expect(textAfterSent("Hello", "Hello")).toBe("");
});

test("keeps only what was typed after the sent text", () => {
  expect(textAfterSent("Hello and more", "Hello")).toBe("and more");
});

test("keeps everything when the sent text was edited", () => {
  expect(textAfterSent("Help", "Hello")).toBe("Help");
});
