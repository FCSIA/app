import { View, type ViewProps } from "react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useTheme } from "@/lib/theme";
import { elevation, layout, radii } from "@/lib/tokens";

type CardProps = ViewProps & {
  variant?: "default" | "flat";
  onPress?: () => void;
};

export function Card({ style, variant = "default", onPress, ...props }: CardProps) {
  const { color, cardBorder, cardShadow } = useTheme();
  const content = (
    <View
      style={[
        {
          borderRadius: radii.lg,
          borderWidth: cardBorder,
          boxShadow: cardShadow,
          borderColor: color("border"),
          backgroundColor: variant === "flat" ? color("secondary") : color("card"),
          padding: layout.cardPadding,
          ...elevation.none,
        },
        style
      ]}
      {...props}
    />
  );
  if (!onPress) return content;
  return <PressableScale onPress={onPress}>{content}</PressableScale>;
}
