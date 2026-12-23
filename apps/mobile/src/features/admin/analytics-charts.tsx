import { useState, type ReactNode } from "react";
import { View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { daysInRange, formatCount, formatDay, formatLongDay } from "~/apps/shared/analytics-format";

/** Keeps the last numbers on screen while a new range loads, so charts don't flash empty. */
export function useStableValue<T>(value: T | undefined) {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}

export type MetricItem = { label: string; value: string; detail?: string };

export function MetricGrid({ items }: { items: readonly MetricItem[] }) {
  const { color, cardBorder, cardShadow } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {items.map((item) => (
        <View
          key={item.label}
          accessible
          style={{ flexGrow: 1, flexBasis: "46%", borderRadius: radii.lg, borderWidth: cardBorder, boxShadow: cardShadow, borderColor: color("border"), backgroundColor: color("card"), padding: spacing.lg, gap: layout.textGap }}
        >
          <Txt variant="caption" tone="muted">{item.label}</Txt>
          <Txt variant="title">{item.value}</Txt>
          {item.detail ? <Txt variant="caption" tone="muted">{item.detail}</Txt> : null}
        </View>
      ))}
    </View>
  );
}

export function ChartBlock({ title, description, isEmpty, empty = "Nothing counted in this range yet.", children }: {
  title: string;
  description?: string;
  isEmpty: boolean;
  empty?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: layout.textGap }}>
        <Txt variant="label">{title}</Txt>
        {description ? <Txt variant="caption" tone="muted">{description}</Txt> : null}
      </View>
      {isEmpty ? <Txt variant="caption" tone="muted">{empty}</Txt> : children}
    </View>
  );
}

const CHART_HEIGHT = 120;
const PAD = 5;

