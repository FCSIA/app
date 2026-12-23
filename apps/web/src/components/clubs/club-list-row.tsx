"use client";

import type { ReactNode } from "react";
import { UsersRound } from "lucide-react";

import { useClubEntryHref } from "@/components/clubs/use-club-entry-href";
import { ClubMark } from "@/components/media/club-mark";
import { FullnessRing } from "@/components/clubs/fullness-ring";
import type { ClubSummary } from "@/components/clubs/types";
import { Badge } from "@/components/ui/badge";
import { Card, type CardProps } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function ClubListRow({
  club,
  joined = false,
  badge,
  index,
  density = "default",
  meta,
}: {
  club: ClubSummary;
  density?: "default" | "compact";
  meta?: ReactNode;
  joined?: boolean;
  badge?: ReactNode;
  /** Forwarded by CardGroup so the rendered Card can register its geometry. */
  index?: CardProps["index"];
}) {
  const clubEntryHref = useClubEntryHref();

  return (
    <Card
      index={index}
      href={clubEntryHref(club._id)}
      label={`Open ${club.name}`}
      className={cn("group gap-3 px-3 py-2.5", density === "compact" ? "min-h-12 px-4" : "min-h-[4.5rem]")}
    >
      <ClubMark club={club} size={density === "compact" ? "sm" : "md"} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-foreground">
            {club.name}
          </h3>
          {badge}
          {joined ? (
            <Badge className="h-5 shrink-0 px-1.5 text-[10px]">Joined</Badge>
          ) : null}
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
          {meta ?? (density === "compact" ? `${club._count?.members ?? 0} members` : club.description || "No description yet.")}
        </p>
      </div>
      <div className={cn("hidden shrink-0 items-center gap-3 pr-2 text-xs tabular-nums text-muted-foreground", density !== "compact" && "sm:flex")}>
        <span
          className={cn(
            "inline-flex items-center gap-1",
            club.memberLimit != null &&
              (club._count?.members ?? 0) >= club.memberLimit &&
              "text-destructive",
          )}
          title="Members"
        >
          {club.memberLimit != null ? (
            <FullnessRing members={club._count?.members ?? 0} limit={club.memberLimit} />
          ) : (
            <UsersRound className="size-3.5" />
          )}
          {club._count?.members ?? 0}
          {club.memberLimit != null ? ` / ${club.memberLimit}` : null}
        </span>
      </div>
    </Card>
  );
}
