import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { Button, PressableScale, Section, Txt, useToast } from "@/components/ui";
import { reportedItemTitle, reviewAge } from "@/features/dashboard/needs-you-summary";
import { HomeSurface } from "@/features/dashboard/home-ui";
import { useMutation, useQuery, useTransientQuery } from "@/lib/convex-react";
import { resolveAppHref } from "@/lib/deep-link-route";
import { openPage } from "@/lib/open-page";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { layout, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { displayName } from "~/apps/shared/user-name";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type NeedsYou = FunctionReturnType<typeof api.dashboard.needsYou.list>;
type NeedsYouItem = NeedsYou["items"][number];

const KINDS = {
  announcement: { label: "Announcement draft", action: null },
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
export function NeedsYouWidget({ data, now }: { data: NeedsYou | undefined; now: Date }) {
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
      if (item.kind === "event") await approveEvent({ eventId: id as Id<"events"> });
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

  const showsPartialList = data.hasMore || data.total > data.items.length;
  return (
    <Section
      title="Needs you"
      action={showsPartialList ? <Txt variant="caption" tone="muted">{data.total}{data.hasMore ? "+" : ""} pending</Txt> : undefined}
    >
      <HomeSurface>
        {data.items.map((item, index) => {
          const { action } = KINDS[item.kind];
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
              {item.kind === "reports" ? (
                <ReportedItemRow item={item} now={now} />
              ) : (
                <ReviewRow item={item} now={now} title={item.title} showChevron={!action} />
              )}
              {action ? (
                <Button
                  title={action}
                  accessibilityLabel={`${action} ${item.title}`}
                  size="sm"
                  variant="secondary"
                  disabled={pending !== null}
                  loading={pending === item.id}
                  onPress={() => void accept(item)}
                />
              ) : null}
            </View>
          );
        })}
      </HomeSurface>
    </Section>
  );
}

function ReportedItemRow({ item, now }: { item: NeedsYouItem; now: Date }) {
  const reportId = item.id.slice("report:".length);
  const report = useTransientQuery(api.moderation.reports.getReport, { reportId });
  const content = useTransientQuery(api.moderation.reports.getReportedContent, { reportId });
  const author = report?.reportedUser ? displayName(report.reportedUser) : undefined;
  const title = reportedItemTitle(report?.contentType, content);
  return (
    <ReviewRow
      item={item}
      now={now}
      title={author ? `${author}: ${title}` : title}
      reason={item.title}
      showChevron
    />
  );
}

function ReviewRow({ item, now, title, reason, showChevron }: {
  item: NeedsYouItem;
  now: Date;
  title: string;
  reason?: string;
  showChevron: boolean;
}) {
  const { color } = useTheme();
  const kind = KINDS[item.kind];
  const age = reviewAge(item.createdAt, now.getTime());

  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={[`Review ${kind.label.toLowerCase()}`, title, reason, age.label].filter(Boolean).join(", ")}
      onPress={() => openPage(resolveAppHref(item.href) as Href)}
      style={{ flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: layout.rowPadding }}
    >
      <View style={{ flex: 1, gap: layout.textGap }}>
        <Txt numberOfLines={2} style={{ fontWeight: "600" }}>{title}</Txt>
        {reason ? <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>{reason}</Txt> : null}
        <Txt variant="caption" tone="muted">
          {kind.label} · <Txt variant="caption" tone={age.longWait ? "primary" : "muted"}>{age.label}</Txt>
        </Txt>
      </View>
      {showChevron ? <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} /> : null}
    </PressableScale>
  );
}
