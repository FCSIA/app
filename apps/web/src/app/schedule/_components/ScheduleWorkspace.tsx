"use client";

import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { PageFrame } from "@/components/layout/page-frame";
import { routePath } from "@/lib/routes";
import { SCHEDULE_FRIENDS_HREF } from "~/apps/shared/routes";
import { FriendsDayPanel } from "./FriendsDayPanel";
import { ManageBlocksPanel } from "./ManageBlocksPanel";
import { MySchedulePanel } from "./MySchedulePanel";
import { useScheduleWorkspace } from "./ScheduleWorkspaceProvider";
import { ScheduleWorkspaceSkeleton } from "./ScheduleWorkspaceSkeleton";

export function ScheduleWorkspace() {
  const searchParams = useSearchParams();
  const {
    canEditOwnSchedule,
    canManageBlocks,
    isLoading,
    selectedTab,
  } = useScheduleWorkspace();
  const requestedSection = searchParams?.get("section");
  const section = requestedSection === "templates" || requestedSection === "config" ? requestedSection : "dates";
  const heading = selectedTab === "friends" ? "Friends" : selectedTab === "admin" ? ({ dates: "Calendar dates", templates: "Templates", config: "School config" }[section]) : "Schedule";

  if (isLoading) return <ScheduleWorkspaceSkeleton />;

  return (
    <AppShell
      activeHref={selectedTab === "friends" ? SCHEDULE_FRIENDS_HREF : routePath("schedule")}
      pageNavigation={canManageBlocks ? {
        parentHref: "/schedule",
        label: "Day plans",
        items: (["dates", "templates", "config"] as const).map((item) => {
          const params = new URLSearchParams(searchParams?.toString());
          params.set("tab", "admin");
          params.set("section", item);
          return {
            href: `/schedule?${params}`,
            label: { dates: "Calendar dates", templates: "Templates", config: "School config" }[item],
            isActive: selectedTab === "admin" && section === item,
          };
        }),
      } : undefined}
      headerSlot={<h1 className="truncate text-lg font-semibold tracking-tight text-foreground">{heading}</h1>}
    >
      <PageFrame className="gap-5">
        {canEditOwnSchedule && selectedTab === "my" ? <MySchedulePanel /> : null}
        {canEditOwnSchedule && selectedTab === "friends" ? <FriendsDayPanel /> : null}
        {canManageBlocks && selectedTab === "admin" ? <ManageBlocksPanel /> : null}
      </PageFrame>
    </AppShell>
  );
}
