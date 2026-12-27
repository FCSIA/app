import { NOTIFICATION_CATEGORY_DETAILS, type NotificationCategory } from "./notifications";

/** The parts of a notification both clients need to list it. */
export type InboxItem = {
  person?: { _id: string } | null;
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  isRead: boolean;
  createdAt: string;
};

export const INBOX_FILTERS = ["all", "mentions", "clubs", "friends", "school"] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

export const INBOX_FILTER_LABELS: Record<InboxFilter, string> = {
  all: "All",
  mentions: "Mentions",
  clubs: "Clubs",
  friends: "Friends",
  school: "School",
};

const FILTER_CATEGORIES: Record<Exclude<InboxFilter, "all">, readonly NotificationCategory[]> = {
  mentions: ["CLUB_CHANNEL_MENTION", "CLUB_CHANNEL_TAG_MENTION", "CLUB_CHANNEL_THREAD"],
  clubs: ["CLUB_ANNOUNCEMENT", "CLUB_JOIN_REQUEST", "CLUB_CHANNEL_MESSAGE"],
  friends: ["FRIEND_REQUEST", "FRIEND_SCHEDULE_CHANGE"],
  school: ["SCHOOL_ANNOUNCEMENT", "EVENT", "FLEX_FRIDAY"],
};

export function matchesInboxFilter(category: NotificationCategory, filter: InboxFilter) {
  return filter === "all" || FILTER_CATEGORIES[filter].includes(category);
}

export type InboxEntry<T extends InboxItem> = {
  /** The newest of the notifications this row stands for. */
  item: T;
  /** How many it stands for, itself included. */
  count: number;
  ids: T["id"][];
  isRead: boolean;
};

export type InboxDay<T extends InboxItem> = { key: string; label: string; entries: InboxEntry<T>[] };

/**
 * Groups notifications by the day they arrived, newest first, and folds repeats into one row.
 * Only a friend's latest schedule matters, so those fold across days. The rest fold within a day.
 */
export function inboxDays<T extends InboxItem>(items: readonly T[], now: Date = new Date()): InboxDay<T>[] {
  const days: InboxDay<T>[] = [];
  const rows = new Map<string, InboxEntry<T>>();
  for (const item of [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const date = new Date(item.createdAt);
    const key = dayKey(date);
    const feedbackQueue = feedbackSubmissionQueue(item);
    const title = normalizedInboxText(item.title);
    const isSubmission = feedbackQueue || (item.category === "CONTENT_MODERATED" && title === "moderation report submitted");
    const rowKey = JSON.stringify([
      item.category,
      title,
      feedbackQueue ?? item.href,
      item.person?._id ?? (isSubmission ? normalizedInboxText(item.body) : null),
      item.category === "FRIEND_SCHEDULE_CHANGE" ? null : key,
    ]);
    const existing = rows.get(rowKey);
    if (existing) {
      existing.count += 1;
      existing.ids.push(item.id);
      existing.isRead &&= item.isRead;
      // When a fold spans several reports, the queue keeps every report reachable.
      if (feedbackQueue && existing.item.href !== item.href && existing.item.href !== feedbackQueue) {
        existing.item = { ...existing.item, href: feedbackQueue };
      }
      continue;
    }
    const entry: InboxEntry<T> = { item, count: 1, ids: [item.id], isRead: item.isRead };
    rows.set(rowKey, entry);
    const day = days.at(-1);
    if (day?.key === key) day.entries.push(entry);
    else days.push({ key, label: dayLabel(date, now), entries: [entry] });
  }
  return days;
}

const FEEDBACK_QUEUE = "/admin/feedback";

function feedbackSubmissionQueue(item: InboxItem) {
  if (item.category !== "FEEDBACK" || inboxFeedbackKind(item.title) !== "submitted") return null;
  // The list and its detail routes require the same feedback reviewer permission.
  return /^\/admin\/feedback(?:\/[^/?#]+)?$/.test(item.href) ? FEEDBACK_QUEUE : null;
}

function normalizedInboxText(text: string) {
  return notificationPreview(text).replace(/[.!?]+$/, "").trimEnd().toLowerCase();
}

export function inboxFeedbackKind(title: string) {
  switch (normalizedInboxText(title)) {
    case "feedback submitted": return "submitted";
    case "your feedback is being reviewed": return "review";
    case "school staff replied to your feedback": return "reply";
    case "your feedback was resolved": return "resolved";
    default: return "other";
  }
}

const ANNOUNCEMENT_CATEGORIES: readonly NotificationCategory[] = ["SCHOOL_ANNOUNCEMENT", "CLUB_ANNOUNCEMENT"];

/**
 * What Home lists as new: unread notifications, newest first, without the ones it already
 * shows elsewhere, which are announcements and the things in `handledHrefs`.
 */
export function homeInboxEntries<T extends InboxItem>(items: readonly T[], handledHrefs: readonly string[] = []): InboxEntry<T>[] {
  const handled = new Set(handledHrefs);
  return inboxDays(
    items.filter((item) => !item.isRead && !ANNOUNCEMENT_CATEGORIES.includes(item.category) && !handled.has(item.href)),
  ).flatMap((day) => day.entries);
}

/** One title and a separate detail when it adds information. */
export function inboxText(item: Pick<InboxItem, "category" | "title" | "body">): { title: string; detail: string | null } {
  const title = item.title.trim();
  const detail = notificationPreview(item.body);
  const normalizedTitle = normalizedInboxText(title);
  const normalizedDetail = normalizedInboxText(detail);

  // Submission titles are generic; the body names the person who submitted.
  const namesSubmitter =
    (item.category === "FEEDBACK" && normalizedTitle === "feedback submitted" && /^.+ submitted feedback$/.test(normalizedDetail)) ||
    (item.category === "CONTENT_MODERATED" && normalizedTitle === "moderation report submitted" && /^.+ submitted a moderation report$/.test(normalizedDetail));
  if (detail && (namesSubmitter || item.category === "FRIEND_REQUEST")) {
    return { title: detail.replace(/\.$/, ""), detail: null };
  }

  const feedbackKind = item.category === "FEEDBACK" ? inboxFeedbackKind(title) : null;
  const repeatsFeedbackStatus =
    (feedbackKind === "review" && normalizedDetail === "school staff started reviewing your feedback") ||
    (feedbackKind === "resolved" && ["reviewed", "resolved", "school staff reviewed your feedback"].includes(normalizedDetail));
  if (item.category === "FRIEND_SCHEDULE_CHANGE" || repeatsFeedbackStatus || normalizedDetail === normalizedTitle) {
    return { title, detail: null };
  }
  return { title, detail: detail || null };
}

/** A message on one line. Older ones lost the line break after a mention, as in "@allWe have a meeting". */
export function notificationPreview(body: string) {
  return body
    .replace(/(^|\s)@(all|everyone|here|leaders|sponsors|members)(?=[A-Z0-9])/g, "$1@$2 ")
    .replace(/\s+/g, " ")
    .trim();
}

export function inboxCategoryLabel(category: NotificationCategory) {
  return NOTIFICATION_CATEGORY_DETAILS[category]?.badgeLabel ?? "Update";
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(date: Date, now: Date) {
  if (dayKey(date) === dayKey(now)) return "Today";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return "Yesterday";
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
