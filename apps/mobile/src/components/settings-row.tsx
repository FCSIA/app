import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react-native";
import { ChevronRight } from "lucide-react-native";
import { View } from "react-native";
import { PressableScale, Txt, useInRowGroup } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";

/** One line in a list of settings: an icon, a name, a short note, and something to do. */
export function SettingsRow({
  icon: Icon,
  title,
  detail,
  trailing,
  accessibilityLabel,
  destructive = false,
  disabled = false,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  detail?: string;
  trailing?: ReactNode;
  accessibilityLabel?: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const { color } = useTheme();
  const grouped = useInRowGroup();
  const text = (
    <>
      <View style={{ width: layout.iconTile, height: layout.iconTile, borderRadius: radii.pill, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
        <Icon size={18} color={color(destructive ? "destructive" : "foreground")} strokeWidth={1.75} />
      </View>
      <View style={{ flex: 1, gap: layout.textGap }}>
        <Txt tone={destructive ? "destructive" : undefined} numberOfLines={1}>{title}</Txt>
        {detail ? <Txt variant="caption" tone="muted" numberOfLines={2}>{detail}</Txt> : null}
      </View>
    </>
  );
  const row = { flex: 1, minHeight: layout.rowMinHeight, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: layout.rowPadding } as const;

  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: grouped ? layout.cardPadding : 0, opacity: disabled ? 0.55 : 1 }}>
      {onPress ? (
        <PressableScale accessibilityLabel={accessibilityLabel ?? title} disabled={disabled} onPress={onPress} style={row}>
          {text}
          {trailing ? null : <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} />}
        </PressableScale>
      ) : (
        <View style={row}>{text}</View>
      )}
      {trailing}
    </View>
  );
}
