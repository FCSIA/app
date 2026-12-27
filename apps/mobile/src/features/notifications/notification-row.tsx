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
import { Avatar, CompactListItem, Txt } from "@/components/ui";
import { useQuery } from "@/lib/convex-react";
import { useClock } from "@/lib/clock";
import { shortDate } from "@/lib/format";
import { clubsQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { radii } from "@/lib/tokens";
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

export type NotificationClubs = ReadonlyMap<string, { name: string }>;

/** This person's clubs by id, for notification context. */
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

  const description = [context, detail].filter(Boolean).join(" · ");
  const leading = item.person?.avatarUrl ? (
    <Avatar person={item.person} size={PICTURE} />
  ) : (
    <View style={{ width: PICTURE, height: PICTURE, borderRadius: radii.pill, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
      <Icon size={18} color={color("foreground")} strokeWidth={1.75} />
    </View>
  );

  return (
    <CompactListItem
      density="default"
      title={title}
      titleNumberOfLines={2}
      detail={description}
      detailNumberOfLines={2}
      leading={leading}
      state={isNew ? "unread" : "default"}
      accessibilityLabel={[isNew ? "New" : null, inboxCategoryLabel(item.category), title, description, count > 1 ? `${count} times` : null, date, time].filter(Boolean).join(", ")}
      navigation
      onPress={onPress}
      trailing={
        <View style={{ alignSelf: "flex-start", alignItems: "flex-end", flexShrink: 0 }}>
          <Txt variant="caption" tone="muted" numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>
            {time.replace(" ", "\u00a0")}
          </Txt>
          {date ? <Txt variant="caption" tone="muted" numberOfLines={1}>{date}</Txt> : null}
          {count > 1 ? <Txt variant="caption" tone="muted">{count}×</Txt> : null}
        </View>
      }
    />
  );
}
