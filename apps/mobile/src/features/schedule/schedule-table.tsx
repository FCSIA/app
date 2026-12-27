import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { PressableScale, Txt } from "@/components/ui";
import { compactClockRange } from "@/features/dashboard/schedule-day";
import { BlockMark } from "@/features/schedule/period-badge";
import { useClock } from "@/lib/clock";
import { useTheme } from "@/lib/theme";
import { layout, radii, rowInset, spacing } from "@/lib/tokens";
import { lunchPeriodNumber, type SchoolLunchPeriod, type SchoolWeekday } from "~/apps/shared/school-time";

const fallbackPeriods = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** One person's classes for one weekday, with lunch and bell times. */
export function ScheduleTable({
  day,
  entries,
  blocks,
  lunchPeriod,
  selectedPeriod,
  onSelectPeriod,
  embedded = false,
  sharedPeriods,
}: {
  day: SchoolWeekday;
  entries: any[];
  blocks: any[];
  lunchPeriod?: SchoolLunchPeriod | null;
  selectedPeriod?: number;
  onSelectPeriod?: (period: number) => void;
  embedded?: boolean;
  /** Periods the viewer spends in the same class or lunch, marked "You too". */
  sharedPeriods?: ReadonlySet<number>;
}) {
  const { use24HourTime } = useClock();
  const { color, cardBorder, cardShadow } = useTheme();
  const lunchNumber = lunchPeriod ? lunchPeriodNumber(lunchPeriod) : null;
  const dayEntries = entries.filter((entry) => entry.weekday === day);
  const dayBlocks = blocks
    .filter(
      (block) =>
        block.weekday === day &&
        (block.periodNumber !== null || block.label.trim().toLowerCase() !== "lunch"),
    )
    .sort((left, right) => left.startTime.localeCompare(right.startTime));
  const blockPeriods = new Set<number>();
  for (const block of dayBlocks) {
    if (typeof block.periodNumber === "number") blockPeriods.add(block.periodNumber);
  }
  const displayedPeriods = dayBlocks.length
    ? blockPeriods
    : new Set<number>(fallbackPeriods);
  const rows = [
    ...(dayBlocks.length
      ? dayBlocks.map((block) => ({
          key: block.id,
          periodNumber: block.periodNumber as number | null,
          label: block.label as string,
          startTime: block.startTime as string,
          endTime: block.endTime as string,
        }))
      : fallbackPeriods.map((period) => ({
          key: `${day}-${period}`,
          periodNumber: period as number | null,
          label: `Period ${period}`,
          startTime: "",
          endTime: "",
        }))),
    ...dayEntries
      .filter((entry) => !displayedPeriods.has(entry.periodNumber))
      .map((entry) => ({
        key: entry.id ?? `${day}-${entry.periodNumber}`,
        periodNumber: entry.periodNumber as number,
        label: `Period ${entry.periodNumber}`,
        startTime: "",
        endTime: "",
      })),
  ];

  return (
    <View
      style={{
        overflow: "hidden",
        borderRadius: embedded ? 0 : radii.lg,
        borderWidth: embedded ? 0 : cardBorder,
        boxShadow: embedded ? undefined : cardShadow,
        borderColor: color("border"),
        backgroundColor: color("card"),
      }}
    >
      {rows.map((row, index) => {
        const isLunch = row.periodNumber !== null && row.periodNumber === lunchNumber;
        const entry =
          typeof row.periodNumber === "number" && !isLunch
            ? dayEntries.find((item) => item.periodNumber === row.periodNumber)
            : null;
        const selectable =
          !!onSelectPeriod && typeof row.periodNumber === "number" && !isLunch;
        const selected = row.periodNumber === selectedPeriod;
        const shared = typeof row.periodNumber === "number" && !!sharedPeriods?.has(row.periodNumber);
        const courseSlug = !selectable ? entry?.course?.slug : undefined;
        const time = row.startTime && row.endTime ? compactClockRange(row.startTime, row.endTime, use24HourTime) : null;
        const content = (
          <View
            style={{
              minHeight: 60,
              paddingHorizontal: spacing.lg,
              paddingVertical: layout.rowPadding,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              backgroundColor: selected ? color("accent") : "transparent",
            }}
          >
            {index ? <View style={{ position: "absolute", top: 0, right: layout.cardPadding, left: rowInset(28), height: StyleSheet.hairlineWidth, backgroundColor: color("border") }} /> : null}
            <BlockMark periodNumber={row.periodNumber} isLunch={isLunch} emphasized={selected} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt
                tone={entry || row.periodNumber === null || isLunch ? "default" : "muted"}
                numberOfLines={2}
                style={{ fontWeight: "500" }}
              >
                {isLunch
                  ? "Lunch"
                  : entry?.className ?? (row.periodNumber === null ? row.label : "No class")}
              </Txt>
            </View>
            {shared ? (
              <View style={{ borderRadius: radii.pill, backgroundColor: color("secondary"), paddingHorizontal: spacing.sm, paddingVertical: 4 }}>
                <Txt variant="caption" style={{ fontWeight: "600" }}>You too</Txt>
              </View>
            ) : null}
            {time ? <Txt variant="label" style={{ fontWeight: "400", fontVariant: ["tabular-nums"] }}>{time}</Txt> : null}
          </View>
        );

        return selectable ? (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={`Period ${row.periodNumber}${entry ? `, ${entry.className}` : ", unassigned"}`}
            accessibilityState={{ selected }}
            onPress={() => onSelectPeriod(row.periodNumber as number)}
          >
            {content}
          </Pressable>
        ) : courseSlug ? (
          <PressableScale
            key={row.key}
            accessibilityRole="link"
            accessibilityLabel={`Period ${row.periodNumber}, ${entry.className}${shared ? ", you too" : ""}. Open course details`}
            onPress={() => router.push(`/courses/${courseSlug}`)}
          >
            {content}
          </PressableScale>
        ) : (
          <View key={row.key}>{content}</View>
        );
      })}
    </View>
  );
}
