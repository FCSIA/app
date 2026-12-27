import type { ReactNode } from "react";
import { View } from "react-native";
import { PressableScale, RowGroup, Txt } from "@/components/ui";
import { layout, spacing } from "@/lib/tokens";

/** One color per calendar, the same ones the website uses. */
const SOURCE_COLORS: Record<string, string> = {
  PERSONAL: "#8b5cf6",
  SCHOOL: "#3b82f6",
  DISTRICT: "#f43f5e",
  CLUB: "#f59e0b",
  FLEX_FRIDAY: "#10b981",
  EXTERNAL: "#14b8a6",
};

/** The color says which calendar an event is from; this says it out loud. */
const SOURCE_NAMES: Record<string, string> = {
  PERSONAL: "Personal",
  SCHOOL: "School",
  DISTRICT: "District",
  CLUB: "Club",
  FLEX_FRIDAY: "Flex Friday",
  EXTERNAL: "Connected calendar",
};

/** A day's events under its name, such as "Friday, Dec 25". */
export function AgendaDay({ date, children }: { date: Date; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Txt variant="section" accessibilityRole="header">
        {date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
      </Txt>
      <RowGroup inset={spacing.lg + 16}>{children}</RowGroup>
    </View>
  );
}

export function AgendaRow({ source, title, lines, onPress, accessibilityLabel, trailing }: {
  source: string;
  title: string;
  /** What the title does not say, such as when and where. Empty lines are left out. */
  lines: (string | null | undefined)[];
  onPress?: () => void;
  accessibilityLabel?: string;
  trailing?: ReactNode;
}) {
  const text = (
    <View style={{ flex: 1, minHeight: 64, flexDirection: "row", gap: spacing.md, paddingLeft: spacing.lg, paddingVertical: spacing.md }}>
      <View accessible accessibilityLabel={SOURCE_NAMES[source] ?? SOURCE_NAMES.SCHOOL} style={{ width: 4, borderRadius: 2, backgroundColor: SOURCE_COLORS[source] ?? SOURCE_COLORS.SCHOOL }} />
      <View style={{ flex: 1, minWidth: 0, justifyContent: "center", gap: layout.textGap }}>
        <Txt style={{ fontWeight: "600" }} numberOfLines={2}>{title}</Txt>
        {lines.filter(Boolean).map((line, index) => (
          <Txt prose key={index} variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>{line}</Txt>
        ))}
      </View>
    </View>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingRight: spacing.sm }}>
      {onPress ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={{ flex: 1 }}>
          {text}
        </PressableScale>
      ) : text}
      {trailing}
    </View>
  );
}
