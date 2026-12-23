import type { Href } from "expo-router";
import {
  Bell,
  BookOpen,
  CalendarRange,
  ClipboardList,
  Gamepad2,
  Home,
  MapPinned,
  Megaphone,
  MessageSquareText,
  Presentation,
  Shield,
  Star,
  Ticket,
  UsersRound,
  Waypoints,
  type LucideIcon,
} from "lucide-react-native";
import type { PrewarmTab } from "@/lib/tab-queries";

export type MenuItem = {
  label: string;
  href: Href;
  icon: LucideIcon;
  /** The path, and calendar view if it has one, that it opens. */
  path: string;
  view?: string;
  prewarm?: PrewarmTab;
  badge?: string;
  /** Other words people might search for this page by. */
  keywords?: string;
};

export type MenuSection = { title: string; items: MenuItem[] };

const TAB_PAGES = new Set(["/dashboard", "/calendar", "/clubs", "/notifications"]);

/** Whether a page is a tab, or one of the views under a tab's title. */
export function isTabItem(item: MenuItem) {
  return TAB_PAGES.has(item.path);
}

/** Pages people use daily come first. Profile lists the ones without a tab, and search finds them all. */
export function appMenuSections({ isStudent, canAdmin, canReviewFeedback }: { isStudent: boolean; canAdmin: boolean; canReviewFeedback: boolean }) {
  const top: MenuItem[] = [
    { label: "Home", href: "/dashboard", path: "/dashboard", icon: Home, prewarm: "dashboard", keywords: "dashboard today" },
    { label: "Notifications", href: "/notifications", path: "/notifications", icon: Bell, prewarm: "notifications", keywords: "inbox alerts" },
  ];
  const groups: MenuSection[] = [
    {
      title: "My day",
      items: [
        ...(isStudent
          ? [{ label: "Schedule", href: "/calendar?view=schedule", path: "/calendar", view: "schedule", icon: ClipboardList, prewarm: "calendar", keywords: "classes periods week" } satisfies MenuItem]
          : []),
        ...(isStudent
          ? [{ label: "Friends", href: "/calendar?view=friends", path: "/calendar", view: "friends", icon: UsersRound, prewarm: "calendar", keywords: "classmates" } satisfies MenuItem]
          : []),
        { label: "Calendar", href: "/calendar?view=month", path: "/calendar", view: "month", icon: CalendarRange, keywords: "month reminders dates" },
        { label: "Events", href: "/calendar?view=events", path: "/calendar", view: "events", icon: Ticket },
      ],
    },
    {
      title: "Clubs",
      items: [
        { label: "Clubs", href: "/clubs", path: "/clubs", icon: Waypoints, prewarm: "clubs", keywords: "chat groups" },
      ],
    },
    {
      title: "School",
      items: [
        { label: "Flex Friday", href: "/flex-friday", path: "/flex-friday", icon: Presentation, keywords: "workshops sessions credits" },
        { label: "Announcements", href: "/announcements", path: "/announcements", icon: Megaphone, keywords: "news feed" },
        { label: "Courses", href: "/courses", path: "/courses", icon: BookOpen, keywords: "classes catalog" },
        { label: "Route Finder", href: "/route-finder", path: "/route-finder", icon: MapPinned, keywords: "map rooms directions" },
      ],
    },
    {
      title: "Extras",
      items: [
        { label: "Wrapped", href: "/wrapped", path: "/wrapped", icon: Star, keywords: "year review" },
        { label: "Snake", href: "/snake", path: "/snake", icon: Gamepad2, keywords: "game play" },
        { label: "Feedback", href: "/feedback", path: "/feedback", icon: MessageSquareText, keywords: "report bug problem idea" },
      ],
    },
  ];
  if (canAdmin || canReviewFeedback) {
    const admin: MenuSection = {
      title: "Admin",
      items: [
        ...(canAdmin
          ? [{ label: "Admin workspace", href: "/admin", path: "/admin", icon: Shield, keywords: "users moderation analytics audit roster" } satisfies MenuItem]
          : []),
        ...(canReviewFeedback
          ? [{ label: "Feedback inbox", href: "/admin/feedback", path: "/admin/feedback", icon: MessageSquareText, keywords: "reports replies" } satisfies MenuItem]
          : []),
        ...(isStudent || !canAdmin
          ? []
          : [{ label: "School day", href: "/admin/school-day", path: "/admin/school-day", icon: ClipboardList } satisfies MenuItem]),
      ],
    };
    // Staff open this most, so it leads. For a student with extra access it stays last.
    if (isStudent) groups.push(admin);
    else groups.unshift(admin);
  }
  return { top, groups };
}
