import { errorMessage } from "@/lib/errors";
import { ADMIN_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { useMemo, useState } from "react";
import { Alert, View } from "react-native";
import { Redirect } from "expo-router";
import { useMutation, usePaginatedQuery } from "@/lib/convex-react";
import { ChevronLeft, ChevronRight, RefreshCw, Sparkles } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { Badge, Button, IconButton, RowGroup, SkeletonList, Txt, useToast } from "@/components/ui";
import { useLiveCurrentUser } from "@/lib/auth";
import { layout, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { useCompleteWrappedSnapshotStatus, WRAPPED_STATUS_PAGE_SIZE } from "~/apps/shared/use-wrapped-snapshot-status";
import type { summarizeWrappedStatus } from "~/apps/shared/wrapped-status";
import { schoolYearStart } from "~/apps/shared/school-time";

type SnapshotStatus = ReturnType<typeof summarizeWrappedStatus>;
type RunKind = "missing" | "refresh";

export function WrappedOperationsScreen() {
  const user = useLiveCurrentUser();
  const currentSchoolYear = useMemo(() => schoolYearStart(new Date()), []);
  const earliestSchoolYear = currentSchoolYear - 4;
  const [schoolYear, setSchoolYear] = useState(currentSchoolYear);
  const [running, setRunning] = useState<RunKind | null>(null);
  const isAdmin = hasAnyRole(user, ADMIN_ROLES);
  const pages = usePaginatedQuery(api.wrapped.snapshots.snapshotStatusPage,
    isAdmin ? { schoolYear } : "skip", { initialNumItems: WRAPPED_STATUS_PAGE_SIZE });
  const status = useCompleteWrappedSnapshotStatus(schoolYear, pages);
  const generateSnapshots = useMutation(api.wrapped.snapshots.generateSnapshots);
  const { showToast } = useToast();

  if (user && !isAdmin) {
    return <Redirect href="../" />;
  }

  async function runGeneration(kind: RunKind) {
    if (running) return;
    setRunning(kind);
    try {
      const result = await generateSnapshots({
        schoolYear,
        refresh: kind === "refresh",
      });
      showToast({
        title: result.queued ? "Making recaps" : "Recaps made",
        body: result.queued ? "This page updates as they finish." : undefined,
        tone: "success",
      });
    } catch (error) {
      showToast({
        title: "Recaps not made",
        body: errorMessage(error),
        tone: "warning",
      });
    } finally {
      setRunning(null);
    }
  }

  function confirmRefresh() {
    Alert.alert(
      `Remake every ${schoolYearEnDashLabel(schoolYear)} recap?`,
      "Each student’s recap is replaced with a new one.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remake all", style: "destructive", onPress: () => void runGeneration("refresh") },
      ],
    );
  }

  return (
    <Screen title="Wrapped">
      <YearPicker
        year={schoolYear}
        earliest={earliestSchoolYear}
        latest={currentSchoolYear}
        onChange={setSchoolYear}
      />

      {status === undefined ? (
        <SkeletonList count={4} />
      ) : (
        <>
          <ReadinessSummary status={status} />

          <View style={{ gap: spacing.md }}>
            {status.missing > 0 ? (
              <Button
                title={`Make ${status.missing} missing recap${status.missing === 1 ? "" : "s"}`}
                icon={Sparkles}
                loading={running === "missing"}
                disabled={!!running}
                onPress={() => void runGeneration("missing")}
              />
            ) : null}
            <Button
              title="Remake every recap"
              icon={RefreshCw}
              variant="secondary"
              loading={running === "refresh"}
              disabled={!!running || status.eligibleUsers === 0}
              onPress={confirmRefresh}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function YearPicker({
  year,
  earliest,
  latest,
  onChange,
}: {
  year: number;
  earliest: number;
  latest: number;
  onChange: (year: number) => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
      <IconButton
        icon={ChevronLeft}
        label="Previous school year"
        variant="ghost"
        disabled={year <= earliest}
        onPress={() => onChange(year - 1)}
      />
      <View style={{ flex: 1, alignItems: "center", gap: layout.textGap }}>
        <Txt variant="overline" tone="muted">School year</Txt>
        <Txt variant="section">{schoolYearEnDashLabel(year)}</Txt>
      </View>
      <IconButton
        icon={ChevronRight}
        label="Next school year"
        variant="ghost"
        disabled={year >= latest}
        onPress={() => onChange(year + 1)}
      />
    </View>
  );
}

function ReadinessSummary({ status }: { status: SnapshotStatus }) {
  const complete = status.missing === 0 && status.stale === 0;
  const rows = [
    { label: "Recaps ready", value: `${status.generated} of ${status.eligibleUsers}` },
    ...(status.stale ? [{ label: "Out of date", value: String(status.stale) }] : []),
    { label: "Last made", value: formatDateTime(status.latestGeneratedAt) },
  ];

  return (
    <RowGroup
      title="Student recaps"
      inset={spacing.lg}
      action={<Badge label={complete ? "Up to date" : "Not finished"} color={complete ? "green" : "amber"} variant="dot" />}
    >
      {rows.map((row) => (
        <View
          key={row.label}
          accessible
          style={{ minHeight: layout.rowMinHeight, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, paddingHorizontal: spacing.lg }}
        >
          <Txt>{row.label}</Txt>
          <Txt tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{row.value}</Txt>
        </View>
      ))}
    </RowGroup>
  );
}

function schoolYearEnDashLabel(startYear: number) {
  return `${startYear}–${String(startYear + 1).slice(-2)}`;
}

function formatDateTime(value: string | null) {
  if (!value) return "Never";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
