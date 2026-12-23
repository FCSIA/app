import { View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { Badge, Button, Card, Empty, PressableScale, RowGroup, Skeleton, Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { layout, spacing } from "@/lib/tokens";
import type { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { durationLabel, serviceDateLabel } from "~/apps/shared/volunteer-format";

export type VolunteerLog = FunctionReturnType<typeof api.clubs.volunteering.listMine>["page"][number];
export type InspectLog = (logId: Id<"clubVolunteerLogs">) => void;
type Page<T> = {
  results: T[];
  status: "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";
  loadMore: (count: number) => void;
};

export const VOLUNTEER_PAGE_SIZE = 25;

const STATUS = {
  APPROVED: { label: "Approved", color: "green" },
  DECLINED: { label: "Declined", color: "red" },
  PENDING: { label: "Pending", color: "amber" },
} as const;

export function VolunteerStatus({ status }: { status: VolunteerLog["status"] }) {
  return <Badge {...STATUS[status]} />;
}

export function VolunteerLoading() {
  return (
    <View accessibilityLabel="Loading volunteer hours" style={{ gap: spacing.sm }}>
      <Skeleton style={{ height: 44 }} />
      <Skeleton style={{ height: 44 }} />
    </View>
  );
}

/** Totals side by side in one card. */
export function VolunteerMetrics({ items }: { items: { label: string; value: string }[] }) {
  return (
    <Card style={{ flexDirection: "row", gap: spacing.lg }}>
      {items.map((item) => (
        <View key={item.label} accessible accessibilityLabel={`${item.value} ${item.label}`} style={{ flex: 1, gap: layout.textGap }}>
          <Txt variant="section" numberOfLines={1} adjustsFontSizeToFit>{item.value}</Txt>
          <Txt variant="caption" tone="muted">{item.label}</Txt>
        </View>
      ))}
    </Card>
  );
}

export function LoadMore({ page }: { page: Pick<Page<unknown>, "status" | "loadMore"> }) {
  if (page.status !== "CanLoadMore" && page.status !== "LoadingMore") return null;
  return (
    <Button
      title="Load more"
      size="sm"
      variant="secondary"
      loading={page.status === "LoadingMore"}
      onPress={() => page.loadMore(VOLUNTEER_PAGE_SIZE)}
    />
  );
}

/** A tappable row inside a RowGroup. */
export function VolunteerRow({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { color } = useTheme();
  return (
    <PressableScale
      accessibilityLabel={label}
      haptic={false}
      onPress={onPress}
      style={{
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>{children}</View>
      <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} />
    </PressableScale>
  );
}

export function VolunteerLogList({
  page,
  showMember = false,
  empty,
  onInspect,
}: {
  page: Page<VolunteerLog>;
  showMember?: boolean;
  empty: { title: string; body?: string };
  onInspect: InspectLog;
}) {
  if (page.status === "LoadingFirstPage") return <VolunteerLoading />;
  if (!page.results.length) return <Empty {...empty} />;
  return (
    <View style={{ gap: spacing.md }}>
      <RowGroup inset={spacing.lg}>
      {page.results.map((log) => {
        const details = [showMember ? log.studentName : null, serviceDateLabel(log.serviceDate), durationLabel(log.minutes)]
          .filter(Boolean)
          .join(" · ");
        return (
          <VolunteerRow
            key={log._id}
            label={`${log.activity}, ${details}, ${STATUS[log.status].label}`}
            onPress={() => onInspect(log._id)}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Txt numberOfLines={1} style={{ flex: 1, fontWeight: "500" }}>{log.activity}</Txt>
              <VolunteerStatus status={log.status} />
            </View>
            <Txt variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>{details}</Txt>
            {log.reviewerNote ? <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>{log.reviewerNote}</Txt> : null}
          </VolunteerRow>
        );
      })}
      </RowGroup>
      <LoadMore page={page} />
    </View>
  );
}
