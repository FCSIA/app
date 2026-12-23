import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { Button, ChipGroup, Empty, RowGroup, Section, Txt } from "@/components/ui";
import { useMutation, usePaginatedQuery, useQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { durationLabel } from "~/apps/shared/volunteer-format";
import {
  LoadMore,
  VOLUNTEER_PAGE_SIZE,
  VolunteerLoading,
  VolunteerLogList,
  VolunteerMetrics,
  VolunteerRow,
  type InspectLog,
  type VolunteerLog,
} from "./volunteer-log-list";

export function MyVolunteerHours({ clubId, onInspect }: { clubId: Id<"clubs">; onInspect: InspectLog }) {
  const summary = useQuery(api.clubs.volunteering.getMySummary, { clubId });
  const mine = usePaginatedQuery(api.clubs.volunteering.listMine, { clubId }, { initialNumItems: VOLUNTEER_PAGE_SIZE });
  return (
    <View style={{ gap: spacing.lg }}>
      {summary ? (
        <VolunteerMetrics
          items={[
            { label: "Approved", value: durationLabel(summary.approvedMinutes) },
            { label: "Waiting for review", value: durationLabel(summary.pendingMinutes) },
          ]}
        />
      ) : (
        <VolunteerLoading />
      )}
      <Section title="My hours">
        <VolunteerLogList
          page={mine}
          empty={{ title: "No hours yet", body: "Tap Log hours to add your first." }}
          onInspect={onInspect}
        />
      </Section>
    </View>
  );
}

export function VolunteerReviewQueue({ clubId, onInspect }: { clubId: Id<"clubs">; onInspect: InspectLog }) {
  const pending = usePaginatedQuery(api.clubs.volunteering.listPending, { clubId }, { initialNumItems: VOLUNTEER_PAGE_SIZE });
  return (
    <VolunteerLogList
      page={pending}
      showMember
      empty={{ title: "You’re all caught up", body: "New submissions will appear here for review." }}
      onInspect={onInspect}
    />
  );
}

const STATUSES = ["ALL", "PENDING", "APPROVED", "DECLINED"] as const;
const STATUS_LABELS = { ALL: "All", PENDING: "Pending", APPROVED: "Approved", DECLINED: "Declined" };

export function VolunteerHistory({ clubId, userId, onInspect }: { clubId: Id<"clubs">; userId?: Id<"users">; onInspect: InspectLog }) {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("ALL");
  const history = usePaginatedQuery(
    api.clubs.volunteering.listHistory,
    { clubId, userId, ...(status === "ALL" ? {} : { status: status as VolunteerLog["status"] }) },
    { initialNumItems: VOLUNTEER_PAGE_SIZE },
  );
  return (
    <View style={{ gap: spacing.md }}>
      <ChipGroup values={STATUSES} labels={STATUS_LABELS} selected={[status]} scroll onToggle={setStatus} />
      <VolunteerLogList
        page={history}
        showMember={!userId}
        empty={{ title: status === "ALL" ? "No submissions yet" : "No submissions with this status" }}
        onInspect={onInspect}
      />
    </View>
  );
}

/** Whole-club totals, prepared by the server the first time a reviewer opens them. */
export function useClubVolunteerSummary(clubId: Id<"clubs">, enabled: boolean) {
  const summary = useQuery(api.clubs.volunteering.getClubSummary, enabled ? { clubId } : "skip");
  const prepare = useMutation(api.clubs.volunteering.prepareAnalytics);
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (summary?.ready !== false || started.current) return;
    started.current = true;
    prepare({ clubId }).catch(() => setFailed(true));
  }, [clubId, prepare, summary?.ready]);
  return {
    summary: summary?.ready ? summary : null,
    failed,
    retry: () => {
      setFailed(false);
      prepare({ clubId }).catch(() => setFailed(true));
    },
  };
}

export function ClubVolunteerSummary({ report }: { report: ReturnType<typeof useClubVolunteerSummary> }) {
  const { summary } = report;
  if (report.failed) {
    return (
      <View style={{ gap: spacing.md }}>
        <Txt tone="destructive">The club totals didn’t load.</Txt>
        <Button title="Try again" size="sm" variant="secondary" onPress={report.retry} />
      </View>
    );
  }
  if (!summary) return <VolunteerLoading />;
  return (
      <VolunteerMetrics
        items={[
          { label: "Approved", value: durationLabel(summary.approvedMinutes) },
          { label: "To review", value: durationLabel(summary.pendingMinutes) },
          { label: summary.volunteerCount === 1 ? "Volunteer" : "Volunteers", value: String(summary.volunteerCount) },
        ]}
      />
  );
}

function MemberReport({ clubId, userId, onInspect, onBack }: { clubId: Id<"clubs">; userId: Id<"users">; onInspect: InspectLog; onBack: () => void }) {
  const member = useQuery(api.clubs.volunteering.getMemberSummary, { clubId, userId });
  return (
    <View style={{ gap: spacing.lg }}>
      <Button title="All members" icon={ArrowLeft} size="sm" variant="ghost" style={{ alignSelf: "flex-start" }} onPress={onBack} />
      {member ? (
        <Section title={member.studentName}>
          <VolunteerMetrics
            items={[
              { label: "Approved", value: durationLabel(member.approvedMinutes) },
              { label: "To review", value: durationLabel(member.pendingMinutes) },
              { label: "Declined", value: durationLabel(member.declinedMinutes) },
            ]}
          />
        </Section>
      ) : (
        <VolunteerLoading />
      )}
      <VolunteerHistory clubId={clubId} userId={userId} onInspect={onInspect} />
    </View>
  );
}

export function VolunteerMembers({ clubId, ready, onInspect }: { clubId: Id<"clubs">; ready: boolean; onInspect: InspectLog }) {
  const members = usePaginatedQuery(
    api.clubs.volunteering.listMemberTotals,
    ready ? { clubId } : "skip",
    { initialNumItems: VOLUNTEER_PAGE_SIZE },
  );
  const [selected, setSelected] = useState<Id<"users"> | null>(null);
  if (selected) {
    return <MemberReport key={selected} clubId={clubId} userId={selected} onInspect={onInspect} onBack={() => setSelected(null)} />;
  }
  if (!ready || members.status === "LoadingFirstPage") return <VolunteerLoading />;
  if (!members.results.length) {
    return <Empty title="No volunteer submissions yet" />;
  }
  return (
    <View style={{ gap: spacing.md }}>
      <RowGroup inset={spacing.lg}>
      {members.results.map((member) => (
        <VolunteerRow
          key={member._id}
          label={`Volunteer report for ${member.studentName}`}
          onPress={() => setSelected(member.userId)}
        >
          <Txt numberOfLines={1} style={{ fontWeight: "500" }}>{member.studentName}</Txt>
          <Txt variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>
            {durationLabel(member.approvedMinutes)} approved · {durationLabel(member.pendingMinutes)} pending
          </Txt>
        </VolunteerRow>
      ))}
      </RowGroup>
      <LoadMore page={members} />
    </View>
  );
}
