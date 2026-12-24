import type { OptimisticLocalStore } from "convex/browser";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type Flags = { isRead?: boolean; isBookmarked?: boolean; isPinned?: boolean };

export function withFlags<Item extends { _id: string }>(items: Item[], id: string, flags: Flags): Item[] {
  return items.some((item) => item._id === id) ? items.map((item) => (item._id === id ? { ...item, ...flags } : item)) : items;
}

/**
 * Shows a tap on every loaded copy of an announcement before the server has
 * answered. Convex puts the old value back by itself if the change fails.
 */
export function markAnnouncement(store: OptimisticLocalStore, announcementId: Id<"announcements">, flags: Flags) {
  const { feed } = api.announcements;
  for (const query of [feed.list, feed.listPinned] as const) {
    for (const { args, value } of store.getAllQueries(query)) {
      if (value) store.setQuery(query, args, withFlags(value, announcementId, flags));
    }
  }
  for (const query of [feed.listPage, feed.listPinnedPage] as const) {
    for (const { args, value } of store.getAllQueries(query)) {
      if (value) store.setQuery(query, args, { ...value, page: withFlags(value.page, announcementId, flags) });
    }
  }
  for (const { args, value } of store.getAllQueries(feed.get)) {
    if (value && value.announcement._id === announcementId) {
      store.setQuery(feed.get, args, { ...value, announcement: { ...value.announcement, ...flags } });
    }
  }
}
