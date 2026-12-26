import type { OptimisticLocalStore } from "convex/browser";
import { api } from "~/apps/convex/src/_generated/api";

/** Shows an answered or sent friend request right away in every open student search. */
export function markFriendship(store: OptimisticLocalStore, userId: string, friendshipStatus: "FRIENDS" | "REQUEST_SENT") {
  for (const { args, value } of store.getAllQueries(api.schedule.friends.search)) {
    if (value) store.setQuery(api.schedule.friends.search, args, value.map((student) => (student._id === userId ? { ...student, friendshipStatus } : student)));
  }
}

/** Takes an answered or cancelled request off the Friends page. */
export function dropRequest(store: OptimisticLocalStore, userId: string) {
  for (const { args, value } of store.getAllQueries(api.schedule.dashboard.get)) {
    if (!value) continue;
    store.setQuery(api.schedule.dashboard.get, args, {
      ...value,
      incomingRequests: value.incomingRequests.filter((request) => request.user._id !== userId),
      outgoingRequests: value.outgoingRequests.filter((request) => request.user._id !== userId),
    });
  }
}
