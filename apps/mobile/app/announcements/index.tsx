import { useMemo, useState } from "react";
import { View } from "react-native";
import { ChevronDown, ChevronUp, Plus, Search } from "lucide-react-native";
import { AnnouncementCard } from "@/components/announcement-card";
import { AppHeader } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Button, Empty, IconButton, Txt, SkeletonPosts } from "@/components/ui";
import { ComposeAnnouncementSheet } from "@/features/announcements/compose-sheet";
import {
  announcementSections,
  filterAnnouncements,
  type AnnouncementFilter,
} from "@/features/announcements/model";
import { useAnnouncementFeedClock } from "@/features/announcements/use-announcement-feed-clock";
import { useCurrentUser } from "@/lib/auth";
import { usePaginatedQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";
import { api } from "~/apps/convex/src/_generated/api";
import { ANNOUNCEMENT_AUTHOR_ROLES, hasAnyRole } from "~/apps/shared/roles";

const EMPTY_TITLES = {
  all: "No announcements yet",
  unread: "You’re all caught up",
  saved: "No saved announcements",
} satisfies Record<AnnouncementFilter, string>;

export default function AnnouncementsScreen() {
  const user = useCurrentUser();
  const [filter, setFilter] = useState<AnnouncementFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [composing, setComposing] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const refreshControl = usePullToRefresh();
  const now = useAnnouncementFeedClock(3_600_000);
  const facets = { bookmarkedOnly: filter === "saved" || undefined, unreadOnly: filter === "unread" || undefined, now };
  const feed = usePaginatedQuery(api.announcements.feed.listPage, facets, { initialNumItems: 30 });
  const pinned = usePaginatedQuery(api.announcements.feed.listPinnedPage, facets, { initialNumItems: 30 });
  const sections = useMemo(() => {
    const inFeed = new Set(feed.results.map((item) => item._id));
    const all = [...pinned.results.filter((item) => !inFeed.has(item._id)), ...feed.results];
    return announcementSections(filterAnnouncements(all, filter, searchQuery));
  }, [feed.results, pinned.results, filter, searchQuery]);
  const isLoading = feed.status === "LoadingFirstPage" || pinned.status === "LoadingFirstPage";
  const hasSearch = searchQuery.trim().length > 0;

  return (
    <>
      <Screen
        header={
          <AppHeader
            title="Announcements"
            menu={{
              label: "Choose which announcements to see",
              value: filter,
              onChange: setFilter,
              options: [
                { value: "all", label: "All", title: "Announcements" },
                { value: "unread", label: "Unread" },
                { value: "saved", label: "Saved" },
              ],
            }}
            search={{ value: searchQuery, onChange: setSearchQuery, placeholder: "Search announcements" }}
            action={
              hasAnyRole(user, ANNOUNCEMENT_AUTHOR_ROLES) ? (
                <IconButton icon={Plus} label="New announcement" variant="ghost" onPress={() => setComposing(true)} />
              ) : undefined
            }
          />
        }
        refreshControl={refreshControl}
        contentContainerStyle={{ gap: spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <DataBoundary data={isLoading ? undefined : true} skeleton={<SkeletonPosts />}>
          {() =>
            sections.length ? (
              <View style={{ gap: spacing.xl }}>
                {sections.map((section) => (
                  <View key={section.title} style={{ gap: 10 }}>
                    {sections.length > 1 || section.title !== "Latest" ? (
                      <Txt variant="section" accessibilityRole="header">{section.title}</Txt>
                    ) : null}
                    {section.items.map((item) => (
                      <AnnouncementCard key={item._id} announcement={item} />
                    ))}
                  </View>
                ))}
              </View>
            ) : (
              <Empty
                icon={hasSearch ? Search : undefined}
                title={hasSearch ? "No announcements found" : EMPTY_TITLES[filter]}
              />
            )
          }
        </DataBoundary>
        {feed.status === "CanLoadMore" || feed.status === "LoadingMore" ? (
          <Button
            title={feed.results.length ? "Load more" : "Check older announcements"}
            variant="ghost"
            loading={feed.status === "LoadingMore"}
            onPress={() => feed.loadMore(30)}
          />
        ) : null}
        {isLoading || filter !== "all" ? null : (
          <Button
            title={showPast ? "Hide past announcements" : "Past announcements"}
            icon={showPast ? ChevronUp : ChevronDown}
            size="sm"
            variant="ghost"
            onPress={() => setShowPast((current) => !current)}
          />
        )}
        {showPast && filter === "all" ? <PastAnnouncements now={now} query={searchQuery} /> : null}
      </Screen>
      <ComposeAnnouncementSheet open={composing} onClose={() => setComposing(false)} />
    </>
  );
}

/** Older, ended, archived and declined announcements this person may still read. */
function PastAnnouncements({ now, query }: { now: number; query: string }) {
  const older = usePaginatedQuery(api.announcements.feed.listPage, { archived: true, now }, { initialNumItems: 20 });
  const archived = usePaginatedQuery(api.announcements.feed.listPastStatusPage, { status: "ARCHIVED", now }, { initialNumItems: 20 });
  const declined = usePaginatedQuery(api.announcements.feed.listPastStatusPage, { status: "REJECTED", now }, { initialNumItems: 20 });
  const ended = usePaginatedQuery(api.announcements.feed.listPastStatusPage, { status: "ACTIVE", now }, { initialNumItems: 20 });
  const pages = [ended, archived, declined, older];
  const byId = new Map(pages.flatMap((page) => page.results).map((item) => [item._id, item]));
  const items = filterAnnouncements(
    [...byId.values()].sort((left, right) => right.createdAt - left.createdAt),
    "all",
    query,
  );
  const more = pages.filter((page) => page.status === "CanLoadMore");
  const isLoading = pages.some((page) => page.status === "LoadingFirstPage");

  return (
    <DataBoundary data={isLoading ? undefined : items} emptyTitle="No past announcements" skeleton={<SkeletonPosts count={2} />}>
      {(past) => (
        <View style={{ gap: 6 }}>
          {past.map((item) => (
            <AnnouncementCard key={item._id} announcement={item} />
          ))}
          {more.length ? <Button title="Load more" variant="ghost" onPress={() => more.forEach((page) => page.loadMore(20))} /> : null}
        </View>
      )}
    </DataBoundary>
  );
}
