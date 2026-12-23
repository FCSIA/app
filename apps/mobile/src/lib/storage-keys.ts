import { RECENT_ROUTES_KEY, SAVED_ROUTES_KEY } from "~/apps/shared/route-finder/saved-routes";

export const STORAGE_KEYS = {
  user: "ia_user",
  theme: "ia_theme",
  customTheme: "ia_custom_theme",
  gifAutoplay: "ia_gif_autoplay",
  chatDraftPrefix: "ia_chat_draft",
  expoPushToken: "ia_expo_push_token",
  offlineCachePrefix: "ia_offline_",
} as const;

/** Saved data that must not outlive the sign-in it was made under. */
export function isPrivateToAccount(key: string) {
  return key.startsWith(STORAGE_KEYS.chatDraftPrefix) || key === RECENT_ROUTES_KEY || key === SAVED_ROUTES_KEY;
}
