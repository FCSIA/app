import { endOfDay } from "date-fns";
import { errorMessage } from "@/lib/errors";
import { sentenceCaseEnum } from "~/apps/shared/labels";
import { EVENT_CANCEL_ANY_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { displayName } from '~/apps/shared/user-name';
import { useState } from "react";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarDays, Flag, MapPin, UsersRound } from "lucide-react-native";
import { useMutation, useQuery } from "@/lib/convex-react";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { Avatar, Badge, Button, IconButton, ListRow, RowGroup, Sheet, Txt, useToast } from "@/components/ui";
import { EventReview } from "@/features/events/event-review";
import { ReportForm } from "@/features/moderation/report-form";
import { useCurrentUser } from "@/lib/auth";
import { spacing } from "@/lib/tokens";
import { useClock } from "@/lib/clock";
import { api } from "~/apps/convex/src/_generated/api";

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useCurrentUser();
  const clock = useClock();
  const published = useQuery(api.events.events.get, id ? { eventId: id as any } : "skip");
  // Unpublished events are only returned to their author and admins, so a sponsor
  // reviewing one finds it among their own pending approvals.
  const awaitingReview = useQuery(api.events.approvals.listPendingForSponsor, published === null ? {} : "skip");
  const event = published ?? (published === null && awaitingReview ? (awaitingReview.find((item) => item._id === id) ?? null) : undefined);
  const cancelEvent = useMutation(api.events.events.cancel);
  const [reporting, setReporting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const { showToast } = useToast();
  const canAdminCancel = hasAnyRole(user, EVENT_CANCEL_ANY_ROLES);

  async function handleCancel(eventId: any) {
    setIsCancelling(true);
    try {
      await cancelEvent({ eventId });
      showToast({ title: "Event cancelled", tone: "success" });
    } catch (error) {
      showToast({
        title: "Event not cancelled",
        body: errorMessage(error),
      });
    } finally {
      setIsCancelling(false);
    }
  }

  return (
    <Screen
      navigation={
        <AppDetailHeader
          title="Event"
          action={event && event.authorId !== user?._id ? <IconButton icon={Flag} label="Report event" variant="ghost" onPress={() => setReporting(true)} /> : undefined}
        />
      }
      contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center" }}
      keyboardShouldPersistTaps="handled"
    >
      <DataBoundary data={event} missing="event">
        {(item: any) => {
          const isOver = (item.endAt ?? endOfDay(item.startAt).getTime()) < Date.now();
          const canCancel = item.status === "PUBLISHED" && !isOver && (item.authorId === user?._id || canAdminCancel);
          const organizer = displayName(item.author);

          return (
            <View style={{ gap: spacing.xl }}>
              <View style={{ gap: spacing.md }}>
                {item.status !== "PUBLISHED" ? (
                  <Badge label={sentenceCaseEnum(item.status ?? "Event")} color={item.status === "CANCELLED" ? "red" : "amber"} />
                ) : null}
                <Txt variant="display" accessibilityRole="header">{item.title}</Txt>
              </View>

              <RowGroup>
                <ListRow
                  icon={CalendarDays}
                  title={`${new Date(item.startAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${clock.range(item.startAt, item.endAt)}`}
                  titleLines={2}
                />
                {item.location ? <ListRow icon={MapPin} title={item.location} titleLines={2} /> : null}
                {item.club ? <ListRow icon={UsersRound} title={item.club.name} onPress={() => router.push(`/clubs/${item.clubId}`)} /> : null}
                {organizer ? <ListRow leading={<Avatar person={item.author} size={36} />} title={organizer} value="Organizer" /> : null}
              </RowGroup>

              {item.description ? <Txt prose>{item.description}</Txt> : null}
              {item.status === "PENDING_APPROVAL" ? <EventReview eventId={item._id} /> : null}

              {canCancel ? (
                <Button
                  title="Cancel event"
                  variant="destructive"
                  loading={isCancelling}
                  onPress={() =>
                    Alert.alert(`Cancel ${item.title}?`, "It leaves everyone’s calendar.", [
                      { text: "Keep", style: "cancel" },
                      { text: "Cancel event", style: "destructive", onPress: () => void handleCancel(item._id) },
                    ])
                  }
                />
              ) : null}
              <Sheet open={reporting} onClose={() => setReporting(false)} title="Report this event">
                <ReportForm contentType="EVENT" contentId={item._id} reportedUserId={item.authorId} onSent={() => setReporting(false)} />
              </Sheet>
            </View>
          );
        }}
      </DataBoundary>
    </Screen>
  );
}