/** One line across the range. Uncounted days leave a gap; press or drag to read a day. */
export function DailyTrendChart({ range, data, label }: {
  range: { fromDay: string; toDay: string };
  data: readonly { day: string; value: number }[];
  label: string;
}) {
  const { color } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const days = daysInRange(range);
  const values = new Map(data.map((row) => [row.day, row.value]));
  const max = Math.max(1, ...values.values());
  const x = (index: number) => PAD + (days.length > 1 ? (index / (days.length - 1)) * (width - PAD * 2) : (width - PAD * 2) / 2);
  const y = (value: number) => CHART_HEIGHT - PAD - (value / max) * (CHART_HEIGHT - PAD * 2);

  const runs: number[][] = [];
  days.forEach((day, index) => {
    if (!values.has(day)) return;
    if (index > 0 && values.has(days[index - 1])) runs[runs.length - 1].push(index);
    else runs.push([index]);
  });
  const line = (run: number[]) => run.map((index, step) => `${step ? "L" : "M"}${x(index)} ${y(values.get(days[index])!)}`).join("");

  function read(event: GestureResponderEvent) {
    const position = (event.nativeEvent.locationX - PAD) / Math.max(1, width - PAD * 2);
    const target = position * (days.length - 1);
    let nearest: number | null = null;
    days.forEach((day, index) => {
      if (values.has(day) && (nearest === null || Math.abs(index - target) < Math.abs(nearest - target))) nearest = index;
    });
    setSelected(nearest);
  }

  const active = selected !== null && values.has(days[selected]) ? selected : null;
  const peak = data.reduce((best, row) => (row.value > best.value ? row : best), data[0]);
  const series = color("chart1");
  if (peak.value === 0) return <Txt variant="caption" tone="muted">None in this range.</Txt>;

  return (
    <View style={{ gap: spacing.md }}>
      <Txt variant="caption" tone="muted">
        {active !== null
          ? `${formatLongDay(days[active])}: ${formatCount(values.get(days[active])!)}`
          : `Highest: ${formatCount(peak.value)} on ${formatDay(peak.day)}`}
      </Txt>
      <View
        collapsable={false}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${label}, ${formatDay(range.fromDay)} to ${formatDay(range.toDay)}. Highest ${formatCount(peak.value)} on ${formatDay(peak.day)}.`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={read}
        onResponderMove={read}
        style={{ height: CHART_HEIGHT }}
      >
        {width ? (
          <Svg width={width} height={CHART_HEIGHT} pointerEvents="none">
            {[0, 0.5, 1].map((step) => (
              <Line key={step} x1={0} x2={width} y1={y(max * step)} y2={y(max * step)} stroke={color("border")} strokeWidth={1} />
            ))}
            {runs.map((run) => run.length > 1 ? (
              <Path key={`area-${run[0]}`} d={`${line(run)}L${x(run[run.length - 1])} ${y(0)}L${x(run[0])} ${y(0)}Z`} fill={series} fillOpacity={0.12} />
            ) : null)}
            {runs.map((run) => run.length > 1 ? (
              <Path key={`line-${run[0]}`} d={line(run)} stroke={series} strokeWidth={1.75} strokeLinejoin="round" fill="none" />
            ) : (
              <Circle key={`dot-${run[0]}`} cx={x(run[0])} cy={y(values.get(days[run[0]])!)} r={3} fill={series} />
            ))}
            {active !== null ? (
              <>
                <Line x1={x(active)} x2={x(active)} y1={0} y2={CHART_HEIGHT} stroke={color("mutedForeground")} strokeWidth={1} />
                <Circle cx={x(active)} cy={y(values.get(days[active])!)} r={4} fill={series} stroke={color("background")} strokeWidth={1.75} />
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt variant="caption" tone="muted">{formatDay(range.fromDay)}</Txt>
        <Txt variant="caption" tone="muted">{formatDay(range.toDay)}</Txt>
      </View>
    </View>
  );
}

export function BarList({ data, max }: {
  data: readonly { label: string; value: number; display?: string }[];
  /** What a full bar stands for; the largest value when left out. */
  max?: number;
}) {
  const { color } = useTheme();
  const full = Math.max(max ?? 0, ...data.map((row) => row.value)) || 1;
  return (
    <View style={{ gap: spacing.md }}>
      {data.map((row, index) => (
        <View key={`${index}-${row.label}`} accessible style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Txt variant="caption" numberOfLines={1} style={{ flex: 1 }}>{row.label}</Txt>
            <Txt variant="caption" tone="muted">{row.display ?? formatCount(row.value)}</Txt>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: color("secondary"), overflow: "hidden" }}>
            <View style={{ height: 6, borderRadius: 3, width: `${(row.value / full) * 100}%`, backgroundColor: color("chart1") }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Weekdays down, hours across; darker means more people. Tap a dot to read it. */
export function WeekHeatmap({ grid, rowLabels, columnLabel, describe, label }: {
  grid: readonly (readonly number[])[];
  rowLabels: readonly string[];
  columnLabel: (column: number) => string;
  describe: (row: number, column: number, value: number) => string;
  label: string;
}) {
  const { color } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<{ row: number; column: number } | null>(null);
  const max = Math.max(0, ...grid.flat());
  const columns = grid[0]?.length ?? 0;
  const rowHeight = 20;

  function read(event: GestureResponderEvent) {
    const column = Math.floor((event.nativeEvent.locationX / Math.max(1, width)) * columns);
    const row = Math.floor(event.nativeEvent.locationY / rowHeight);
    if (grid[row]?.[column] !== undefined) setSelected({ row, column });
  }

  return (
    <View style={{ gap: spacing.md }}>
      <Txt variant="caption" tone="muted">
        {selected ? describe(selected.row, selected.column, grid[selected.row][selected.column]) : "Tap a dot to read it."}
      </Txt>
      <View style={{ flexDirection: "row" }}>
        <View style={{ width: 34 }}>
          {rowLabels.map((day) => (
            <View key={day} style={{ height: rowHeight, justifyContent: "center" }}>
              <Txt variant="caption" tone="muted" maxFontSizeMultiplier={1}>{day}</Txt>
            </View>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <View
            collapsable={false}
            accessible
            accessibilityRole="image"
            accessibilityLabel={label}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onResponderGrant={read}
            onResponderMove={read}
          >
            {grid.map((row, rowIndex) => (
              <View key={rowIndex} pointerEvents="none" style={{ flexDirection: "row", height: rowHeight }}>
                {row.map((value, column) => {
                  const on = selected?.row === rowIndex && selected.column === column;
                  return (
                    <View key={column} style={{ flex: 1, padding: 1, justifyContent: "center" }}>
                      <View style={{ width: "100%", maxWidth: rowHeight - 4, aspectRatio: 1, alignSelf: "center", borderRadius: radii.pill, backgroundColor: color("secondary"), borderWidth: on ? 1.5 : 0, borderColor: color("foreground"), overflow: "hidden" }}>
                        {value > 0 && max > 0 ? <View style={{ flex: 1, backgroundColor: color("chart1"), opacity: 0.2 + 0.8 * (value / max) }} /> : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
          <View style={{ flexDirection: "row" }}>
            {Array.from({ length: columns / 6 }, (_, step) => (
              <Txt key={step} variant="caption" tone="muted" style={{ flex: 1 }}>{columnLabel(step * 6)}</Txt>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}
