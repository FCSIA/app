import { useMemo, useState } from "react";
import { View } from "react-native";
import { ChartLine } from "lucide-react-native";
import { AppDetailHeader } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import { Button, Empty, SkeletonList, TitleMenu, Txt } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { useTask } from "@/lib/use-task";
import { api } from "~/apps/convex/src/_generated/api";
import { formatAverage, formatCount, formatDay, formatLongDay, formatRatio } from "~/apps/shared/analytics-format";
import { analyticsPresets, analyticsRanges } from "~/apps/shared/analytics-range";
import { NOTIFICATION_CATEGORY_DETAILS } from "~/apps/shared/notifications";
import { schoolDateKey } from "~/apps/shared/school-time";
import { BarList, ChartBlock, DailyTrendChart, MetricGrid, useStableValue, WeekHeatmap } from "./analytics-charts";

type Range = { fromDay: string; toDay: string };
type Coverage = { coveredDays: number; rangeDays: number };

const MAX_FILL_DAYS = 90;
const PLATFORMS = { ios: "iPhone & iPad", android: "Android", desktop: "Computers" } as const;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const hourName = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
const sum = <T,>(rows: readonly T[], value: (row: T) => number) => rows.reduce((total, row) => total + value(row), 0);
const average = <T,>(rows: readonly T[], value: (row: T) => number) => (rows.length ? Math.round(sum(rows, value) / rows.length) : 0);

const ranges = analyticsPresets.map((days) => ({ value: String(days), label: `${days} days` }));

export function AnalyticsScreen() {
  const [days, setDays] = useState<string>(ranges[0].value);
  const [today] = useState(() => schoolDateKey());
  const { completed, push, flex } = useMemo(
    () => analyticsRanges(today, analyticsPresets.find((preset) => String(preset) === days) ?? analyticsPresets[0]),
    [days, today],
  );

  return (
    <SwipePages
      header={(menu) => (
        <AppDetailHeader
          title="Analytics"
          menu={menu}
          action={<TitleMenu size="chip" label="Choose how far back to look" options={ranges} value={days} onChange={setDays} />}
        />
      )}
      pages={[
        { id: "use", title: "Use", content: <UsePage range={completed} /> },
        { id: "alerts", title: "Alerts", content: <AlertsPage range={completed} pushRange={push} /> },
        { id: "chat", title: "Chat", content: <ChatPage range={completed} /> },
        { id: "reports", title: "Reports", content: <ReportsPage range={completed} /> },
        { id: "flex", title: "Flex", content: <FlexPage range={flex} today={today} /> },
      ]}
    />
  );
}

/** Says when a range reaches back before counting began. */
function CoverageNotice({ coverage, canFill = true }: { coverage: Coverage; canFill?: boolean }) {
  if (coverage.coveredDays >= coverage.rangeDays) return null;
  return (
    <View style={{ gap: spacing.md }}>
      <Txt variant="caption" tone="muted">
        {formatCount(coverage.coveredDays)} of {formatCount(coverage.rangeDays)} days counted so far.
      </Txt>
      {canFill ? <CountEarlierDays coverage={coverage} /> : null}
    </View>
  );
}

/** Stands in for a page of empty charts until the first day is counted. */
function NothingCounted({ coverage, canFill = true }: { coverage: Coverage; canFill?: boolean }) {
  return (
    <Empty
      icon={ChartLine}
      title="No numbers yet"
      body={canFill ? "Each day is counted overnight. Earlier days can be counted now." : "Each day is counted overnight, so the first numbers show up tomorrow."}
      action={canFill ? <CountEarlierDays coverage={coverage} /> : undefined}
    />
  );
}

function CountEarlierDays({ coverage }: { coverage: Coverage }) {
  const fillHistory = useMutation(api.analytics.dashboard.fillHistory);
  const { busy, run } = useTask();
  const days = Math.min(coverage.rangeDays, MAX_FILL_DAYS);
  return (
    <Button
      title={`Count the last ${days} days`}
      size="sm"
      variant="secondary"
      style={{ alignSelf: "flex-start" }}
      loading={busy === "fill"}
      onPress={() => void run(
        "fill",
        "Earlier days not counted",
        () => fillHistory({ days }),
        "Counting. Charts fill in over the next few minutes.",
      )}
    />
  );
}

