import { errorMessage } from "@/lib/errors";
import { ADMIN_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { useMemo, useState } from "react";
import { Alert, View } from "react-native";
import { Redirect } from "expo-router";
import { useMutation, usePaginatedQuery } from "@/lib/convex-react";
import { ChevronLeft, ChevronRight, RefreshCw, Sparkles } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { Badge, Button, IconButton, Section, SkeletonList, Txt, useToast } from "@/components/ui";
import { useLiveCurrentUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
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
        title: result.queued ? "Wrapped snapshot run queued" : "Wrapped snapshot run finished",
        body: `Processing eligible students for ${schoolYearEnDashLabel(result.schoolYear)}.`,
        tone: "success",
      });
    } catch (error) {
      showToast({
        title: "Snapshot run failed",
        body: errorMessage(error),
        tone: "warning",
      });
    } finally {
      setRunning(null);
    }
  }

  function confirmRefresh() {
    Alert.alert(
      "Refresh all snapshots?",
      `This rebuilds snapshots for all eligible students for ${schoolYearEnDashLabel(schoolYear)}.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Refresh", style: "destructive", onPress: () => void runGeneration("refresh") },
      ],
    );
  }

  return (
    <Screen title="Wrapped snapshots">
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

          <Section title="Generation">
            <Txt tone="muted">
              Generate missing processes eligible students who need a current snapshot.
            </Txt>
            <Button
              title="Generate missing"
              icon={Sparkles}
              loading={running === "missing"}
              disabled={!!running || status.missing === 0}
              onPress={() => void runGeneration("missing")}
            />

            <Txt variant="caption" tone="muted">
              Refresh rebuilds snapshots for every eligible student.
            </Txt>
            <Button
              title="Refresh all"
              icon={RefreshCw}
              variant="tertiary"
              loading={running === "refresh"}
              disabled={!!running || status.eligibleUsers === 0}
              onPress={confirmRefresh}
            />
          </Section>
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
      <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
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
  const { color } = useTheme();
  const complete = status.missing === 0 && status.stale === 0;
  const coverage = status.eligibleUsers
    ? Math.round((status.generated / status.eligibleUsers) * 100)
    : 0;
  const rows = [
    { label: "Coverage", value: `${status.generated} of ${status.eligibleUsers} · ${coverage}%` },
    { label: "Need a current snapshot", value: String(status.missing) },
    { label: "Need a schema refresh", value: String(status.stale) },
    { label: "Schema", value: `v${status.schemaVersion}` },
    { label: "Latest run", value: formatDateTime(status.latestGeneratedAt) },
  ];

  return (
    <Section title="Readiness">
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radii.lg,
          backgroundColor: color("secondary"),
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label">{schoolYearEnDashLabel(status.schoolYear)}</Txt>
          <Txt variant="caption" tone="muted">
            {complete ? "Every eligible student has a current snapshot." : "Generation work remains."}
          </Txt>
        </View>
        <Badge label={complete ? "Current" : "Needs work"} color={complete ? "green" : "amber"} variant="dot" />
      </View>

      <View style={{ paddingHorizontal: spacing.xs }}>
        {rows.map((row, index) => (
          <View
            key={row.label}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing.md,
              borderBottomWidth: index === rows.length - 1 ? 0 : 1,
              borderBottomColor: color("border"),
            }}
          >
            <Txt variant="caption" tone="muted">{row.label}</Txt>
            <Txt variant="label" numberOfLines={1}>{row.value}</Txt>
          </View>
        ))}
      </View>
    </Section>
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
