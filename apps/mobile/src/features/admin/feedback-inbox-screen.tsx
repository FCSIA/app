import { useDeferredValue, useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { ChevronRight, Inbox, MessageSquare, Paperclip, TriangleAlert } from "lucide-react-native";
import { AppDetailHeader, Screen } from "@/components/screen";
import { Avatar, Button, Empty, PressableScale, RowGroup, SkeletonList, Txt } from "@/components/ui";
import { useStreamPaginatedQuery } from "@/lib/convex-react";
import { timeAgo } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { layout, rowInset, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { FEEDBACK_STATUSES, STAFF_FEEDBACK_STATUS_LABELS, type FeedbackStatus } from "~/apps/shared/feedback-status";
import { adminFeedbackHref } from "~/apps/shared/routes";
import { displayName } from "~/apps/shared/user-name";

const PAGE_SIZE = 20;
const segments = FEEDBACK_STATUSES.map((value) => ({ value, label: STAFF_FEEDBACK_STATUS_LABELS[value] }));

/** What people sent from the feedback form, sorted by where each item stands. */
export function FeedbackInboxScreen() {
  const { color } = useTheme();
  const [status, setStatus] = useState<FeedbackStatus>("PENDING");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const reports = useStreamPaginatedQuery(
    api.moderation.reports.listFeedbackPage,
    { status, search: deferredSearch || undefined },
    { initialNumItems: PAGE_SIZE },
  );
  const hasMore = reports.status === "CanLoadMore" || reports.status === "LoadingMore";

  return (
    <Screen
      header={
        <AppDetailHeader
          title="Feedback"
          menu={{ label: "Choose which feedback to see", options: segments, value: status, onChange: setStatus }}
          search={{ value: search, onChange: setSearch, placeholder: "Search feedback" }}
        />
      }
      keyboardShouldPersistTaps="handled"
    >
      {reports.status === "LoadingFirstPage" ? <SkeletonList count={5} /> : null}
      {reports.status !== "LoadingFirstPage" && !reports.results.length ? (
        <Empty
          icon={Inbox}
          title={deferredSearch ? "Nothing matches that" : "Nothing here"}
          body={hasMore ? "Load more to keep looking." : undefined}
        />
      ) : null}
      {reports.results.length ? <RowGroup inset={rowInset(40)}>
        {reports.results.map((report) => {
          const person = displayName(report.submitter);
          return (
            <PressableScale
              key={report._id}
              accessibilityLabel={`Feedback from ${person}: ${report.reason}`}
              onPress={() => router.push(adminFeedbackHref(report._id) as Href)}
              style={{
                minHeight: 60,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              }}
            >
              <Avatar person={report.submitter} size={40} />
              <View style={{ flex: 1, gap: layout.textGap }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Txt numberOfLines={1} style={{ flexShrink: 1, fontWeight: "600" }}>{person}</Txt>
                  <Txt variant="caption" tone="muted">{timeAgo(report._creationTime)}</Txt>
                  {report.imageCount ? <Mark icon={Paperclip} label={`${report.imageCount}`} /> : null}
                  {report.responseCount ? <Mark icon={MessageSquare} label={`${report.responseCount}`} /> : null}
                  {report.githubIssueSyncState === "FAILED" ? <TriangleAlert accessibilityLabel="Not on GitHub" size={14} color={color("mutedForeground")} strokeWidth={1.75} /> : null}
                </View>
                <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>{report.reason}</Txt>
              </View>
              <ChevronRight size={18} color={color("mutedForeground")} strokeWidth={1.75} />
            </PressableScale>
          );
        })}
      </RowGroup> : null}
      {hasMore ? (
        <Button title="Load more" variant="secondary" loading={reports.status === "LoadingMore"} onPress={() => reports.loadMore(PAGE_SIZE)} />
      ) : null}
    </Screen>
  );
}

function Mark({ icon: Icon, label }: { icon: typeof Paperclip; label: string }) {
  const { color } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
      <Icon size={12} color={color("mutedForeground")} strokeWidth={1.75} />
      <Txt variant="caption" tone="muted">{label}</Txt>
    </View>
  );
}