function UsePage({ range }: { range: Range }) {
  const data = useStableValue(useQuery(api.analytics.dashboard.engagement, range));
  if (!data) return <SkeletonList count={5} />;

  const { series, weeks, platforms, heatmap, coverage } = data;
  if (!coverage.coveredDays) return <NothingCounted coverage={coverage} canFill={false} />;
  const busiest = heatmap
    .flatMap((hours, weekday) => hours.map((people, hour) => ({ weekday, hour, people })))
    .reduce((best, cell) => (cell.people > best.people ? cell : best), { weekday: 0, hour: 0, people: 0 });
  const fullWeek = [...weeks].reverse().find((week) => week.countedDays === 7);

  return (
    <>
      <CoverageNotice coverage={coverage} canFill={false} />
      <MetricGrid
        items={[
          { label: "Typical day", value: series.length ? formatCount(average(series, (row) => row.active)) : "—", detail: "people active" },
          {
            label: "Busiest time",
            value: busiest.people > 0 ? `${WEEKDAYS[busiest.weekday]} ${hourName(busiest.hour)}` : "—",
            detail: busiest.people > 0 ? `about ${formatAverage(busiest.people)} people` : undefined,
          },
          { label: "Full week", value: fullWeek ? formatCount(fullWeek.active) : "—", detail: fullWeek ? `week of ${formatDay(fullWeek.week)}` : "needs 7 counted days" },
          { label: "On phones", value: formatRatio(platforms.ios + platforms.android, platforms.ios + platforms.android + platforms.desktop), detail: "of daily activity" },
        ]}
      />
      <ChartBlock title="People active per day" isEmpty={!series.length}>
        <DailyTrendChart range={range} data={series.map((row) => ({ day: row.day, value: row.active }))} label="People active" />
      </ChartBlock>
      <ChartBlock title="When people are online" description="Average people each hour, New York time" isEmpty={!series.length}>
        <WeekHeatmap
          label="Average people active by weekday and hour"
          grid={heatmap}
          rowLabels={WEEKDAYS}
          columnLabel={hourName}
          describe={(weekday, hour, people) => `${WEEKDAY_NAMES[weekday]} at ${hourName(hour)}: about ${formatAverage(people)} people`}
        />
      </ChartBlock>
      <ChartBlock title="People per day by device" isEmpty={!series.length}>
        <BarList data={(["ios", "android", "desktop"] as const).map((key) => ({ label: PLATFORMS[key], value: platforms[key], display: formatAverage(platforms[key]) }))} />
      </ChartBlock>
      <ChartBlock title="People active each week" isEmpty={!weeks.length}>
        <BarList
          data={weeks.map((week) => ({
            label: `Week of ${formatDay(week.week)}`,
            value: week.active,
            display: week.countedDays < 7 ? `${formatCount(week.active)} · ${week.countedDays} of 7 days` : formatCount(week.active),
          }))}
        />
      </ChartBlock>
    </>
  );
}

