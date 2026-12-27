import { describe, expect, it } from "vitest";
import { homeInboxEntries, inboxDays, inboxText, notificationPreview, type InboxItem } from "./notification-inbox";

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

  it("folds one person's feedback submissions for a day and opens the queue", () => {
    const first = item(23, 8, { category: "FEEDBACK", title: "Feedback submitted", body: "Super Admin submitted feedback.", href: "/admin/feedback/old", isRead: false });
    const latest = item(23, 9, { ...first, id: "latest", href: "/admin/feedback/new", createdAt: new Date(2026, 11, 23, 9).toISOString(), isRead: true });
    const otherPerson = item(23, 7, { ...first, id: "other", body: "Sai submitted feedback." });
    const yesterday = item(22, 9, { ...first, id: "yesterday", createdAt: new Date(2026, 11, 22, 9).toISOString() });
    const days = inboxDays([first, latest, otherPerson, yesterday], now);

    expect(days.map((day) => day.entries.map((entry) => entry.count))).toEqual([[2, 1], [1]]);
    expect(days[0]!.entries[0]).toMatchObject({
      item: { id: latest.id, createdAt: latest.createdAt, href: "/admin/feedback" },
      ids: [latest.id, first.id],
      isRead: false,
    });
    expect(latest.href).toBe("/admin/feedback/new");
  });

  it("keeps a direct feedback link if all matching deliveries point to one report", () => {
    const feedback = { category: "FEEDBACK" as const, title: "Feedback submitted", body: "Sai submitted feedback.", href: "/admin/feedback/one" };
    const [day] = inboxDays([item(23, 9, feedback), item(23, 8, feedback)], now);
    expect(day!.entries[0]).toMatchObject({ item: { href: feedback.href }, count: 2 });
  });

  it("keeps student feedback notifications on the personal feedback route", () => {
    const student = { category: "FEEDBACK" as const, title: "Feedback submitted", body: "Feedback submitted.", href: "/report" };
    const [day] = inboxDays([item(23, 9, student), item(23, 8, student)], now);
    expect(day!.entries[0]).toMatchObject({ item: { href: "/report" }, count: 2 });
  });

  it("groups moderation submissions by the actor named in older delivery copy", () => {
    const report = { category: "CONTENT_MODERATED" as const, title: "Moderation report submitted", href: "/admin/moderation" };
    const [day] = inboxDays([
      item(23, 9, { ...report, body: "Sai submitted a moderation report." }),
      item(23, 8, { ...report, body: "Alex submitted a moderation report." }),
      item(23, 7, { ...report, body: "Sai submitted a moderation report." }),
    ], now);
    expect(day!.entries.map(({ count }) => count)).toEqual([2, 1]);
  });

  it("keeps separate people with the same displayed name when their ids are available", () => {
    const friendRequest = { category: "FRIEND_REQUEST" as const, title: "New friend request", href: "/friends" };
    const [day] = inboxDays([
      item(23, 9, { ...friendRequest, person: { _id: "one" } }),
      item(23, 8, { ...friendRequest, person: { _id: "two" } }),
    ], now);
    expect(day!.entries).toHaveLength(2);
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

  it("omits repeated feedback status while preserving actual staff notes", () => {
    const resolved = { category: "FEEDBACK" as const, title: "Your feedback was resolved" };
    expect(inboxText({ ...resolved, body: "Reviewed." })).toEqual({ title: resolved.title, detail: null });
    expect(inboxText({ ...resolved, body: "School staff reviewed your feedback." }).detail).toBeNull();
    expect(inboxText({ ...resolved, body: "Your feedback was resolved after we fixed the calendar." }).detail)
      .toBe("Your feedback was resolved after we fixed the calendar.");
    const review = { category: "FEEDBACK" as const, title: "Your feedback is being reviewed" };
    expect(inboxText({ ...review, body: "School staff started reviewing your feedback." }).detail).toBeNull();
  });

  it("ignores case and trailing punctuation when comparing repeated text", () => {
    expect(inboxText({ category: "EVENT", title: "Robot demo night", body: "ROBOT demo night." }).detail).toBeNull();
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
