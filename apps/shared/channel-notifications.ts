/** Per-channel alert choices and mutes, read the same way by the web and phone clients. */
import {
  channelScopeKey,
  parseChannelMuteScopeKey,
  type NotificationCategory,
} from "./notifications";

export type ChannelNotificationMode = "default" | "all" | "mentions" | "nothing";

export type ChannelPreference = {
  category: NotificationCategory;
  scopeKey: string;
  enabled: boolean;
  level: string;
  isMuted: boolean;
  mutedUntil: number | null;
};

export const CHANNEL_MESSAGE_CATEGORY = "CLUB_CHANNEL_MESSAGE" satisfies NotificationCategory;

const PING_CATEGORIES = [
  "CLUB_CHANNEL_MENTION",
  "CLUB_CHANNEL_TAG_MENTION",
  "CLUB_CHANNEL_THREAD",
] as const satisfies readonly NotificationCategory[];

export const CHANNEL_CATEGORIES = [CHANNEL_MESSAGE_CATEGORY, ...PING_CATEGORIES] as const;

export const CHANNEL_NOTIFICATION_MODES: Array<{ value: ChannelNotificationMode; label: string }> = [
  { value: "default", label: "Club default" },
  { value: "all", label: "All messages" },
  { value: "mentions", label: "Only @mentions" },
  { value: "nothing", label: "Nothing" },
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const MUTE_DURATIONS = [
  { label: "For 15 minutes", duration: 15 * MINUTE },
  { label: "For 1 hour", duration: HOUR },
  { label: "For 3 hours", duration: 3 * HOUR },
  { label: "For 8 hours", duration: 8 * HOUR },
  { label: "For 24 hours", duration: 24 * HOUR },
  { label: "Until I turn it back on", duration: null },
] as const;

/** The mode a channel's stored preferences add up to. */
export function channelNotificationMode(
  preferences: readonly ChannelPreference[],
  channelId: string,
): ChannelNotificationMode {
  const key = channelScopeKey(channelId);
  const levelOf = (category: NotificationCategory, fallback: string) => {
    const stored = preferences.find((row) => row.category === category && row.scopeKey === key);
    return stored ? (stored.enabled ? stored.level : "OFF") : fallback;
  };
  const hasOverride = preferences.some(
    (row) => row.scopeKey === key && CHANNEL_CATEGORIES.some((category) => category === row.category),
  );
  if (!hasOverride) return "default";
  if (levelOf(CHANNEL_MESSAGE_CATEGORY, "OFF") !== "OFF") return "all";
  return PING_CATEGORIES.some((category) => levelOf(category, "PUSH") !== "OFF") ? "mentions" : "nothing";
}

/** What to store for each category to put a channel in the given mode. */
export function channelModeLevels(mode: Exclude<ChannelNotificationMode, "default">) {
  return CHANNEL_CATEGORIES.map((category) => {
    const on = category === CHANNEL_MESSAGE_CATEGORY ? mode === "all" : mode !== "nothing";
    return { category, level: on ? ("PUSH" as const) : ("OFF" as const), enabled: on };
  });
}

/** Channels muted right now, mapped to when the mute ends (`null` = until turned back on). */
export function mutedChannels(
  preferences: readonly ChannelPreference[],
  now: number,
): ReadonlyMap<string, number | null> {
  const muted = new Map<string, number | null>();
  for (const row of preferences) {
    const channelId = parseChannelMuteScopeKey(row.scopeKey);
    if (
      row.category === CHANNEL_MESSAGE_CATEGORY &&
      channelId !== null &&
      row.isMuted &&
      (row.mutedUntil == null || row.mutedUntil > now)
    ) {
      muted.set(channelId, row.mutedUntil ?? null);
    }
  }
  return muted;
}

/** Time left on a mute, compact: "5m", "2h", "3d". */
export function formatMuteRemaining(mutedUntil: number, now = Date.now()) {
  const minutes = Math.max(1, Math.ceil((mutedUntil - now) / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

/** "Ana is typing…", "Ana and Ben are typing…", "Ana and Ben and others are typing…" */
export function typingLabel(names: readonly string[]) {
  if (!names.length) return null;
  const shown = names.slice(0, 2).join(" and ");
  const verb = names.length > 2 ? " and others are" : names.length === 1 ? " is" : " are";
  return `${shown}${verb} typing…`;
}