function AlertsPage({ range, pushRange }: { range: Range; pushRange: Range }) {
  const data = useStableValue(useQuery(api.analytics.dashboard.notifications, range));
  const push = useStableValue(useQuery(api.analytics.dashboard.pushHealth, pushRange));
  if (!data || !push) return <SkeletonList count={5} />;

  const { series, categories, coverage } = data;
  if (!coverage.coveredDays) return <NothingCounted coverage={coverage} />;
  const delivered = sum(series, (row) => row.delivered);
  const read = sum(series, (row) => row.read);
  const timing = [
    { label: "Within 5 minutes", value: sum(categories, (row) => row.readWithin5m) },
    { label: "Within an hour", value: sum(categories, (row) => row.readWithin1h) },
    { label: "Within a day", value: sum(categories, (row) => row.readWithin1d) },
    { label: "Later", value: sum(categories, (row) => row.readLater) },
  ];
  const timed = sum(timing, (row) => row.value);
  const platforms = push.latest?.data.platforms ?? [];

  return (
    <>
      <CoverageNotice coverage={coverage} />
      <MetricGrid
        items={[
          { label: "Delivered", value: formatCount(delivered), detail: `since ${formatDay(range.fromDay)}` },
          { label: "Read", value: formatRatio(read, delivered), detail: `${formatCount(read)} alerts` },
          { label: "Read within an hour", value: formatRatio(timing[0].value + timing[1].value, timed) },
          {
            label: "Reachable by push",
            value: push.latest ? formatCount(sum(platforms, (row) => row.reachable)) : "—",
            detail: push.latest ? `${formatCount(sum(platforms, (row) => row.lost))} lost push` : "counted overnight",
          },
        ]}
      />
      <ChartBlock title="Delivered per day" isEmpty={!series.length}>
        <DailyTrendChart range={range} data={series.map((row) => ({ day: row.day, value: row.delivered }))} label="Delivered" />
      </ChartBlock>
      <ChartBlock title="How many get read" isEmpty={!categories.length}>
        <BarList
          max={1}
          data={categories.map((row) => ({
            label: NOTIFICATION_CATEGORY_DETAILS[row.category].label,
            value: row.delivered > 0 ? row.read / row.delivered : 0,
            display: `${formatRatio(row.read, row.delivered)} of ${formatCount(row.delivered)}`,
          }))}
        />
      </ChartBlock>
      <ChartBlock title="Time to first read" isEmpty={!timed} empty="No timed reads yet.">
        <BarList data={timing} />
      </ChartBlock>
      <ChartBlock
        title="Push reach by device"
        description={push.latest ? `Devices seen in the 30 days before ${formatDay(push.latest.day)}` : undefined}
        isEmpty={!platforms.length}
        empty="The first count is taken overnight."
      >
        <BarList
          max={1}
          data={platforms.map((row) => {
            const total = row.reachable + row.lost + row.notEnabled + row.blocked + row.unsupported;
            return { label: PLATFORMS[row.platform], value: total ? row.reachable / total : 0, display: `${formatRatio(row.reachable, total)} of ${formatCount(total)}` };
          })}
        />
      </ChartBlock>
      <ChartBlock title="Devices that lost push" description="They had push and never turned it off" isEmpty={!push.series.length} empty="Counted once a night.">
        <DailyTrendChart range={pushRange} data={push.series.map((row) => ({ day: row.day, value: row.lost }))} label="Lost push" />
      </ChartBlock>
    </>
  );
}

function ChatPage({ range }: { range: Range }) {
  const data = useStableValue(useQuery(api.analytics.dashboard.communication, range));
  if (!data) return <SkeletonList count={5} />;

  const { series, topClubs, announcements, coverage } = data;
  if (!coverage.coveredDays) return <NothingCounted coverage={coverage} />;
  const messages = sum(series, (row) => row.messages);
  const readers = announcements.map((row) => row.readersIn24h).sort((a, b) => a - b);

  return (
    <>
      <CoverageNotice coverage={coverage} />
      <MetricGrid
        items={[
          { label: "Messages", value: formatCount(messages), detail: `${formatRatio(sum(series, (row) => row.threadReplies), messages)} in threads` },
          { label: "Typical day", value: formatCount(average(series, (row) => row.activeAuthors)), detail: "people posting" },
          { label: "Announcements", value: formatCount(announcements.length), detail: "published" },
          { label: "First-day readers", value: readers.length ? formatCount(readers[Math.floor(readers.length / 2)]) : "—", detail: "for a typical post" },
        ]}
      />
      <ChartBlock title="Messages per day" isEmpty={!series.length}>
        <DailyTrendChart range={range} data={series.map((row) => ({ day: row.day, value: row.messages }))} label="Messages" />
      </ChartBlock>
      <ChartBlock title="People chatting per day" isEmpty={!series.length}>
        <DailyTrendChart range={range} data={series.map((row) => ({ day: row.day, value: row.activeAuthors }))} label="People who posted" />
      </ChartBlock>
      <ChartBlock title="Most active clubs" isEmpty={!topClubs.length}>
        <BarList data={topClubs.map((row) => ({ label: row.name, value: row.messages }))} />
      </ChartBlock>
      <ChartBlock title="Announcement readers" description="In the first 24 hours, newest first" isEmpty={!announcements.length}>
        <BarList
          data={announcements.map((row) => ({
            label: row.title,
            value: row.readersIn24h,
            display: row.audience ? `${formatCount(row.readersIn24h)} · ${formatRatio(row.readersIn24h, row.audience)}` : formatCount(row.readersIn24h),
          }))}
        />
      </ChartBlock>
    </>
  );
}

