import type { ReactNode } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Badge, Button, Card, PressableScale, Progress, SchoolPhotoCard, Txt } from "@/components/ui";
import { BlockMark } from "@/features/schedule/period-badge";
import { staffHomeDay, studentHomeDay, type HomeDaySummary } from "@/features/dashboard/home-day";
import { HomeEmpty, HomeRow, HomeSkeleton, HomeSurface } from "@/features/dashboard/home-ui";
import {
  compactClockRange,
  countdownLabel,
  daysUntil,
  resolvedBlockTitle,
  resolvedDayBlocks,
  schoolDayLabel,
  schoolDayProgress,
  secondsUntil,
  type ScheduleBlock,
  type ScheduleDay,
} from "@/features/dashboard/schedule-day";
import type { SchoolDays } from "@/features/dashboard/use-school-days";
import type { AppUser } from "@/lib/auth";
import { getAppPersona } from "@/lib/persona";
import { useSecond } from "@/lib/use-minute";
import { layout, spacing } from "@/lib/tokens";
import { clockMinutes, formatClockTime, schoolDateKey } from "~/apps/shared/school-time";

/** Longer waits read better as a clock time than as a countdown. */
const COUNTDOWN_SECONDS = 120 * 60;

/** The overview on Home updates by the minute and links to the full schedule. */
export function HomeSchoolDayCard({ user, days, now, onPress }: {
  user: AppUser;
  days: SchoolDays;
  now: Date;
  onPress: () => void;
}) {
  const student = getAppPersona(user) === "student";
  const summarize = student ? studentHomeDay : staffHomeDay;
  const summary = days.today && summarize(days.today, days.upcoming, now, user.use24HourTime);
  return (
    <PressableScale accessibilityHint={student ? "Opens your schedule" : "Opens the bell schedule"} onPress={onPress}>
      <SchoolPhotoCard style={{ minHeight: 148, gap: spacing.sm }}>
        {summary ? <HomeDayHeadline summary={summary} /> : days.isOffline ? <HomeEmpty text="Reconnect to load the school day." /> : <HomeSkeleton />}
      </SchoolPhotoCard>
    </PressableScale>
  );
}

function HomeDayHeadline({ summary: { label, title, detail, countdown } }: { summary: HomeDaySummary }) {
  return (
    <>
      {label ? <Txt variant="label" style={{ fontWeight: "400" }}>{label}</Txt> : null}
      <Txt variant="title">{keepLastWord(title)}</Txt>
      {detail ? <Txt>{detail}</Txt> : null}
      {countdown ? <Txt variant="caption" tone="muted">{countdown}</Txt> : null}
    </>
  );
}

/** The class happening now and how long is left, how long to reach the next one, or when school starts next. */
export function SchoolDayCard({ user, days }: { user: AppUser; days: SchoolDays }) {
  const now = useSecond();
  const { today, upcoming } = days;
  const clock = (time: string) => formatClockTime(time, user.use24HourTime);

  if (!today) {
    return (
      <Card>
        {days.isOffline ? <HomeEmpty text="Reconnect to load your schedule." /> : <HomeSkeleton />}
      </Card>
    );
  }

  const { current, next, passing } = schoolDayProgress(today, now);
  const blocks = resolvedDayBlocks(today);

  if (current) {
    const left = secondsUntil(current.endTime, now);
    const length = Math.max(1, clockMinutes(current.endTime) - clockMinutes(current.startTime)) * 60;
    return (
      <Surface>
        <Headline
          live
          label={withPeriod("Now", current)}
          title={resolvedBlockTitle(current)}
          value={countdownLabel(left)}
          unit="left"
        />
        <Progress value={(1 - left / length) * 100} />
        <Footer
          left={next ? `Next: ${resolvedBlockTitle(next)}` : "Last class of the day"}
          right={next ? clock(next.startTime) : `Ends ${clock(current.endTime)}`}
        />
      </Surface>
    );
  }

  if (next) {
    const wait = secondsUntil(next.startTime, now);
    const soon = wait <= COUNTDOWN_SECONDS;
    return (
      <Surface>
        <Headline
          live={!!passing}
          label={withPeriod(passing ? "Get to class" : "First class", next)}
          title={resolvedBlockTitle(next)}
          value={soon ? countdownLabel(wait) : clock(next.startTime)}
          unit={soon ? (passing ? "to get there" : "to go") : undefined}
        />
        <Footer
          left={soon ? `Starts ${clock(next.startTime)}` : ""}
          right={passing ? undefined : `School ends ${clock(blocks[blocks.length - 1]!.endTime)}`}
        />
        {passing ? (
          <Button title="Find the way" size="sm" variant="secondary" onPress={() => router.push("/route-finder")} />
        ) : null}
      </Surface>
    );
  }

  const first = upcoming ? resolvedDayBlocks(upcoming)[0] : undefined;
  // A bell time only means something the day before; further out, count the days.
  const daysAway = upcoming ? daysUntil(upcoming.dateKey, now) : 0;
  const farAway = daysAway > 1;
  return (
    <Surface>
      <Headline
        label={upcoming && first ? "Next school day" : undefined}
        title={upcoming && first
          ? schoolDayLabel(upcoming.dateKey, now)
          : upcoming === null
            ? "No school coming up soon"
            : days.isOffline ? "Reconnect for the next school day" : "Finding the next school day…"}
        value={first ? (farAway ? String(daysAway) : clock(first.startTime)) : undefined}
        unit={first && farAway ? "days" : undefined}
      />
      {upcoming === null ? null : (
        <Footer left={first ? resolvedBlockTitle(first) : " "} right={first && farAway ? clock(first.startTime) : undefined} />
      )}
    </Surface>
  );
}

