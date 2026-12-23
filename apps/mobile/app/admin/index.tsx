import { ADMIN_ROLES, hasAnyRole, SUPER_ADMIN_ROLES } from "~/apps/shared/roles";
import { type Href } from "expo-router";
import {
  Ticket,
  ChartLine,
  ClipboardList,
  ContactRound,
  FileText,
  MessageSquareText,
  Megaphone,
  MessageSquareWarning,
  Presentation,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { AdminRouteGuard } from "@/components/admin-route-guard";
import { AppHeader } from "@/components/app-header";
import { Screen } from "@/components/screen";
import { ListRow, RowGroup } from "@/components/ui";
import { canReviewFeedback, useLiveCurrentUser } from "@/lib/auth";
import { openPage } from "@/lib/open-page";
import { spacing } from "@/lib/tokens";

type WorkspaceDestination = {
  title: string;
  detail: string;
  href: Href;
  icon: LucideIcon;
};

export default function AdminWorkspaceScreen() {
  return (
    <AdminRouteGuard>
      <AdminWorkspace />
    </AdminRouteGuard>
  );
}

const destination = (value: WorkspaceDestination) => value;

function AdminWorkspace() {
  const user = useLiveCurrentUser();
  const isAdmin = hasAnyRole(user, ADMIN_ROLES);
  const isSuperAdmin = hasAnyRole(user, SUPER_ADMIN_ROLES);

  const people: WorkspaceDestination[] = [
    {
      title: "People",
      detail: "Accounts, roles and password resets",
      href: "/admin/users",
      icon: Users,
    },
    ...(isSuperAdmin
      ? [destination({
          title: "Roster",
          detail: "Add, update or export accounts by CSV",
          href: "/admin/roster",
          icon: ContactRound,
        })]
      : []),
  ];

  const operations: WorkspaceDestination[] = [
    ...(isAdmin
      ? [
          destination({
            title: "School day",
            detail: "Bell times and special days",
            href: "/admin/school-day",
            icon: ClipboardList,
          }),
          destination({
            title: "Flex Friday",
            detail: "Dates, sessions, workshops, and attendance",
            href: "/flex-friday",
            icon: Presentation,
          }),
        ]
      : []),
    {
      title: "Events",
      detail: "Publish and manage school events",
      href: "/events",
      icon: Ticket,
    },
  ];

  const safety: WorkspaceDestination[] = [
    {
      title: "Announcements",
      detail: "Publish and review school updates",
      href: "/announcements",
      icon: Megaphone,
    },
    {
      title: "Moderation",
      detail: "Resolve reports and manage safety rules",
      href: "/admin/moderation",
      icon: MessageSquareWarning,
    },
    ...(canReviewFeedback(user)
      ? [destination({
          title: "Feedback",
          detail: "Read and answer what people sent",
          href: "/admin/feedback",
          icon: MessageSquareText,
        })]
      : []),
  ];

  const system: WorkspaceDestination[] = [
    ...(isSuperAdmin
      ? [destination({
          title: "Analytics",
          detail: "How the app is being used",
          href: "/admin/analytics",
          icon: ChartLine,
        })]
      : []),
    ...(isAdmin
      ? [destination({
          title: "Wrapped",
          detail: "Snapshot readiness and generation",
          href: "/admin/wrapped",
          icon: Sparkles,
        })]
      : []),
    {
      title: "Audit log",
      detail: "Review administrative activity",
      href: "/admin/audit",
      icon: FileText,
    },
  ];

  return (
    <Screen
      header={<AppHeader title="Admin" />}
      contentContainerStyle={{ gap: spacing.xl }}
    >
      <WorkspaceGroup title="People" destinations={people} />
      <WorkspaceGroup title="School operations" destinations={operations} />
      <WorkspaceGroup title="Communication and safety" destinations={safety} />
      <WorkspaceGroup title="System" destinations={system} />
    </Screen>
  );
}

function WorkspaceGroup({
  title,
  destinations,
}: {
  title: string;
  destinations: WorkspaceDestination[];
}) {
  return (
    <RowGroup title={title}>
      {destinations.map((destination) => (
        <ListRow
          key={destination.title}
          icon={destination.icon}
          title={destination.title}
          accessibilityLabel={`${destination.title}. ${destination.detail}`}
          onPress={() => openPage(destination.href)}
        />
      ))}
    </RowGroup>
  );
}
