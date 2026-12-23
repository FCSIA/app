import { View } from "react-native";
import type { Href } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { PressableScale, Txt } from "@/components/ui";
import { openPage } from "@/lib/open-page";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

/** A page as a round icon with its name under it. Four fit across the screen. */
export function RoundLink({ label, hint, href, icon: Icon }: { label: string; hint?: string; href: Href; icon: LucideIcon }) {
  const { color, cardBorder } = useTheme();
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => openPage(href)}
      style={{ width: "25%", alignItems: "center", gap: spacing.sm }}
    >
      <View style={{ width: 60, height: 60, borderRadius: radii.pill, borderWidth: cardBorder, borderColor: color("border"), alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
        <Icon size={24} color={color("primary")} strokeWidth={1.75} />
      </View>
      <Txt variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{label}</Txt>
    </PressableScale>
  );
}
