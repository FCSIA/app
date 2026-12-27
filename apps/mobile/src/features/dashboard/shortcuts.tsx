import { View, useWindowDimensions } from "react-native";
import type { Href } from "expo-router";
import { MapPinned, QrCode, Ticket, UsersRound, type LucideIcon } from "lucide-react-native";
import { appMenuSections } from "@/components/app-menu-items";
import { PressableScale, Txt } from "@/components/ui";
import { staffShortcutItems } from "@/features/dashboard/staff-shortcuts";
import { canAccessAdminWorkspace, canReviewFeedback, type AppUser } from "@/lib/auth";
import { openPage } from "@/lib/open-page";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

type Shortcut = { label: string; hint?: string; href: Href; icon: LucideIcon };

const STUDENT_SHORTCUTS: Shortcut[] = [
  { label: "Find a room", hint: "Opens Route Finder", href: "/route-finder", icon: MapPinned },
  { label: "Friends", hint: "Shows who shares your classes", href: "/calendar?view=friends", icon: UsersRound },
  { label: "Flex pass", hint: "Shows your Flex Friday pass", href: "/flex-friday/pass", icon: QrCode },
  { label: "Events", hint: "Lists upcoming events", href: "/calendar?view=events", icon: Ticket },
];

export function Shortcuts({ user, isStudent }: { user: AppUser; isStudent: boolean }) {
  const { color, cardBorder } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const shortcuts: Shortcut[] = isStudent ? STUDENT_SHORTCUTS : staffShortcutItems(appMenuSections({
    isStudent: false,
    canAdmin: canAccessAdminWorkspace(user),
    canReviewFeedback: canReviewFeedback(user),
  }).groups.flatMap(({ items }) => items));
  const columns = width < 360 || fontScale >= 1.3 ? 2 : shortcuts.length;

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.md }}>
      {shortcuts.map(({ label, hint, href, icon: Icon }) => (
        <PressableScale
          key={label}
          accessibilityLabel={label}
          accessibilityHint={hint}
          onPress={() => openPage(href)}
          style={{ width: `${100 / columns}%`, alignItems: "center", gap: spacing.sm }}
        >
          <View style={{ width: 60, height: 60, borderRadius: radii.pill, borderWidth: cardBorder, borderColor: color("border"), alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
            <Icon size={24} color={color("foreground")} strokeWidth={1.75} />
          </View>
          {/* A long single word borrows room from the gaps beside it instead of breaking in the middle. */}
          <Txt
            variant="caption"
            numberOfLines={label.includes(" ") ? 2 : 1}
            adjustsFontSizeToFit={!label.includes(" ")}
            style={{ textAlign: "center", ...(label.includes(" ") ? { paddingHorizontal: spacing.xs } : { marginHorizontal: -spacing.md }) }}
          >
            {label}
          </Txt>
        </PressableScale>
      ))}
    </View>
  );
}
