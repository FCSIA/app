import { useDeferredValue, useState, type ComponentProps } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { BookOpen, Hash, History, Megaphone, Search, Ticket } from "lucide-react-native";
import { appMenuSections, isTabItem } from "@/components/app-menu-items";
import { Screen } from "@/components/screen";
import {
  Avatar, ClubAvatar,
  CompactSearchField,
  Button,
  Empty,
  ListRow,
  RowGroup,
} from "@/components/ui";
import { useAnnouncementFeedClock } from "@/features/announcements/use-announcement-feed-clock";
import { useRecentSearches } from "@/features/search/use-recent-searches";
import { PersonSheet, type SheetPerson } from "@/features/friends/person-sheet";
import { canAccessAdminWorkspace, canReviewFeedback, useCurrentUser } from "@/lib/auth";
import { useQuery } from "@/lib/convex-react";
import { shortDate } from "@/lib/format";
import { goBack, openPage } from "@/lib/open-page";
import { matchesWords } from "@/lib/search-match";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { isStudent } from "~/apps/shared/roles";
import { displayName, nameSearchValues } from "~/apps/shared/user-name";

const PER_GROUP = 6;

type Result = ComponentProps<typeof ListRow> & { key: string };

/** One search box for pages, people, clubs, channels, announcements, events and courses. */
export default function SearchScreen() {
  const user = useCurrentUser();
  const now = useAnnouncementFeedClock(3_600_000);
  const [query, setQuery] = useState("");
  const [person, setPerson] = useState<SheetPerson | null>(null);
  const search = useDeferredValue(query.trim());
  const isSearching = search.length >= 2;
  const { recent, remember, clear } = useRecentSearches();

  const found = useQuery(api.search.global.palette, isSearching ? { search } : "skip");
  const clubs = useQuery(api.clubs.management.getAll, {});
  const announcements = useQuery(api.announcements.feed.list, { now });
  const events = useQuery(api.events.events.list, {});
  const courses = useQuery(api.courses.catalog.list, isSearching ? { q: search, limit: PER_GROUP } : "skip");

  const matches = (...values: (string | null | undefined)[]) => matchesWords(search, ...values);
  const open = (href: Href) => () => router.push(href);
  const { top, groups } = appMenuSections({ isStudent: isStudent(user), canAdmin: canAccessAdminWorkspace(user), canReviewFeedback: canReviewFeedback(user) });
  const pages = [
    ...top,
    ...groups.flatMap((group) => group.items),
  ].filter((page) => (isSearching ? matches(page.label, page.keywords) : !isTabItem(page)));

  const sections: { title: string; items: Result[] }[] = [
    {
      title: "Pages",
      items: pages.map((page) => ({ key: page.label, title: page.label, icon: page.icon, onPress: () => openPage(page.href) })),
    },
    ...(isSearching
      ? [
          {
            title: "People",
            items: (found?.people ?? []).slice(0, PER_GROUP).map((entry) => ({
              key: entry._id,
              title: displayName(entry),
              leading: <Avatar person={entry} size={36} />,
              onPress: () => setPerson(entry),
            })),
          },
          {
            title: "Clubs",
            items: (clubs ?? [])
              .filter((club) => matches(club.name, club.description))
              .sort((a, b) => Number(matches(b.name)) - Number(matches(a.name)))
              .slice(0, PER_GROUP).map((club) => ({
              key: club._id,
              title: club.name,
              leading: <ClubAvatar id={club._id} uri={club.logoUrl} name={club.name} size={36} />,
              onPress: open(`/clubs/${club._id}`),
            })),
          },
          {
            title: "Channels",
            // A club's own result already leads to its channels, so its name alone does not list them all.
            items: (found?.channels ?? []).filter((channel) => search.split(/\s+/).some((word) => matchesWords(word, channel.name))).slice(0, PER_GROUP).map((channel) => ({
              key: channel._id,
              title: channel.name,
              value: channel.club.name,
              icon: Hash,
              onPress: open(`/clubs/${channel.club._id}/channels/${channel._id}`),
            })),
          },
          {
            title: "Announcements",
            items: (announcements ?? [])
              .filter((item) => matches(item.title, item.body, item.club?.name, ...nameSearchValues(item.author)))
              .slice(0, PER_GROUP)
              .map((item) => ({
                key: item._id,
                title: item.title,
                titleLines: 2,
                value: shortDate(item.createdAt),
                icon: Megaphone,
                onPress: open(`/announcements/${item._id}`),
              })),
          },
          {
            title: "Events",
            items: (events ?? []).filter((event) => matches(event.title, event.description, event.location, event.club?.name)).slice(0, PER_GROUP).map((event) => ({
              key: event._id,
              title: event.title,
              titleLines: 2,
              value: shortDate(event.startAt),
              icon: Ticket,
              onPress: open(`/events/${event._id}`),
            })),
          },
          {
            title: "Courses",
            items: (courses ?? []).slice(0, PER_GROUP).map((course) => ({
              key: course.slug,
              title: course.title,
              icon: BookOpen,
              onPress: open(`/courses/${course.slug}`),
            })),
          },
        ]
      : []),
  ].filter((section) => section.items.length > 0);
  const isLoading = isSearching && (found === undefined || courses === undefined);

  return (
    <Screen
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      header={
        <View style={{ flexDirection: "row", minHeight: 44, alignItems: "center", gap: spacing.xs }}>
          <CompactSearchField
            accessibilityLabel="Search the app"
            containerStyle={{ flex: 1, width: undefined }}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            placeholder="People, clubs, events…"
            returnKeyType="search"
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery("")}
          />
          <Button title="Cancel" accessibilityLabel="Close search" size="sm" variant="ghost" onPress={goBack} />
        </View>
      }
    >
      {!query.trim() && recent.length ? (
        <RowGroup title="Recent" action={<Button title="Clear" accessibilityLabel="Clear recent searches" size="sm" variant="ghost" inset={0} onPress={clear} />}>
          {recent.map((item) => <ListRow key={item} icon={History} title={item} trailing={null} onPress={() => setQuery(item)} />)}
        </RowGroup>
      ) : null}
      {sections.map((section) => (
        <RowGroup key={section.title} title={section.title}>
          {section.items.map(({ key, onPress, ...item }) => (
            <ListRow
              key={key}
              {...item}
              onPress={() => {
                // Only a search that led somewhere is worth offering again.
                if (isSearching) remember(search);
                onPress?.();
              }}
            />
          ))}
        </RowGroup>
      ))}
      {!sections.length && !isLoading ? <Empty icon={Search} title="Nothing found" /> : null}
      <PersonSheet person={person} onClose={() => setPerson(null)} />
    </Screen>
  );
}
