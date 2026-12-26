'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { filterBySearchQuery } from '@/lib/search';
import { AppShell } from '@/components/layout/AppShell';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, usePaginatedQuery } from '@/lib/convex-react';
import { api } from '~/apps/convex/src/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { format } from 'date-fns';
import {
  AtSign,
  Bell,
  ClipboardList,
  Hash,
  Inbox,
  KeyRound,
  Megaphone,
  MessageSquareWarning,
  Presentation,
  Reply,
  SearchX,
  Settings,
  Shield,
  Ticket,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { PageFrame } from '@/components/layout/page-frame';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { SearchInput } from '@/components/ui/search';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Skeleton } from '@/components/ui/skeleton';
import { NotificationSettingsPanel } from '@/components/notifications/notification-settings-panel';
import {
  INBOX_FILTER_LABELS,
  INBOX_FILTERS,
  inboxCategoryLabel,
  inboxDays,
  inboxText,
  matchesInboxFilter,
  type InboxEntry,
  type InboxFilter,
} from '~/apps/shared/notification-inbox';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Elevated } from '@/lib/elevated';
import { dismissAcknowledgedWebNotifications } from '@/lib/push-notifications';
import type { NotificationCategory } from '~/apps/convex/src/validators';

const CATEGORY_ICONS: Record<NotificationCategory, LucideIcon> = {
  SCHOOL_ANNOUNCEMENT: Megaphone,
  CLUB_ANNOUNCEMENT: Megaphone,
  CLUB_JOIN_REQUEST: UserPlus,
  CLUB_CHANNEL_MESSAGE: Hash,
  CLUB_CHANNEL_MENTION: AtSign,
  CLUB_CHANNEL_TAG_MENTION: AtSign,
  CLUB_CHANNEL_THREAD: Reply,
  EVENT: Ticket,
  FLEX_FRIDAY: Presentation,
  CONTENT_MODERATED: Shield,
  FEEDBACK: MessageSquareWarning,
  FRIEND_REQUEST: UsersRound,
  FRIEND_SCHEDULE_CHANGE: ClipboardList,
  ACCOUNT_SECURITY: KeyRound,
};

function NotificationListSkeleton() {
  return (
    <div>
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="flex gap-4 border-b border-border/60 py-4 last:border-b-0"
        >
          <Skeleton className="mt-1 size-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex items-center gap-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="mb-2 h-4 w-3/4" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

type Notification = FunctionReturnType<
  typeof api.notifications.inbox.listPage
>['page'][number];

function NotificationRow({
  entry,
  isNew,
  onOpen,
}: {
  entry: InboxEntry<Notification>;
  isNew: boolean;
  onOpen: () => void;
}) {
  const { item, count } = entry;
  const { title, detail } = inboxText(item);
  const Icon = CATEGORY_ICONS[item.category] ?? Bell;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-hover focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#6B97FF]"
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full bg-muted',
          isNew ? 'text-primary-ink' : 'text-muted-foreground',
        )}
        title={inboxCategoryLabel(item.category)}
      >
        <Icon className="size-[18px]" aria-label={inboxCategoryLabel(item.category)} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate text-sm leading-5 text-foreground',
            isNew && 'font-semibold',
          )}
        >
          {title}
        </span>
        {detail ? (
          <span className="block truncate text-[13px] leading-5 text-muted-foreground">
            {detail}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 text-xs tabular-nums text-muted-foreground">
        <time dateTime={item.createdAt}>
          {format(new Date(item.createdAt), 'h:mm a')}
        </time>
        {isNew ? (
          <span className="size-2 rounded-full bg-primary" role="img" aria-label="New" />
        ) : count > 1 ? (
          <span aria-label={`${count} times`}>{count}×</span>
        ) : null}
      </span>
    </button>
  );
}

