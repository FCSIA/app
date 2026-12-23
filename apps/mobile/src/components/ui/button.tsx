import { ActivityIndicator, Text, View, type PressableProps } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useTheme } from "@/lib/theme";
import { fonts, MAX_FONT_SCALE, radii, spacing } from "@/lib/tokens";

type ButtonProps = PressableProps & {
  title: string;
  variant?: "primary" | "secondary" | "tertiary" | "ghost" | "inverse" | "destructive";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: LucideIcon;
  /** Space beside the label, for buttons that share a narrow row. */
  inset?: number;
};

export function Button({
  title,
  variant = "primary",
  size = "md",
  loading = false,
  icon: Icon,
  inset,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const { color } = useTheme();
  const height = size === "sm" ? 36 : size === "lg" ? 52 : 48;
  const disabledStyle = disabled || loading;
  const backgroundColor =
    variant === "primary"
      ? disabledStyle ? color("muted") : color("primary")
      : variant === "inverse"
        ? disabledStyle ? color("secondary") : color("foreground")
      : variant === "secondary" || variant === "destructive"
        ? color("secondary")
        : "transparent";
  const borderColor = disabledStyle && variant === "primary" ? color("border") : variant === "tertiary" ? color("border") : "transparent";
  const textColor =
    variant === "primary"
      ? disabledStyle ? color("mutedForeground") : color("primaryForeground")
      : variant === "inverse"
        ? disabledStyle ? color("mutedForeground") : color("background")
      : variant === "destructive"
        ? color("destructive")
      : color("foreground");

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || loading, busy: loading }}
      disabled={disabled || loading}
      hitSlop={size === "sm" ? 4 : undefined}
      style={typeof style === "function" ? undefined : style}
      {...props}
    >
      <View
        style={{
          minHeight: height,
          borderRadius: radii.pill,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: spacing.sm,
          paddingHorizontal: inset ?? (size === "sm" ? spacing.md : spacing.lg),
          borderWidth: variant === "tertiary" || (disabledStyle && variant === "primary") ? 1 : 0,
          borderColor,
          backgroundColor,
          opacity: disabledStyle ? 0.68 : 1,
        }}
      >
        {loading ? <ActivityIndicator color={textColor} /> : null}
        {!loading && Icon ? <Icon size={size === "sm" ? 16 : 18} color={textColor} strokeWidth={1.75} /> : null}
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: textColor, fontFamily: fonts.medium, fontSize: size === "sm" ? 14 : 15 }} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </PressableScale>
  );
}
