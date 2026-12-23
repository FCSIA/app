import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { Button, PressableScale, Section, Txt, useToast } from "@/components/ui";
import { HomeSurface } from "@/features/dashboard/home-ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { resolveAppHref } from "@/lib/deep-link-route";
import { openPage } from "@/lib/open-page";
import { errorMessage } from "@/lib/errors";
import { timeAgo } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { layout, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type NeedsYou = FunctionReturnType<typeof api.dashboard.needsYou.list>;
type NeedsYouItem = NeedsYou["items"][number];

const KINDS = {
  announcement: { label: "Announcement", action: "Approve" },
  event: { label: "Event", action: "Approve" },
  invite: { label: "Calendar invite", action: "Accept" },
  "club-invite": { label: "Club invite", action: "Accept" },
  changes: { label: "Needs changes", action: null },
  reports: { label: "Report", action: null },
  feedback: { label: "Feedback", action: null },
} satisfies Record<NeedsYouItem["kind"], { label: string; action: string | null }>;

export function useNeedsYou() {
  return useQuery(api.dashboard.needsYou.list, {});
}

/** Invites to answer and posts to approve. Shows nothing when nothing is waiting. */
export function NeedsYouWidget() {
  const data = useNeedsYou();
  const approveAnnouncement = useMutation(api.announcements.feed.approve);
  const approveEvent = useMutation(api.events.approvals.approveEvent);
  const answerInvite = useMutation(api.events.calendar.respondToInvite);
  const answerClubInvite = useMutation(api.clubs.invitations.respondToInvite);
  const { color } = useTheme();
  const { showToast } = useToast();
  const [pending, setPending] = useState<string | null>(null);

  if (!data?.items.length) return null;

  async function accept(item: NeedsYouItem) {
    const id = item.id.slice(item.id.indexOf(":") + 1);
    setPending(item.id);
    try {
      if (item.kind === "announcement") await approveAnnouncement({ announcementId: id as Id<"announcements"> });
      else if (item.kind === "event") await approveEvent({ eventId: id as Id<"events"> });
      else if (item.kind === "invite") await answerInvite({ inviteId: id as Id<"calendarInvites">, accept: true });
      else if (item.kind === "club-invite") {
        const result = await answerClubInvite({ inviteId: id as Id<"clubInvites">, accept: true });
        if (result.kind === "memberLimitReached") {
          showToast({ title: "Club is full", body: "You can join when a spot opens." });
          return;
        }
      }
      showToast({ title: KINDS[item.kind].action === "Approve" ? "Approved" : "Accepted", tone: "success" });
    } catch (error) {
      showToast({ title: KINDS[item.kind].action === "Approve" ? "Not approved" : "Invite not accepted", body: errorMessage(error), tone: "warning" });
    } finally {
      setPending(null);
    }
  }

  return (
    <Section
      title="Needs you"
      action={<Txt variant="caption" tone="muted">{data.total}{data.hasMore ? "+" : ""}</Txt>}
    >
      <HomeSurface>
        {data.items.map((item, index) => {
          const kind = KINDS[item.kind];
          return (
            <View
              key={item.id}
              style={{
                minHeight: 64,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                borderTopWidth: index ? StyleSheet.hairlineWidth : 0,
                borderTopColor: color("border"),
              }}
            >
              <PressableScale
                accessibilityRole="link"
                accessibilityLabel={`Review ${item.title}`}
                onPress={() => openPage(resolveAppHref(item.href) as Href)}
                style={{ flex: 1, minWidth: 0, gap: layout.textGap, paddingVertical: layout.rowPadding }}
              >
                <Txt numberOfLines={2} style={{ fontWeight: "600" }}>{item.title}</Txt>
                <Txt variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>{kind.label}<Txt variant="label" tone="muted" style={{ fontWeight: "400" }}>{`  ${timeAgo(item.createdAt)}`}</Txt></Txt>
              </PressableScale>
              {kind.action ? (
                <Button
                  title={kind.action}
                  accessibilityLabel={`${kind.action} ${item.title}`}
                  size="sm"
                  variant="secondary"
                  disabled={pending !== null}
                  loading={pending === item.id}
                  onPress={() => void accept(item)}
                />
              ) : (
                <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} />
              )}
            </View>
          );
        })}
      </HomeSurface>
    </Section>
  );
}