export default function NotificationsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const activeTab =
    searchParams?.get('tab') === 'settings' ? 'settings' : 'inbox';
  const destinationHref = (tab: 'inbox' | 'settings') => {
    const params = new URLSearchParams(searchParams?.toString());
    params.set('tab', tab);
    return `/notifications?${params.toString()}`;
  };
  const [documentVisible, setDocumentVisible] = useState(true);
  const deferredSearch = useDeferredValue(search);
  const acknowledgeInbox = useMutation(
    api.notifications.inbox.acknowledgeInbox,
  );
  const markRead = useMutation(api.notifications.inbox.markRead);
  const acknowledgingKeyRef = useRef<string | null>(null);
  const pendingDismissalRef = useRef<{
    cutoff: number;
    deliveryIds: Set<string>;
  } | null>(null);
  const mountedRef = useRef(true);
  const [acknowledging, setAcknowledging] = useState(false);
  const [dismissalRevision, setDismissalRevision] = useState(0);

  const {
    results: notifications,
    status: notificationsStatus,
    loadMore: loadMoreNotifications,
  } = usePaginatedQuery(
    api.notifications.inbox.listPage,
    {},
    { initialNumItems: 50 },
  );
  const isLoading = notificationsStatus === 'LoadingFirstPage';

  useEffect(() => {
    const syncVisibility = () =>
      setDocumentVisible(document.visibilityState === 'visible');
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () =>
      document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // A failed acknowledgement may retry after the user leaves and returns to
  // the Inbox, but never continuously for the same visible snapshot.
  useEffect(() => {
    if (!documentVisible || activeTab !== 'inbox')
      acknowledgingKeyRef.current = null;
  }, [activeTab, documentVisible]);

  const filteredNotifications = useMemo(
    () =>
      filterBySearchQuery(
        notifications.filter((notification) =>
          matchesInboxFilter(notification.category, filter),
        ),
        deferredSearch,
        (notification) => [
          notification.title,
          notification.body,
          inboxCategoryLabel(notification.category),
        ],
      ),
    [notifications, deferredSearch, filter],
  );

  const days = useMemo(() => inboxDays(filteredNotifications), [filteredNotifications]);

  function openEntry(entry: InboxEntry<Notification>) {
    setNewIds((current) => new Set([...current].filter((id) => !entry.ids.some((own) => own === id))));
    if (!entry.isRead) void markRead({ ids: entry.ids });
    router.push(entry.item.href);
  }

  const hasQuery = deferredSearch.trim().length > 0;
  const unreadKey = notifications
    .filter((notification) => !notification.isRead)
    .map((notification) => notification.id)
    .join(',');
  // Opening the inbox marks everything read, so remember what was new to keep its dot for this visit.
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(() => new Set());
  const arrived = unreadKey
    ? unreadKey.split(',').filter((id) => !newIds.has(id))
    : [];
  if (arrived.length) setNewIds(new Set([...newIds, ...arrived]));

  useEffect(() => {
    if (
      activeTab !== 'inbox' ||
      isLoading ||
      !documentVisible ||
      !unreadKey ||
      acknowledging
    )
      return;
    if (acknowledgingKeyRef.current === unreadKey) return;

    acknowledgingKeyRef.current = unreadKey;
    setAcknowledging(true);
    const acknowledgedDeliveryIds = new Set(unreadKey.split(','));
    void acknowledgeInbox({})
      .then(({ cutoff }) => {
        pendingDismissalRef.current = {
          cutoff,
          deliveryIds: acknowledgedDeliveryIds,
        };
        if (mountedRef.current) setDismissalRevision((current) => current + 1);
      })
      // Keep this exact snapshot acknowledged after a failure too: retrying a
      // failing mutation on every render would create a request loop. A new
      // visible delivery has a new key and gets its own acknowledgement.
      .catch(() => undefined)
      .finally(() => {
        if (mountedRef.current) setAcknowledging(false);
      });
  }, [
    acknowledgeInbox,
    acknowledging,
    activeTab,
    documentVisible,
    isLoading,
    unreadKey,
  ]);

  useEffect(() => {
    const pending = pendingDismissalRef.current;
    if (!pending) return;

    // The acknowledgement may continue in server-side batches. Close only
    // notifications whose rows have already appeared as read reactively.
    const readDeliveryIds = new Set(
      notifications
        .filter((notification) => notification.isRead)
        .map((notification) => notification.id),
    );
    const acknowledgedDeliveryIds = new Set(
      [...pending.deliveryIds].filter((id) =>
        readDeliveryIds.has(id as Notification['id']),
      ),
    );
    if (acknowledgedDeliveryIds.size === 0) return;

    for (const id of acknowledgedDeliveryIds) pending.deliveryIds.delete(id);
    if (pending.deliveryIds.size === 0) pendingDismissalRef.current = null;
    void dismissAcknowledgedWebNotifications(
      pending.cutoff,
      acknowledgedDeliveryIds,
    );
  }, [dismissalRevision, notifications]);

  return (
    <AppShell
      pageNavigation={{
        parentHref: '/notifications',
        label: 'Notifications',
        items: [
          {
            href: destinationHref('inbox'),
            label: 'Inbox',
            icon: Inbox,
            isActive: activeTab === 'inbox',
          },
          {
            href: destinationHref('settings'),
            label: 'Settings',
            icon: Settings,
            isActive: activeTab === 'settings',
          },
        ],
      }}
      headerSlot={
        <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
          {activeTab === 'inbox' ? 'Inbox' : 'Notification settings'}
        </h1>
      }
    >
      <PageFrame className="pt-0">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
          {activeTab === 'inbox' ? (
            <section aria-label="Notification inbox">
              <div>
                <section className="min-w-0">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <ToggleGroup
                      type="single"
                      value={filter}
                      onValueChange={(value) => {
                        if (value) setFilter(value as InboxFilter);
                      }}
                      aria-label="Filter notifications"
                      className="flex-wrap justify-start"
                    >
                      {INBOX_FILTERS.map((value) => (
                        <ToggleGroupItem key={value} value={value}>
                          {INBOX_FILTER_LABELS[value]}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                    <Button variant="ghost" size="sm" onClick={() => {
                      void acknowledgeInbox({}).then(({ cutoff }) => {
                        pendingDismissalRef.current = { cutoff, deliveryIds: new Set(unreadKey ? unreadKey.split(',') : []) };
                        setDismissalRevision((current) => current + 1);
                        setNewIds(new Set());
                      }).catch(() => toast({ title: 'Could not mark notifications as read', variant: 'destructive' }));
                    }}>
                      Mark all as read
                    </Button>
                    <SearchInput
                      value={search}
                      onValueChange={setSearch}
                      placeholder="Search notifications"
                      className="w-full sm:w-64"
                    />
                  </div>

                  {isLoading ? (
                    <NotificationListSkeleton />
                  ) : filteredNotifications.length === 0 ? (
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          {hasQuery ? <SearchX /> : <Inbox />}
                        </EmptyMedia>
                        <EmptyTitle>
                          {hasQuery
                            ? 'No matches'
                            : filter === 'all'
                              ? "You're all caught up"
                              : `Nothing in ${INBOX_FILTER_LABELS[filter]}`}
                        </EmptyTitle>
                        <EmptyDescription>
                          {hasQuery
                            ? notificationsStatus === 'Exhausted' ? 'Try a different title, message, or category.' : `Only the latest ${notifications.length} were searched. Load more to go further back.`
                            : 'New updates will appear here when they need attention.'}
                        </EmptyDescription>
                      </EmptyHeader>
                      {hasQuery ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSearch('')}
                        >
                          Clear search
                        </Button>
                      ) : null}
                    </Empty>
                  ) : (
                    <div className="space-y-6">
                      {days.map((day) => (
                        <section key={day.key} aria-label={day.label}>
                          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">
                            {day.label}
                          </h2>
                          <Elevated offset={1} className="overflow-hidden rounded-xl">
                            <ul className="divide-y divide-border/60">
                              {day.entries.map((entry) => (
                                <li key={entry.item.id}>
                                  <NotificationRow
                                    entry={entry}
                                    isNew={entry.ids.some((id) => newIds.has(id))}
                                    onOpen={() => openEntry(entry)}
                                  />
                                </li>
                              ))}
                            </ul>
                          </Elevated>
                        </section>
                      ))}
                    </div>
                  )}

                  {!isLoading && notificationsStatus !== 'Exhausted' ? (
                    <div className="mt-4 flex justify-center">
                      <Button
                        variant="tertiary"
                        onClick={() => loadMoreNotifications(50)}
                        loading={notificationsStatus === 'LoadingMore'}
                        disabled={notificationsStatus !== 'CanLoadMore'}
                      >
                        Load more
                      </Button>
                    </div>
                  ) : null}
                </section>
              </div>
            </section>
          ) : (
            <section aria-label="Notification settings" className="max-w-4xl">
              <NotificationSettingsPanel />
            </section>
          )}
        </div>
      </PageFrame>
    </AppShell>
  );
}
