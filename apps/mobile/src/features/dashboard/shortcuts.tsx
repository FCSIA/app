import { View } from "react-native";
import type { Href } from "expo-router";
import { MapPinned, QrCode, Ticket, UsersRound, type LucideIcon } from "lucide-react-native";
import { RoundLink } from "@/components/round-link";

const SHORTCUTS: { label: string; hint: string; href: Href; icon: LucideIcon }[] = [
  { label: "Find a room", hint: "Opens Route Finder", href: "/route-finder", icon: MapPinned },
  { label: "Friends", hint: "Shows who shares your classes", href: "/calendar?view=friends", icon: UsersRound },
  { label: "Flex pass", hint: "Shows your Flex Friday pass", href: "/flex-friday/pass", icon: QrCode },
  { label: "Events", hint: "Lists upcoming events", href: "/calendar?view=events", icon: Ticket },
];

/** The four things students reach for between classes. */
export function Shortcuts() {
  return (
    <View style={{ flexDirection: "row" }}>
      {SHORTCUTS.map((shortcut) => <RoundLink key={shortcut.label} {...shortcut} />)}
    </View>
  );
}
