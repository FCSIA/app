import type { LucideIcon } from "lucide-react-native";
import { View, type GestureResponderEvent } from "react-native";
import { tapLight } from "@/lib/haptics";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useToast } from "@/components/ui/toast";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

type IconButtonProps = {
  icon: LucideIcon;
  label: string;
  onPress: (event?: GestureResponderEvent) => void;
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "default" | "primary" | "ghost" | "destructive";
  disabled?: boolean;
};

/** An icon on its own. Pressing and holding it says what it is for. */
export function IconButton({
  icon: Icon,
  label,
  onPress,
  size = "md",
  variant = "default",
  disabled,
}: IconButtonProps) {
  const { color } = useTheme();
  const { showHint } = useToast();
  const dimension = { xs: 32, sm: 36, md: 40, lg: 44 }[size];
  const backgroundColor =
    variant === "primary"
      ? color("primary")
      : variant === "ghost"
        ? "transparent"
        : color("secondary");
  const iconColor =
    variant === "primary"
      ? color("primaryForeground")
      : variant === "destructive"
        ? color("destructive")
        : color("foreground");

  return (
    <PressableScale
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={(44 - dimension) / 2}
      onPress={onPress}
      onLongPress={({ nativeEvent: { pageX, pageY, locationX, locationY } }) => {
        void tapLight();
        const top = pageY - locationY;
        showHint(label, { centerX: pageX - locationX + dimension / 2, top, bottom: top + dimension });
      }}
      style={{
        width: dimension,
        height: dimension,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor,
        opacity: disabled ? 0.5 : 1,
        padding: size === "xs" ? spacing.xs : spacing.sm,
      }}
    >
      {/* Touches land on the button itself, so the hint is placed from its edges. */}
      <View pointerEvents="none">
        <Icon size={size === "md" || size === "lg" ? 20 : 18} color={iconColor} strokeWidth={1.75} />
      </View>
    </PressableScale>
  );
}
