import { useMemo } from "react";
import { View } from "react-native";
import { PressableScale, Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

type MonthGridProps = {
  /** First day of the month on show. */
  month: Date;
  /** Entries per day, keyed by `Date.toDateString()`. */
  counts: ReadonlyMap<string, number>;
  selected: string | null;
  onSelect: (day: string | null) => void;
};

/** A month at a glance: dots mark busy days, tapping a day narrows the list below. */
export function MonthGrid({ month, counts, selected, onSelect }: MonthGridProps) {
  const { color, cardBorder, cardShadow } = useTheme();
  const today = new Date().toDateString();
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const weeks = useMemo(() => {
    const lead = new Date(year, monthIndex, 1).getDay();
    const days = new Date(year, monthIndex + 1, 0).getDate();
    return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, week) =>
      Array.from({ length: 7 }, (_, weekday) => {
        const day = week * 7 + weekday - lead + 1;
        return day >= 1 && day <= days ? new Date(year, monthIndex, day) : null;
      }),
    );
  }, [year, monthIndex]);

  return (
    <View style={{ borderRadius: radii.lg, backgroundColor: color("card"), borderWidth: cardBorder, boxShadow: cardShadow, borderColor: color("border"), paddingHorizontal: spacing.sm, paddingVertical: spacing.md }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row" }}>
        {WEEKDAYS.map((label, index) => (
          <Txt key={index} variant="caption" tone="muted" style={{ flex: 1, textAlign: "center" }}>
            {label}
          </Txt>
        ))}
      </View>
      {weeks.map((week, index) => (
        <View key={index} style={{ flexDirection: "row" }}>
          {week.map((date, weekday) => {
            if (!date) return <View key={weekday} style={{ flex: 1 }} />;
            const key = date.toDateString();
            const count = counts.get(key) ?? 0;
            const isSelected = key === selected;
            const isToday = key === today;
            return (
              <PressableScale
                key={weekday}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${isToday ? ", today" : ""}, ${count === 0 ? "nothing scheduled" : count === 1 ? "1 item" : `${count} items`}`}
                onPress={() => onSelect(isSelected ? null : key)}
                style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: radii.pill,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isSelected ? color("foreground") : isToday ? color("secondary") : "transparent",
                  }}
                >
                  <Txt
                    variant="label"
                    maxFontSizeMultiplier={1.3}
                    style={{ color: isSelected ? color("background") : isToday ? color("primary") : color("foreground") }}
                  >
                    {date.getDate()}
                  </Txt>
                </View>
                <View style={{ height: 4, marginTop: 1, flexDirection: "row", gap: 2 }}>
                  {Array.from({ length: Math.min(count, 3) }, (_, dot) => (
                    <View key={dot} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color("primary") }} />
                  ))}
                </View>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}
