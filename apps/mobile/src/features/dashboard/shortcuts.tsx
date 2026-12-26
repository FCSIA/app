import { View } from "react-native";
import type { Href } from "expo-router";
import { MapPinned, QrCode, Ticket, UsersRound, type LucideIcon } from "lucide-react-native";
import { PressableScale, Txt } from "@/components/ui";
import { openPage } from "@/lib/open-page";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

const SHORTCUTS: { label: string; hint: string; href: Href; icon: LucideIcon }[] = [
  { label: "Find a room", hint: "Opens Route Finder", href: "/route-finder", icon: MapPinned },
  { label: "Friends", hint: "Shows who shares your classes", href: "/calendar?view=friends", icon: UsersRound },
  { label: "Flex pass", hint: "Shows your Flex Friday pass", href: "/flex-friday/pass", icon: QrCode },
  { label: "Events", hint: "Lists upcoming events", href: "/calendar?view=events", icon: Ticket },
];

/** The four things students reach for between classes. */
export function Shortcuts() {
  const { color, cardBorder } = useTheme();
  return (
    <View style={{ flexDirection: "row" }}>
      {SHORTCUTS.map(({ label, hint, href, icon: Icon }) => (
        <PressableScale
          key={label}
          accessibilityLabel={label}
          accessibilityHint={hint}
          onPress={() => openPage(href)}
          style={{ flex: 1, alignItems: "center", gap: spacing.sm }}
        >
          <View style={{ width: 60, height: 60, borderRadius: radii.pill, borderWidth: cardBorder, borderColor: color("border"), alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
            <Icon size={24} color={color("foreground")} strokeWidth={1.75} />
          </View>
          <Txt variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15} style={{ paddingHorizontal: spacing.xs }}>{label}</Txt>
        </PressableScale>
      ))}
    </View>
  );
}
