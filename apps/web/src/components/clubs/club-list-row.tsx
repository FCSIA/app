"use client";

import type { ReactNode } from "react";
import { format } from "date-fns";
import { CalendarDays, UsersRound } from "lucide-react";

import { useClubEntryHref } from "@/components/clubs/use-club-entry-href";
import { ClubMark } from "@/components/media/club-mark";
import { FullnessRing } from "@/components/clubs/fullness-ring";
import type { ClubSummary } from "@/components/clubs/types";
import { Badge } from "@/components/ui/badge";
import { Card, type CardProps } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function formatUnread(unreadChannels?: number, unreadHasMore?: boolean) {
  if (unreadChannels != null && unreadChannels > 0) {
    return `${unreadChannels}${unreadHasMore ? "+" : ""} unread`;
  }
  if (unreadChannels === 0 && unreadHasMore) return "Unread";
  return null;
}

export function ClubListRow({
  club,
  joined = false,
  badge,
  index,
  density = "default",
  unreadChannels,
  unreadHasMore,
  nextEvent,
}: {
  club: ClubSummary;
  density?: "default" | "compact";
  joined?: boolean;
  badge?: ReactNode;
  /** Known unread channel count for this club, when activity was loaded. */
  unreadChannels?: number;
  /** The unread scan hit its cap, so the count may be higher. */
  unreadHasMore?: boolean;
  /** The club's earliest upcoming published event. */
  nextEvent?: { title: string; startAt: number } | null;
  /** Forwarded by CardGroup so the rendered Card can register its geometry. */
  index?: CardProps["index"];
}) {
  const clubEntryHref = useClubEntryHref();
  const unreadLabel = formatUnread(unreadChannels, unreadHasMore);
  const nextEventDate = nextEvent
    ? format(new Date(nextEvent.startAt), "EEE, MMM d · h:mm a")
    : null;
  const memberCount = club._count?.members ?? 0;

  return (
    <Card
      index={index}
      href={clubEntryHref(club._id)}
      label={`Open ${club.name}${unreadLabel ? `, ${unreadLabel}` : ""}${nextEvent ? `, next event ${nextEvent.title}` : ""}`}
      className={cn(
        "group gap-3 px-3 py-2.5",
        density === "compact" ? "min-h-12 px-4" : "min-h-[4.5rem]",
      )}
    >
      <ClubMark club={club} size={density === "compact" ? "sm" : "md"} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-foreground">
            {club.name}
          </h3>
          {unreadLabel ? (
            <span className="shrink-0 text-xs font-medium text-primary-ink">
              {unreadLabel}
            </span>
          ) : null}
          {badge}
          {joined ? (
            <Badge className="h-5 shrink-0 px-1.5 text-[10px]">Joined</Badge>
          ) : null}
        </div>
        {density === "default" ? (
          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
            {club.description || "No description yet."}
          </p>
        ) : null}
        {density === "default" && nextEvent && nextEventDate ? (
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground lg:hidden">
            <CalendarDays className="size-3.5 shrink-0" />
            <span className="truncate font-medium text-foreground">
              {nextEvent.title}
            </span>
            <span className="shrink-0">· {nextEventDate}</span>
          </p>
        ) : null}
      </div>
      {density === "default" ? (
        <div className="hidden shrink-0 items-center gap-3 pr-2 text-xs tabular-nums text-muted-foreground sm:flex">
          {nextEvent && nextEventDate ? (
            <div className="hidden max-w-64 min-w-0 items-center gap-2 lg:flex">
              <CalendarDays className="size-4 shrink-0" />
              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-medium text-foreground">
                  {nextEvent.title}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {nextEventDate}
                </p>
              </div>
            </div>
          ) : null}
          <span
            className={cn(
              "inline-flex items-center gap-1",
              club.memberLimit != null &&
                memberCount >= club.memberLimit &&
                "text-destructive",
            )}
            title="Members"
          >
            {club.memberLimit != null ? (
              <FullnessRing members={memberCount} limit={club.memberLimit} />
            ) : (
              <UsersRound className="size-3.5" />
            )}
            {memberCount}
            {club.memberLimit != null ? ` / ${club.memberLimit}` : null}
          </span>
        </div>
      ) : null}
    </Card>
  );
}
