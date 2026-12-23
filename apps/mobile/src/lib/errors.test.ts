import { ConvexError } from "convex/values";
import { describe, expect, test } from "vitest";
import { errorMessage } from "./errors";

describe("errorMessage", () => {
  test("shows the reason a server function gives", () => {
    const error = new ConvexError("Workshop is at full capacity");
    error.message = "[CONVEX M(flexFriday/registration:register)] [Request ID: 93fe] Server Error\nUncaught ConvexError: Workshop is at full capacity";
    expect(errorMessage(error)).toBe("Workshop is at full capacity");
    expect(errorMessage(new ConvexError({ code: "FULL", message: "The club is full" }))).toBe("The club is full");
  });

  test("never shows a request id or stack", () => {
    const wrapped = "[CONVEX M(a:b)] [Request ID: 32205c] Server Error";
    expect(errorMessage(new Error(`${wrapped}\nUncaught Error: Not allowed\n    at handler (a.ts:1)`))).toBe("Not allowed");
    expect(errorMessage(new Error(wrapped))).toBe("Try again.");
  });

  test("keeps the phone's own messages", () => {
    expect(errorMessage(new Error("Choose a smaller photo."))).toBe("Choose a smaller photo.");
    expect(errorMessage("nope", "Not sent.")).toBe("Not sent.");
  });
});
