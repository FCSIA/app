import { describe, expect, it } from "vitest";
import { homeInboxEntries, inboxDays, inboxText, matchesInboxFilter, notificationPreview, type InboxItem } from "./notification-inbox";

const now = new Date(2026, 11, 23, 12);
let id = 0;
const item = (day: number, hour: number, over: Partial<InboxItem> = {}): InboxItem => ({
  id: `n${id++}`,
  category: "FRIEND_SCHEDULE_CHANGE",
  title: "Rebanto updated their schedule",
  body: "A friend updated their shared schedule.",
  href: "/friends/r",
  isRead: true,
  createdAt: new Date(2026, 11, day, hour).toISOString(),
  ...over,
});

describe("inboxDays", () => {
  it("labels days and keeps the newest first", () => {
    const days = inboxDays([item(3, 9, { title: "C" }), item(23, 9, { title: "A" }), item(22, 9, { title: "B" })], now);
    expect(days.map((day) => day.label)).toEqual(["Today", "Yesterday", "Thursday, Dec 3"]);
  });

  it("folds a friend's schedule updates into the latest one, even across days", () => {
    const days = inboxDays([item(23, 9), item(22, 9, { isRead: false }), item(20, 9)], now);
    expect(days).toHaveLength(1);
    expect(days[0]!.entries).toHaveLength(1);
    expect(days[0]!.entries[0]).toMatchObject({ count: 3, isRead: false });
    expect(days[0]!.entries[0]!.ids).toHaveLength(3);
  });

  it("folds other repeats only within the same day and the same place", () => {
    const message = { category: "CLUB_CHANNEL_MESSAGE" as const, title: "Sai in #general", href: "/c/1" };
    const days = inboxDays([item(23, 9, message), item(23, 8, message), item(23, 7, { ...message, href: "/c/2" }), item(22, 9, message)], now);
    expect(days.map((day) => day.entries.map((entry) => entry.count))).toEqual([[2, 1], [1]]);
  });
});

describe("inboxText", () => {
  it("doesn't say the same thing twice", () => {
    expect(inboxText(item(23, 9))).toEqual({ title: "Rebanto updated their schedule", detail: null });
    expect(inboxText({ category: "FRIEND_REQUEST", title: "Friend request accepted", body: "Sai accepted your friend request." }))
      .toEqual({ title: "Sai accepted your friend request", detail: null });
  });

  it("reads staff notices as one sentence, but keeps a title the message needs", () => {
    expect(inboxText({ category: "FEEDBACK", title: "Feedback submitted", body: "Alex Johnson submitted feedback." }))
      .toEqual({ title: "Alex Johnson submitted feedback", detail: null });
    expect(inboxText({ category: "FEEDBACK", title: "School staff replied to your feedback", body: "Thanks!" }))
      .toEqual({ title: "School staff replied to your feedback", detail: "Thanks!" });
  });

  it("keeps a message that adds something", () => {
    expect(inboxText({ category: "CLUB_CHANNEL_MENTION", title: "Sai mentioned you", body: "Bring\nyour laptop" }).detail).toBe("Bring your laptop");
  });
});

it("puts back the space after a group mention without touching names", () => {
  expect(notificationPreview("@allWe have a meeting")).toBe("@all We have a meeting");
  expect(notificationPreview("@allison We have a meeting")).toBe("@allison We have a meeting");
  expect(notificationPreview("me@allWe.com")).toBe("me@allWe.com");
});

it("filters by kind", () => {
  expect(matchesInboxFilter("CLUB_CHANNEL_TAG_MENTION", "mentions")).toBe(true);
  expect(matchesInboxFilter("EVENT", "friends")).toBe(false);
  expect(matchesInboxFilter("ACCOUNT_SECURITY", "all")).toBe(true);
});

it("lists on Home only what is new and not already shown there", () => {
  const message = item(23, 9, { category: "CLUB_CHANNEL_MESSAGE", title: "Sai in #general", href: "/c/1", isRead: false });
  const older = item(22, 9, { category: "EVENT", title: "Robot demo night", href: "/e/1", isRead: false });
  const entries = homeInboxEntries(
    [
      older,
      message,
      item(23, 8, { category: "SCHOOL_ANNOUNCEMENT", title: "Late bus", href: "/announcements/1", isRead: false }),
      item(23, 7, { category: "FRIEND_REQUEST", title: "Friend request", href: "/friends", isRead: false }),
      item(23, 6, { category: "EVENT", title: "Seen already", href: "/e/2" }),
    ],
    ["/friends"],
  );
  expect(entries.map((entry) => entry.item.id)).toEqual([message.id, older.id]);
});
