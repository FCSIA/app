import { expect, test } from "vitest";
import { reportedItemTitle, reviewAge } from "./needs-you-summary";
import { DAY_MS } from "@/lib/time-window";

test("only a wait of a week or longer gets a waiting label", () => {
  expect(reviewAge(1, 1 + 6 * DAY_MS)).toEqual({ label: "6d", longWait: false });
  expect(reviewAge(1, 1 + 7 * DAY_MS)).toEqual({ label: "Waiting 7 days", longWait: true });
});

test("a report identifies the item without needing its reason", () => {
  const content = { text: "Fundraiser\nMore details", place: null, attachmentNames: [], isDeleted: false };
  expect(reportedItemTitle("ANNOUNCEMENT", content)).toBe("Fundraiser");
  expect(reportedItemTitle("CLUB_CHANNEL_MESSAGE", content)).toBe("Fundraiser More details");
  expect(reportedItemTitle("CLUB_CHANNEL_MESSAGE", { ...content, isDeleted: true })).toBe("Deleted club message");
  expect(reportedItemTitle("CLUB_CHANNEL_MESSAGE", { ...content, text: "", attachmentNames: ["flyer.jpg"] })).toBe("flyer.jpg");
  expect(reportedItemTitle(undefined, null)).toBe("Reported item");
});
