import { Text, View } from "react-native";
import { badgeColors, parseHex, type BadgeColor } from "@ia/design-tokens";
import { useTheme } from "@/lib/theme";
import { fonts } from "@/lib/tokens";

type BadgeProps = {
  label: string;
  color?: BadgeColor;
  variant?: "solid" | "dot";
};

export function Badge({ label, color = "gray", variant = "solid" }: BadgeProps) {
  const { color: themeColor, cardBorder } = useTheme();
  const badgeColor = badgeColors[color];
  const backgroundColor = color === "gray" ? themeColor("muted") : hexToRgba(badgeColor, 0.18);
  
  return (
    <View
      style={{
        minHeight: 24,
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderRadius: 999,
        borderWidth: cardBorder,
        borderColor: themeColor("border"),
        backgroundColor,
        paddingHorizontal: 10
      }}
    >
      {variant === "dot" ? (
        <View style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: badgeColor }} />
      ) : null}
      <Text style={{ color: themeColor("foreground"), fontFamily: fonts.medium, fontSize: 12 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function hexToRgba(hex: string, alpha: number) {
  const { r, g, b } = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
