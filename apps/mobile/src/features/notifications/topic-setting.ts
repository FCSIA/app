import type { FunctionReturnType } from "convex/server";
import type { api } from "~/apps/convex/src/_generated/api";
import { GLOBAL_SCOPE_KEY } from "~/apps/shared/notifications";

type Preference = FunctionReturnType<typeof api.notifications.preferences.list>[number];

/** The settings list with one topic switched on or off, for showing it before the server answers. */
export function withTopicSetting(preferences: Preference[], category: Preference["category"], enabled: boolean): Preference[] {
  const level = enabled ? "PUSH" : "OFF";
  const isTopic = (item: Preference) => item.category === category && item.scopeKey === GLOBAL_SCOPE_KEY;
  if (preferences.some(isTopic)) {
    return preferences.map((item) => (isTopic(item) && !item.locked ? { ...item, enabled, level } : item));
  }
  return [
    ...preferences,
    {
      id: `optimistic:${category}` as Preference["id"],
      category,
      enabled,
      level,
      locked: false,
      clubId: null,
      channelId: null,
      announcementId: null,
      eventId: null,
      scopeKey: GLOBAL_SCOPE_KEY,
      isMuted: false,
      mutedUntil: null,
    },
  ];
}