function ReportsPage({ range }: { range: Range }) {
  const data = useStableValue(useQuery(api.analytics.dashboard.safety, range));
  if (!data) return <SkeletonList count={5} />;

  const { series, backlog, reviewTimes, coverage } = data;
  if (!coverage.coveredDays) return <NothingCounted coverage={coverage} />;
  const reviewBars = [
    { label: "Within a day", value: reviewTimes.within1d },
    { label: "Within 3 days", value: reviewTimes.within3d },
    { label: "Within a week", value: reviewTimes.within7d },
    { label: "Longer", value: reviewTimes.later },
  ];

  return (
    <>
      <CoverageNotice coverage={coverage} />
      <MetricGrid
        items={[
          { label: "Opened", value: formatCount(sum(series, (row) => row.opened)), detail: `${formatCount(sum(series, (row) => row.escalated))} escalated` },
          { label: "Waiting", value: backlog ? formatCount(backlog.reports) : "—", detail: backlog ? `on ${formatLongDay(backlog.day)}` : "counted overnight" },
          { label: "Resolved", value: formatCount(sum(series, (row) => row.resolved)) },
          { label: "Dismissed", value: formatCount(sum(series, (row) => row.dismissed)) },
        ]}
      />
      <ChartBlock title="Opened per day" isEmpty={!series.length}>
        <DailyTrendChart range={range} data={series.map((row) => ({ day: row.day, value: row.opened }))} label="Reports opened" />
      </ChartBlock>
      <ChartBlock title="Reviewed per day" isEmpty={!series.length}>
        <DailyTrendChart range={range} data={series.map((row) => ({ day: row.day, value: row.resolved + row.dismissed }))} label="Reports reviewed" />
      </ChartBlock>
      <ChartBlock title="Time from report to review" isEmpty={!sum(reviewBars, (row) => row.value)} empty="No reports were reviewed in this range.">
        <BarList data={reviewBars} />
      </ChartBlock>
    </>
  );
}

function FlexPage({ range, today }: { range: Range; today: string }) {
  const fridays = useStableValue(useQuery(api.analytics.dashboard.flex, range));
  if (!fridays) return <SkeletonList count={5} />;

  return (
    <>
      <MetricGrid
        items={[
          { label: "Flex Fridays", value: formatCount(fridays.length), detail: "with the next 3 weeks" },
          { label: "Seats filled", value: formatRatio(sum(fridays, (row) => row.registeredInCapped), sum(fridays, (row) => row.capacity)) },
          { label: "Full workshops", value: formatCount(sum(fridays, (row) => row.fullWorkshops)) },
          { label: "No seat limit", value: formatCount(sum(fridays, (row) => row.uncappedWorkshops)), detail: "left out of seats filled" },
        ]}
      />
      <ChartBlock title="Seats filled each Friday" description="Updated nightly" isEmpty={!fridays.length} empty="No Flex Fridays have been counted in this range yet.">
        <BarList
          max={1}
          data={fridays.map((row) => ({
            label: `${formatDay(row.day)}${row.day >= today ? " (upcoming)" : ""}`,
            value: row.capacity > 0 ? Math.min(row.registeredInCapped / row.capacity, 1) : 0,
            display: `${formatRatio(row.registeredInCapped, row.capacity)} · ${formatCount(row.registeredInCapped)} of ${formatCount(row.capacity)}`,
          }))}
        />
      </ChartBlock>
    </>
  );
}
