import { notificationsQueries } from "@/lib/tab-queries";
import { useAppActive } from "@/lib/use-app-active";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Inbox } from "lucide-react-native";
import { useMutation, useQuery } from "@/lib/convex-react";
import { AppHeader } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { CompactList, Empty, RowGroup } from "@/components/ui";
import { NOTIFICATION_INSET, NotificationRow, useNotificationClubs, type InboxNotification } from "@/features/notifications/notification-row";
import { openAppHref } from "@/lib/deep-links";
import { dismissPresentedNotificationsThrough } from "@/lib/push";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import {
  INBOX_FILTER_LABELS,
  INBOX_FILTERS,
  inboxDays,
  matchesInboxFilter,
  type InboxEntry,
  type InboxFilter,
} from "~/apps/shared/notification-inbox";

export default function NotificationsScreen() {
  const inboxQuery = notificationsQueries.inbox();
  const notifications = useQuery(inboxQuery.query, inboxQuery.args);
  const markRead = useMutation(api.notifications.inbox.markRead);
  // `acknowledgeInbox` is deliberately server-batched against a fixed cutoff;
  // a device must never clear an alert that arrived after it opened the inbox.
  const acknowledgeInbox = useMutation(api.notifications.inbox.acknowledgeInbox);
  const refreshControl = usePullToRefresh();
  const clubs = useNotificationClubs();
  const [isFocused, setIsFocused] = useState(false);
  const isActive = useAppActive();
  const acknowledgedUnreadKeyRef = useRef<string | null>(null);
  const acknowledgedThisFocusRef = useRef(false);
  const acknowledgingRef = useRef(false);
  const [acknowledgementRevision, setAcknowledgementRevision] = useState(0);
  const [filter, setFilter] = useState<InboxFilter>("all");
  const unreadKey = (notifications ?? []).filter((item) => !item.isRead).map((item) => item.id).join(",");
  // Opening the inbox marks everything read, so remember what was new to keep its dot for this visit.
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(() => new Set());
  const arrived = unreadKey ? unreadKey.split(",").filter((id) => !newIds.has(id)) : [];
  if (arrived.length) setNewIds(new Set([...newIds, ...arrived]));
  const days = useMemo(
    () => inboxDays((notifications ?? []).filter((item) => matchesInboxFilter(item.category, filter))),
    [notifications, filter],
  );

  useFocusEffect(
    useCallback(() => {
      acknowledgedUnreadKeyRef.current = null;
      acknowledgedThisFocusRef.current = false;
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );

  useEffect(() => {
    if (!isFocused || !isActive || notifications === undefined) {
      return;
    }
    if (!unreadKey && acknowledgedThisFocusRef.current) return;
    if (acknowledgedUnreadKeyRef.current === unreadKey) return;
    if (acknowledgingRef.current) return;
    acknowledgedUnreadKeyRef.current = unreadKey;
    acknowledgingRef.current = true;

    let cancelled = false;
    let acknowledged = false;
    void acknowledgeInbox({})
      .then(async ({ cutoff }) => {
        acknowledged = true;
        acknowledgedThisFocusRef.current = true;
        if (!cancelled) {
          await dismissPresentedNotificationsThrough(cutoff);
        }
      })
      .catch(() => {
        acknowledgedUnreadKeyRef.current = null;
        // The inbox remains visibly unread and a later focus/data update can
        // retry. Automatic acknowledgement should not interrupt browsing.
      })
      .finally(() => {
        acknowledgingRef.current = false;
        if (!cancelled && acknowledged) {
          setAcknowledgementRevision((value) => value + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [acknowledgeInbox, acknowledgementRevision, isActive, isFocused, notifications, unreadKey]);

  function openEntry(entry: InboxEntry<InboxNotification>) {
    setNewIds(new Set([...newIds].filter((id) => !entry.ids.includes(id as InboxNotification["id"]))));
    if (!entry.isRead) void markRead({ ids: entry.ids });
    openAppHref(entry.item.href);
  }

  return (
    <Screen
      header={
        <AppHeader
          menu={{
            label: "Choose which notifications to see",
            value: filter,
            onChange: setFilter,
            options: INBOX_FILTERS.map((value) => ({ value, label: INBOX_FILTER_LABELS[value], title: value === "all" ? "Notifications" : undefined })),
          }}
        />
      }
      refreshControl={refreshControl}
      contentContainerStyle={{ gap: spacing.lg }}
    >
      <DataBoundary data={notifications} emptyTitle="No notifications yet">
        {() =>
          days.length ? days.map((day) => (
            <RowGroup key={day.key} title={day.label}>
              <CompactList density="default" separation="leading" leadingWidth={NOTIFICATION_INSET}>
                {day.entries.map((entry) => (
                  <NotificationRow
                    key={entry.item.id}
                    entry={entry}
                    groupedByDay
                    isNew={entry.ids.some((id) => newIds.has(id))}
                    clubs={clubs}
                    onPress={() => openEntry(entry)}
                  />
                ))}
              </CompactList>
            </RowGroup>
          )) : <Empty title={`Nothing in ${INBOX_FILTER_LABELS[filter]}`} icon={Inbox} />
        }
      </DataBoundary>
    </Screen>
  );
}
