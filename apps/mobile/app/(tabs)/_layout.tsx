import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppTabsContext } from "@/components/app-tabs-context";
import { useLiveCurrentUser } from "@/lib/auth";
import { useConvexAuth, useQuery } from "@/lib/convex-react";
import { usePrewarmTab } from "@/lib/route-prewarm";
import type { PrewarmTab } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { api } from "~/apps/convex/src/_generated/api";
import { isStudent } from "~/apps/shared/roles";

const PREWARMED = new Set<string>(["dashboard", "calendar", "clubs", "notifications"] satisfies PrewarmTab[]);

/** The website's own Lucide icons, all drawn as the same thin outline. */
const ICONS = {
  home: require("../../assets/tabs/home.png"),
  schedule: require("../../assets/tabs/schedule.png"),
  calendar: require("../../assets/tabs/calendar.png"),
  clubs: require("../../assets/tabs/clubs.png"),
  notifications: require("../../assets/tabs/notifications.png"),
  profile: require("../../assets/tabs/profile.png"),
};

/** The phone's own tab bar, icons only; VoiceOver still reads each name. Every other page opens on top of it. */
export default function TabsLayout() {
  const auth = useConvexAuth();
  const user = useLiveCurrentUser();
  const prewarm = usePrewarmTab(user);
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useQuery(api.notifications.inbox.unreadCount, auth.isAuthenticated ? {} : "skip")?.count ?? 0;

  if (!auth.isLoading && !auth.isAuthenticated) return <Redirect href="/login" />;

  const student = isStudent(user);
  const tabs = [
    { name: "dashboard", label: "Home", icon: ICONS.home },
    { name: "calendar", label: student ? "Schedule" : "Calendar", icon: student ? ICONS.schedule : ICONS.calendar },
    { name: "clubs", label: "Clubs", icon: ICONS.clubs },
    { name: "notifications", label: unread ? `Notifications, ${unread} unread` : "Notifications", icon: ICONS.notifications, badge: unread },
    { name: "profile", label: "Profile", icon: ICONS.profile },
  ];

  return (
    <AppTabsContext value={insets}>
      <NativeTabs
        tintColor={color("primary")}
        badgeBackgroundColor={color("primary")}
        badgeTextColor={color("primaryForeground")}
        minimizeBehavior="never"
        screenListeners={({ route }) => ({
          tabPress: () => {
            if (PREWARMED.has(route.name)) prewarm(route.name as PrewarmTab);
          },
        })}
      >
        {tabs.map(({ name, label, icon, badge }) => (
          <NativeTabs.Trigger
            key={name}
            name={name}
            accessibilityLabel={label}
            disableAutomaticContentInsets
            contentStyle={{ backgroundColor: color("background") }}
          >
            <NativeTabs.Trigger.Icon src={icon} renderingMode="template" />
            <NativeTabs.Trigger.Label hidden />
            {badge ? <NativeTabs.Trigger.Badge>{badge > 99 ? "99+" : String(badge)}</NativeTabs.Trigger.Badge> : null}
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </AppTabsContext>
  );
}
