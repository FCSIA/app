import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { Avatar, Card, ClubAvatar, IaLoadingMark, PressableScale, Section, Txt } from "@/components/ui";
import { useCourseTitle } from "@/features/calendar/use-course-title";
import { useClock } from "@/lib/clock";
import { shortDate, timeAgo } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { calendarDisplayDate } from "~/apps/shared/calendar-date";

/** Every section's link reads the same on screen; `label` tells VoiceOver which one it is. */
export function SectionLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={12}
      style={{ minHeight: 20, justifyContent: "center", paddingLeft: spacing.sm }}
    >
      <Txt variant="label">See all</Txt>
    </PressableScale>
  );
}

export function HomeSurface({ children }: { children: ReactNode }) {
  return (
    <Card style={{ padding: 0, paddingHorizontal: layout.cardPadding, overflow: "hidden" }}>
      {children}
    </Card>
  );
}

/** The width of a row's picture or date, so the text beside it lines up from row to row. */
const PICTURE = 40;

export function HomeRow({
  title,
  subtitle,
  ago,
  value,
  leading,
  leadingWidth = PICTURE,
  divider = false,
  dimmed = false,
  titleLines = 1,
  lines = 1,
  unread = false,
  trailing,
  onPress,
  accessibilityLabel,
}: {
  title: string;
  /** A second line, for something the title does not say. */
  subtitle?: string;
  /** How long ago, across from the title. */
  ago?: string;
  /** What the row is about in a few characters, across from the title, such as a class time. */
  value?: string;
  leading?: ReactNode;
  leadingWidth?: number;
  divider?: boolean;
  /** Fades a row that is over, such as a finished class. */
  dimmed?: boolean;
  titleLines?: number;
  /** How many lines the text under the title may use. */
  lines?: number;
  /** Puts a dot beside the title. */
  unread?: boolean;
  /** Replaces the arrow. `null` leaves it out. */
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { color } = useTheme();
  const opacity = dimmed ? 0.5 : 1;
  const content = (
    <View
      style={{
        minHeight: layout.rowMinHeight,
        flexDirection: "row",
        // A picture sits beside the first line of a message, and in the middle of anything shorter.
        alignItems: leading && subtitle && lines > 1 ? "flex-start" : "center",
        gap: spacing.md,
        paddingVertical: layout.rowPadding,
      }}
    >
      {divider ? (
        <View style={{ position: "absolute", top: 0, right: 0, left: leading ? leadingWidth + spacing.md : 0, height: StyleSheet.hairlineWidth, backgroundColor: color("border") }} />
      ) : null}
      {leading ? <View style={{ opacity }}>{leading}</View> : null}
      <View style={{ flex: 1, gap: layout.textGap, opacity }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.sm }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Txt numberOfLines={titleLines} style={{ flexShrink: 1, fontWeight: subtitle || unread ? "600" : "500" }}>{title}</Txt>
            {unread ? <View style={{ width: 6, height: 6, borderRadius: radii.pill, backgroundColor: color("primary") }} /> : null}
          </View>
          {ago ? <Txt variant="caption" tone="muted">{ago}</Txt> : null}
        </View>
        {subtitle ? <Txt prose variant="label" numberOfLines={lines} style={{ fontWeight: "400" }}>{subtitle}</Txt> : null}
      </View>
      {value ? <Txt variant="label" style={{ opacity, fontWeight: "400", fontVariant: ["tabular-nums"] }}>{value}</Txt> : null}
      {trailing !== undefined ? trailing : (onPress ? <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} /> : null)}
    </View>
  );

  if (!onPress) return content;
  return (
    <PressableScale
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="link"
      onPress={onPress}
    >
      {content}
    </PressableScale>
  );
}

/** The day something happens, as a small calendar page, so the row does not have to spell it out. */
export function DateMark({ date }: { date: number }) {
  const { color } = useTheme();
  const [month, day] = shortDate(date).split(" ");
  return (
    <View
      accessible
      accessibilityLabel={shortDate(date)}
      style={{ width: PICTURE, height: PICTURE, borderRadius: radii.pill, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}
    >
      <Txt maxFontSizeMultiplier={1} style={{ fontSize: 10, lineHeight: 12, fontWeight: "600" }}>{month}</Txt>
      <Txt maxFontSizeMultiplier={1} style={{ fontSize: 15, lineHeight: 17, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{day}</Txt>
    </View>
  );
}

export function HomeEmpty({ text }: { text: string }) {
  return (
    <View style={{ minHeight: layout.rowMinHeight, justifyContent: "center", paddingVertical: spacing.md }}>
      <Txt>{text}</Txt>
    </View>
  );
}

export function HomeSkeleton() {
  return (
    <View style={{ paddingVertical: spacing.lg, alignItems: "center", justifyContent: "center" }}>
      <IaLoadingMark size="sm" />
    </View>
  );
}

type AnnouncementCards = FunctionReturnType<typeof api.announcements.feed.list>;
type UpcomingEntries = FunctionReturnType<typeof api.events.calendar.list>;

/** Unread and pinned announcements with who they are from. Left out once everything is read. */
export function AnnouncementsWidget({ cards }: { cards: AnnouncementCards | undefined }) {
  if (!cards?.length) return null;
  return (
    <Section
      title="Announcements"
      action={<SectionLink label="See all announcements" onPress={() => router.push("/announcements")} />}
    >
      <HomeSurface>
        {cards.slice(0, 3).map((item, index) => (
          <HomeRow
            key={item._id}
            divider={index > 0}
            leading={item.club ? <ClubAvatar id={item.club._id} name={item.club.name} size={PICTURE} /> : <Avatar person={item.author} size={PICTURE} />}
            title={item.title}
            titleLines={3}
            ago={timeAgo(item.createdAt)}
            subtitle={item.body}
            lines={2}
            trailing={null}
            onPress={() => router.push(`/announcements/${item._id}`)}
          />
        ))}
      </HomeSurface>
    </Section>
  );
}

export function ComingUpWidget({ entries }: { entries: UpcomingEntries | undefined }) {
  const clock = useClock();
  const courseTitle = useCourseTitle();
  if (!entries?.length) return null;
  return (
    <Section
      title="Coming up"
      action={<SectionLink label="See all events" onPress={() => router.push("/calendar?view=events")} />}
    >
      <HomeSurface>
        {entries.slice(0, 3).map((entry, index) => {
          const { title, course } = courseTitle(entry);
          return (
            <HomeRow
              key={entry._id}
              divider={index > 0}
              leading={<DateMark date={entry.allDay ? calendarDisplayDate(entry.startAt, entry.source === "EXTERNAL").getTime() : entry.startAt} />}
              title={title}
              titleLines={2}
              subtitle={[entry.allDay ? null : clock.time(entry.startAt), course ?? entry.location].filter(Boolean).join(" · ")}
              trailing={null}
              onPress={() => "eventId" in entry && entry.eventId
                ? router.push(`/events/${entry.eventId}`)
                : router.push(entry.source === "FLEX_FRIDAY" ? "/flex-friday" : "/calendar?view=month")}
            />
          );
        })}
      </HomeSurface>
    </Section>
  );
}