function Surface({ children }: { children: ReactNode }) {
  return <Card style={{ gap: spacing.md, padding: spacing.lg }}>{children}</Card>;
}

/** "Now · Period 3", without repeating a class that is only known by its period. */
function withPeriod(label: string, block: ScheduleBlock) {
  if (typeof block.periodNumber !== "number") return label;
  const period = `Period ${block.periodNumber}`;
  return resolvedBlockTitle(block) === period ? label : `${label} · ${period}`;
}

/** Keeps a short last word, such as the "I" in "Composition I", from sitting on a line of its own. */
function keepLastWord(text: string) {
  return text.replace(/ (\S{1,3})$/, "\u00a0$1");
}

/** `live` is for what is happening this minute; only that gets the accent color. */
function Headline({ label, title, value, unit, live = false }: { label?: string; title: string; value?: string; unit?: string; live?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>
        {label ? <Txt variant="label" tone={live ? "primary" : "default"} style={live ? undefined : { fontWeight: "400" }}>{label}</Txt> : null}
        <Txt variant="title" numberOfLines={2}>{keepLastWord(title)}</Txt>
      </View>
      {value ? (
        <View style={{ alignItems: "flex-end" }}>
          <Txt variant="display" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
          {unit ? <Txt variant="label" style={{ fontWeight: "400" }}>{unit}</Txt> : null}
        </View>
      ) : null}
    </View>
  );
}

function Footer({ left, right }: { left: string; right?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
      <Txt variant="label" numberOfLines={2} style={{ flex: 1, fontWeight: "400" }}>{left}</Txt>
      {right ? <Txt variant="label" style={{ fontWeight: "400", fontVariant: ["tabular-nums"] }}>{right}</Txt> : null}
    </View>
  );
}

/** One day's classes. Today's fade as they end, and the current one stands out. */
export function ClassList({ user, day, now, onAddClasses }: { user: AppUser; day: ScheduleDay; now: Date; onAddClasses?: () => void }) {
  const hasClasses = getAppPersona(user) === "student";
  if (hasClasses && !day.hasPersonalSchedule) {
    return (
      <HomeSurface>
        <HomeRow
          title="Add your classes"
          onPress={onAddClasses}
        />
      </HomeSurface>
    );
  }

  const blocks = resolvedDayBlocks(day);
  const progress = day.dateKey === schoolDateKey(now) ? schoolDayProgress(day, now) : null;
  const omittedLabel = day.isSpecial && day.omittedPeriods.length
    ? `Not meeting: ${day.omittedPeriods.map((period) => `Period ${period}`).join(", ")}`
    : undefined;
  const setupLabel = hasClasses && day.lunchNeedsResolution
    ? "Tap the pencil to choose which period is your lunch."
    : undefined;

  return (
    <View style={{ gap: spacing.lg }}>
      {day.isSpecial || setupLabel ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingHorizontal: spacing.xs }}>
          <Badge label={day.isSpecial ? "Special day" : "Setup needed"} color="orange" />
          <View style={{ flex: 1, minWidth: 0, gap: spacing.xs }}>
            <Txt variant="label" numberOfLines={1}>{day.name}</Txt>
            {omittedLabel || setupLabel ? (
              <Txt variant="label" style={{ fontWeight: "400" }}>{[omittedLabel, setupLabel].filter(Boolean).join(" · ")}</Txt>
            ) : null}
          </View>
        </View>
      ) : null}

      <HomeSurface>
        {blocks.length ? blocks.map((block, index) => {
          const isCurrent = progress?.current?.key === block.key;
          const isPast = progress !== null && clockMinutes(block.endTime) <= progress.minutes;
          const courseSlug = block.entry?.course?.slug;
          return (
            <HomeRow
              key={block.key}
              divider={index > 0}
              dimmed={isPast}
              leadingWidth={28}
              leading={<BlockMark periodNumber={block.periodNumber} isLunch={block.kind === "LUNCH"} emphasized={isCurrent} />}
              title={keepLastWord(resolvedBlockTitle(block))}
              titleLines={2}
              trailing={null}
              value={compactClockRange(block.startTime, block.endTime, user.use24HourTime)}
              accessibilityLabel={courseSlug
                ? `Period ${block.periodNumber}, ${block.entry?.className}, ${compactClockRange(block.startTime, block.endTime, user.use24HourTime)}${isCurrent ? ", now" : isPast ? ", finished" : ""}. Open course details`
                : undefined}
              onPress={courseSlug ? () => router.push(`/courses/${courseSlug}`) : undefined}
            />
          );
        }) : (
          <HomeEmpty text="No classes." />
        )}
      </HomeSurface>
    </View>
  );
}
