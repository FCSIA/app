import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Plus } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { Button, Empty } from "@/components/ui";
import { LogHoursSheet } from "@/features/volunteering/log-hours-sheet";
import { VolunteerLogSheet } from "@/features/volunteering/volunteer-log-sheet";
import {
  ClubVolunteerSummary,
  MyVolunteerHours,
  VolunteerHistory,
  VolunteerMembers,
  VolunteerReviewQueue,
  useClubVolunteerSummary,
} from "@/features/volunteering/volunteer-reports";
import { useQuery } from "@/lib/convex-react";
import { MembersOnly } from "@/features/clubs/members-only";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type ReportView = "review" | "members" | "history" | "mine";

export default function VolunteeringScreen() {
  const clubId = useLocalSearchParams<{ clubId: string }>().clubId as Id<"clubs">;
  const navigation = useQuery(api.clubs.detail.getWorkspaceNavigation, { clubId });
  const enabled = navigation?.club.volunteerTrackingEnabled ?? false;
  const isMember = navigation?.viewer.isMember ?? false;
  const canReview = enabled && (navigation?.viewer.canReviewVolunteerHours ?? false);
  const report = useClubVolunteerSummary(clubId, canReview);
  const [view, setView] = useState<ReportView>("review");
  const [logging, setLogging] = useState(false);
  const [inspected, setInspected] = useState<Id<"clubVolunteerLogs"> | null>(null);

  return (
    <Screen
      navigation={
        <AppDetailHeader
          title="Volunteering"
          menu={enabled && canReview ? {
            label: "Choose which hours to see",
            value: view,
            onChange: setView,
            options: [
              { value: "review", label: "Review" },
              { value: "members", label: "Members" },
              { value: "history", label: "History" },
              ...(isMember ? [{ value: "mine" as const, label: "Mine" }] : []),
            ],
          } : undefined}
          action={enabled && isMember ? <Button title="Log hours" icon={Plus} size="sm" onPress={() => setLogging(true)} /> : undefined}
        />
      }
    >
      {navigation === null ? <MembersOnly clubId={clubId} what="volunteer hours" /> : <DataBoundary data={navigation} missing="club">
        {() =>
          !enabled ? (
            <Empty title="Volunteer tracking is off" body="A club manager can turn it on in club settings." />
          ) : !isMember && !canReview ? (
            <Empty title="Join this club to log service hours" />
          ) : canReview ? (
            <View style={{ gap: spacing.lg }}>
              <ClubVolunteerSummary report={report} />
              {view === "review" ? (
                <VolunteerReviewQueue clubId={clubId} onInspect={setInspected} />
              ) : view === "members" ? (
                <VolunteerMembers clubId={clubId} ready={!!report.summary} onInspect={setInspected} />
              ) : view === "history" ? (
                <VolunteerHistory clubId={clubId} onInspect={setInspected} />
              ) : (
                <MyVolunteerHours clubId={clubId} onInspect={setInspected} />
              )}
            </View>
          ) : (
            <MyVolunteerHours clubId={clubId} onInspect={setInspected} />
          )
        }
      </DataBoundary>}
      <LogHoursSheet clubId={clubId} open={logging} onClose={() => setLogging(false)} />
      <VolunteerLogSheet clubId={clubId} logId={inspected} canReview={canReview} onClose={() => setInspected(null)} />
    </Screen>
  );
}
