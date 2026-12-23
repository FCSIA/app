import type { LucideIcon } from "lucide-react-native";
import type { GestureResponderEvent } from "react-native";
import { PressableScale } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { radii } from "@/lib/tokens";

export function AnnouncementIconAction({
  icon: Icon,
  label,
  onPress,
  selected = false,
  filled = false,
  accentWhenSelected = false,
  tone = "muted",
  disabled = false,
  iconColor,
}: {
  icon: LucideIcon;
  label: string;
  onPress: (event?: GestureResponderEvent) => void;
  selected?: boolean;
  filled?: boolean;
  accentWhenSelected?: boolean;
  tone?: "muted" | "primary";
  disabled?: boolean;
  iconColor?: string;
}) {
  const { color } = useTheme();
  const tint = iconColor ?? color(tone === "primary" || (accentWhenSelected && selected) ? "primary" : "mutedForeground");

  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      haptic={false}
      hitSlop={3}
      onPress={onPress}
      scaleTo={0.9}
      style={{
        width: 38,
        height: 38,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Icon size={18} strokeWidth={selected ? 2.2 : 1.8} color={tint} fill={filled ? tint : "none"} />
    </PressableScale>
  );
}
