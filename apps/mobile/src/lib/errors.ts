import { ConvexError } from "convex/values";

/** What went wrong in words for a person, without the server's request id or stack. */
export function errorMessage(error: unknown, fallback = "Try again.") {
  if (error instanceof ConvexError) {
    const data: unknown = error.data;
    if (typeof data === "string") return data;
    if (data && typeof data === "object" && "message" in data && typeof data.message === "string") return data.message;
  }
  if (!(error instanceof Error)) return fallback;
  if (!/\[CONVEX |\[Request ID:|Server Error/.test(error.message)) return error.message;
  // A live server leaves the reason out, so there is only the fallback to show.
  return error.message.match(/Uncaught (?:Convex)?Error: (.+)/)?.[1]?.trim() ?? fallback;
}
