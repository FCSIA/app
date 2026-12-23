import { View } from "react-native";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { layout, radii } from "@/lib/tokens";

export function Stat({ value, label }: { value: string | number; label: string }) {
  const { color, cardBorder, cardShadow } = useTheme();
  return (
    <View
      style={{
        borderRadius: radii.lg,
        borderWidth: cardBorder,
        boxShadow: cardShadow,
        borderColor: color("border"),
        backgroundColor: color("card"),
        padding: layout.cardPadding,
        gap: layout.textGap,
      }}
    >
      <Txt variant="title">{value}</Txt>
      <Txt variant="caption" tone="muted">
        {label}
      </Txt>
    </View>
  );
}
