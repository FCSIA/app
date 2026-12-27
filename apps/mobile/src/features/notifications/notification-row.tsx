import { View } from "react-native";
import type { FunctionReturnType } from "convex/server";
import {
  AtSign,
  Bell,
  CalendarClock,
  ClipboardCheck,
  Hash,
  KeyRound,
  Mail,
  Megaphone,
  MessageSquare,
  MessageSquareCheck,
  MessageSquareText,
  MessageSquareWarning,
  Presentation,
  Reply,
  Search,
  Shield,
  Tag,
  Ticket,
  UserPlus,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react-native";
import { Avatar, PressableScale, Txt } from "@/components/ui";
import { useQuery } from "@/lib/convex-react";
import { useClock } from "@/lib/clock";
import { shortDate } from "@/lib/format";
import { clubsQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import type { api } from "~/apps/convex/src/_generated/api";
import { inboxCategoryLabel, inboxFeedbackKind, inboxText, type InboxEntry } from "~/apps/shared/notification-inbox";
import type { NotificationCategory } from "~/apps/shared/notifications";

export type InboxNotification = FunctionReturnType<typeof api.notifications.inbox.list>[number];

const PICTURE = 40;

const CATEGORY_ICONS: Record<NotificationCategory, LucideIcon> = {
  SCHOOL_ANNOUNCEMENT: Megaphone,
  CLUB_ANNOUNCEMENT: Mail,
  CLUB_JOIN_REQUEST: UserPlus,
  CLUB_CHANNEL_MESSAGE: Hash,
  CLUB_CHANNEL_MENTION: AtSign,
  CLUB_CHANNEL_TAG_MENTION: Tag,
  CLUB_CHANNEL_THREAD: Reply,
  EVENT: Ticket,
  FLEX_FRIDAY: Presentation,
  CONTENT_MODERATED: Shield,
  FEEDBACK: MessageSquareWarning,
  FRIEND_REQUEST: UserRoundPlus,
  FRIEND_SCHEDULE_CHANGE: CalendarClock,
  ACCOUNT_SECURITY: KeyRound,
};

const FEEDBACK_ICONS: Record<ReturnType<typeof inboxFeedbackKind>, LucideIcon> = {
  submitted: MessageSquareText,
  review: Search,
  reply: MessageSquare,
  resolved: MessageSquareCheck,
  other: ClipboardCheck,
};

/** Where the lines between notifications start, under the text. */
export const NOTIFICATION_INSET = PICTURE;

export type NotificationClubs = ReadonlyMap<string, { name: string; logoUrl?: string | null }>;

/** This person's clubs by id, so a notification can wear its club's logo. */
export function useNotificationClubs(): NotificationClubs {
  const mine = clubsQueries.mine();
  const clubs = useQuery(mine.query, mine.args);
  return new Map((clubs?.clubs ?? []).map((club) => [club._id as string, club]));
}

/** The inbox day heading supplies the date. Standalone rows also show it. */
export function NotificationRow({ entry, isNew, clubs, onPress, groupedByDay = false }: { entry: InboxEntry<InboxNotification>; isNew: boolean; clubs: NotificationClubs; onPress: () => void; groupedByDay?: boolean }) {
  const { color } = useTheme();
  const { item, count } = entry;
  const clock = useClock();
  const time = clock.time(item.createdAt);
  const date = groupedByDay ? null : shortDate(item.createdAt);
  const { title, detail } = inboxText(item);
  const club = "clubId" in item.subject && item.subject.clubId ? clubs.get(item.subject.clubId) : undefined;
  const Icon = item.category === "FEEDBACK"
    ? FEEDBACK_ICONS[inboxFeedbackKind(item.title)]
    : CATEGORY_ICONS[item.category] ?? Bell;
  const context = club && ![title, detail].some((text) => text?.toLowerCase().includes(club.name.toLowerCase()))
    ? club.name
    : null;

  return (
    <PressableScale
      accessibilityLabel={[isNew ? "New" : null, inboxCategoryLabel(item.category), title, detail, context, count > 1 ? `${count} times` : null, date, time].filter(Boolean).join(", ")}
      onPress={onPress}
      style={{ minHeight: 68, paddingHorizontal: layout.cardPadding, paddingVertical: layout.rowPadding, flexDirection: "row", alignItems: "center", gap: spacing.md }}
    >
      {item.person?.avatarUrl ? (
        <Avatar person={item.person} size={PICTURE} />
      ) : (
        <View style={{ width: PICTURE, height: PICTURE, borderRadius: radii.pill, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
          <Icon size={18} color={color("foreground")} strokeWidth={1.75} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>
        <Txt numberOfLines={2} style={{ fontWeight: "600" }}>{title}</Txt>
        {context || detail ? (
          <Txt variant="label" tone="muted" numberOfLines={2} style={{ fontWeight: "400" }}>
            {[context, detail].filter(Boolean).join(" · ")}
          </Txt>
        ) : null}
      </View>
      <View style={{ alignSelf: "flex-start", alignItems: "flex-end", flexShrink: 0 }}>
        <Txt variant="caption" tone="muted" numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>
          {time.replace(" ", "\u00a0")}
        </Txt>
        {date ? <Txt variant="caption" tone="muted" numberOfLines={1}>{date}</Txt> : null}
        {count > 1 ? <Txt variant="caption" tone="muted">{count}×</Txt> : null}
      </View>
      {isNew ? <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: color("primary") }} /> : null}
    </PressableScale>
  );
}
