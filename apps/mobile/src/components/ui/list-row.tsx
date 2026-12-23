import type { ReactNode } from "react";
import { View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { ChevronRight } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useInRowGroup } from "@/components/ui/row-group";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";

type ListRowProps = {
  icon?: LucideIcon;
  title: string;
  /** Lets a long name, such as a course, use more than one line. */
  titleLines?: number;
  /** A second line, for something the title does not say. It reads like the title, not like small print. */
  subtitle?: string;
  leading?: ReactNode;
  /** A short value before the arrow, such as a count. */
  value?: string;
  trailing?: ReactNode;
  destructive?: boolean;
  accessibilityLabel?: string;
  onPress?: () => void;
};

export function ListRow({ icon: Icon, title, titleLines = 1, subtitle, leading, value, trailing, destructive = false, accessibilityLabel, onPress }: ListRowProps) {
  const { color, cardBorder, cardShadow } = useTheme();
  const grouped = useInRowGroup();
  const content = (
    <View
      style={{
        minHeight: layout.rowMinHeight,
        borderRadius: grouped ? 0 : radii.lg,
        borderWidth: grouped ? 0 : cardBorder,
        boxShadow: grouped ? undefined : cardShadow,
        borderColor: color("border"),
        backgroundColor: color("card"),
        paddingHorizontal: layout.cardPadding,
        paddingVertical: layout.rowPadding,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
      }}
    >
      {leading}
      {Icon ? (
        <View
          style={{
            width: layout.iconTile,
            height: layout.iconTile,
            borderRadius: radii.pill,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: color("secondary"),
          }}
        >
          <Icon size={18} color={color(destructive ? "destructive" : "foreground")} strokeWidth={1.75} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: layout.textGap }}>
        <Txt variant="body" tone={destructive ? "destructive" : undefined} numberOfLines={titleLines} style={{ fontWeight: subtitle ? "600" : grouped ? "400" : "500" }}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {value ? <Txt tone="muted">{value}</Txt> : null}
      {trailing !== undefined ? trailing : (onPress ? <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} /> : null)}
    </View>
  );

  if (!onPress) return content;
  return <PressableScale accessibilityLabel={accessibilityLabel} onPress={onPress}>{content}</PressableScale>;
}
