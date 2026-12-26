"use client";

import { isSuperAdmin } from "~/apps/shared/roles";
import { displayName } from '~/apps/shared/user-name';

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQueries, useQuery } from "@/lib/convex-react";
import { ArrowRight, Check, Shield, UsersRound, X } from "lucide-react";
import { api } from "~/apps/convex/src/_generated/api";
import { AppShell } from "@/components/layout/AppShell";
import { useAnnouncementFeedClock } from "@/components/announcements/use-announcement-feed-clock";
import { ClubListRow } from "@/components/clubs/club-list-row";
import { ClubMark } from "@/components/media/club-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardGroup } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { CARD_SURFACE_FOREGROUND } from "@/lib/surface-classes";
import { cn } from "@/lib/utils";

const CLUB_SKELETON_IDS = [
  "club-skeleton-1",
  "club-skeleton-2",
  "club-skeleton-3",
];

export default function ClubsLandingPage() {
  return <ClubsLandingWorkspace />;
}

function ClubsLandingWorkspace() {
  const user = useCurrentUser();
  const { toast } = useToast();

  const hasAdministrativeClubAccess = isSuperAdmin(user);

  const allClubsData = useQuery(
    api.clubs.management.getAll,
    hasAdministrativeClubAccess ? {} : "skip",
  );
  const myData = useQuery(
    api.clubs.management.getMyClubs,
    hasAdministrativeClubAccess ? "skip" : { includeActivity: true, activityLimit: 10 },
  );
  const minuteNow = useAnnouncementFeedClock(60_000);
  // Asking from a fixed time keeps the query's arguments, and so its result, steady
  // from minute to minute. Events that have started since are hidden below.
  const [eventsFrom] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  const invites =
    useQuery(
      api.clubs.management.listMyInvites,
      hasAdministrativeClubAccess ? "skip" : {},
    ) ?? [];
  const respondToInvite = useMutation(api.clubs.invitations.respondToInvite);

  const myClubs = useMemo(() => {
    const activityByClubId = new Map(
      (myData?.clubs ?? []).map((club) => [club._id, club]),
    );
    const entries = [
      ...(myData?.memberOf ?? []).map((c) => ({
        ...c,
        kind: "member" as const,
      })),
      ...(myData?.sponsoring ?? []).map((c) => ({
        ...c,
        kind: "sponsor" as const,
      })),
    ];
    const map = new Map<
      string,
      (typeof entries)[number] & {
        unreadChannels?: number;
        unreadHasMore?: boolean;
      }
    >();
    for (const entry of entries) {
      const activity = activityByClubId.get(entry._id);
      map.set(entry._id, {
        ...entry,
        unreadChannels: activity?.unreadChannels,
        unreadHasMore: activity?.unreadHasMore,
      });
    }
    return Array.from(map.values());
  }, [myData]);

  const eventRequests = useMemo(() => {
    if (hasAdministrativeClubAccess || !user) return {};
    const requests: Record<string, { query: typeof api.events.events.nextForClubs; args: { clubIds: typeof myClubs[number]['_id'][]; from: number } }> = {};
    for (let i = 0; i < myClubs.length; i += 10) {
      requests[String(i)] = { query: api.events.events.nextForClubs, args: { clubIds: myClubs.slice(i, i + 10).map((club) => club._id), from: eventsFrom } };
    }
    return requests;
  }, [hasAdministrativeClubAccess, user, myClubs, eventsFrom]);
  const eventResults = useQueries(eventRequests);
  const nextEventsByClubId = new Map<string, { title: string; startAt: number }>();
  for (const result of Object.values(eventResults)) {
    // The next event is extra: without it the club list still stands.
    if (!result || result instanceof Error) continue;
    for (const event of result) if (event.startAt >= minuteNow) nextEventsByClubId.set(event.clubId, event);
  }

  const listedClubs = hasAdministrativeClubAccess
    ? (allClubsData ?? [])
    : myClubs;
  const memberClubById = new Map(myClubs.map((club) => [club._id, club]));
  const isLoading = hasAdministrativeClubAccess
    ? allClubsData === undefined
    : myData === undefined;

  const headerSlot = (
    <div className="min-w-0">
      <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
        Clubs
      </h1>
    </div>
  );

  return (
    <AppShell
      headerSlot={headerSlot}
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        {invites.length > 0 ? (
          <section
            className="flex flex-col gap-2"
            aria-labelledby="club-invites-heading"
          >
            <h2 id="club-invites-heading" className="text-sm font-semibold">
              Club invites{" "}
              <span className="ml-2 font-normal tabular-nums text-muted-foreground">
                {invites.length}
              </span>
            </h2>
            <div className="divide-y divide-border/30">
              {invites.map((invite) => (
                <div
                  key={invite._id}
                  className="flex min-h-14 items-center gap-3 px-3 py-2"
                >
                  <ClubMark club={invite.club} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {invite.club.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      From {displayName(invite.sender)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    leadingIcon={Check}
                    onClick={() => {
                      void respondToInvite({
                        inviteId: invite._id,
                        accept: true,
                      }).then((result) =>
                        toast(
                          result.kind === "memberLimitReached"
                            ? {
                                title: "Club is full",
                                description:
                                  "A member spot must open before you can accept this invite.",
                                variant: "destructive",
                              }
                            : { title: "Invite accepted" },
                        ),
                      );
                    }}
                  >
                    Accept
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Decline ${invite.club.name} invite`}
                    onClick={() => {
                      void respondToInvite({
                        inviteId: invite._id,
                        accept: false,
                      }).then(() => toast({ title: "Invite declined" }));
                    }}
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section
          className="flex flex-col gap-2"
          aria-labelledby="club-list-heading"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="club-list-heading" className="text-sm font-semibold">
              {hasAdministrativeClubAccess ? "All clubs" : "Your clubs"}{" "}
              {!isLoading ? (
                <span className="ml-2 font-normal tabular-nums text-muted-foreground">
                  {listedClubs.length}
                </span>
              ) : null}
            </h2>
            {hasAdministrativeClubAccess || myClubs.length > 0 ? (
              <Button asChild variant="tertiary" trailingIcon={ArrowRight}>
                <Link href="/clubs/discover">
                  {hasAdministrativeClubAccess
                    ? "Search clubs"
                    : "Discover more clubs"}
                </Link>
              </Button>
            ) : null}
          </div>
          {isLoading ? (
            <div className="flex flex-col gap-2 p-3">
              {CLUB_SKELETON_IDS.map((id) => (
                <Skeleton key={id} className="h-[4.5rem] w-full" />
              ))}
            </div>
          ) : listedClubs.length > 0 ? (
            <CardGroup
              orientation="inline"
              border="outlined"
              className={cn("bg-card", CARD_SURFACE_FOREGROUND)}
            >
              {listedClubs.map((club) => {
                const memberClub = memberClubById.get(club._id);
                return (
                  <ClubListRow
                    key={club._id}
                    club={club}
                    unreadChannels={memberClub?.unreadChannels}
                    unreadHasMore={memberClub?.unreadHasMore}
                    nextEvent={
                      memberClub
                        ? nextEventsByClubId.get(club._id)
                        : undefined
                    }
                    badge={
                      memberClub?.kind === "sponsor" ? (
                        <Badge
                          variant="solid"
                          color="indigo"
                          className="shrink-0"
                        >
                          <Shield data-icon="inline-start" />
                          Sponsor
                        </Badge>
                      ) : undefined
                    }
                  />
                );
              })}
            </CardGroup>
          ) : (
            <Empty size="inline">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersRound />
                </EmptyMedia>
                <EmptyTitle>
                  {hasAdministrativeClubAccess
                    ? "No clubs available yet"
                    : "You haven't joined a club yet"}
                </EmptyTitle>
                <EmptyDescription>
                  {hasAdministrativeClubAccess
                    ? "Active clubs will appear here."
                    : "Browse the directory to find clubs you can join."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button asChild trailingIcon={ArrowRight}>
                  <Link href="/clubs/discover">Discover clubs</Link>
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </section>
      </div>
    </AppShell>
  );
}
