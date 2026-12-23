import { errorMessage } from "@/lib/errors";
import { fridayAudience } from "@/features/flex-friday/friday-audience";
import { formatClockTime, schoolDateKey } from "~/apps/shared/school-time";
import { ADMIN_ROLES, FLEX_MANAGER_ROLES, FLEX_SESSION_CREATOR_ROLES, STUDENT_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { workshopDetailHref } from "~/apps/shared/routes";
import { useEffect, useState } from "react";
import { badgeColors } from "@ia/design-tokens";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { useMutation, useQuery } from "@/lib/convex-react";
import {
  Check,
  ChevronRight,
  MapPin,
  Pencil,
  QrCode,
  Plus,
} from "lucide-react-native";
import { AppHeader } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import {
  Button,
  FilterChip,
  IconButton,
  PressableScale,
  Section,
  Txt,
  useToast,
  RowGroup,
  ScrollRow,
} from "@/components/ui";
import { shortDate } from "@/lib/format";
import { useOfflineValue } from "@/lib/offline-cache";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { useCurrentUser } from "@/lib/auth";
import { CreateFlexFridaySheet } from "@/features/flex-friday/create-flex-friday-sheet";
import { SessionSheet } from "@/features/flex-friday/session-sheet";
import { WorkshopSheet } from "@/features/flex-friday/workshop-sheet";
import { api } from "~/apps/convex/src/_generated/api";

export default function FlexFridayScreen() {
  const user = useCurrentUser();
  const isAdmin = hasAnyRole(user, ADMIN_ROLES);
  const isStudent = hasAnyRole(user, STUDENT_ROLES);
  const canManage = hasAnyRole(user, FLEX_MANAGER_ROLES);
  const canAddSessions = hasAnyRole(user, FLEX_SESSION_CREATOR_ROLES);
  const [showCreate, setShowCreate] = useState(false);
  const [sessionForm, setSessionForm] = useState<"new" | "edit" | null>(null);
  const [addingWorkshop, setAddingWorkshop] = useState(false);
  const liveFridays = useQuery(api.flexFriday.fridays.list, {});
  const fridays = useOfflineValue("flex-fridays", liveFridays);
  const [selectedFridayId, setSelectedFridayId] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [pendingWorkshopId, setPendingWorkshopId] = useState<string | null>(null);
  const fridayList = fridays.value ?? [];
  const selectedFriday = fridayList.find((friday: any) => friday._id === selectedFridayId) ?? fridayList[0];
  const sessions = useQuery(
    api.flexFriday.sessions.listByFriday,
    selectedFriday?._id ? { flexFridayId: selectedFriday._id as any } : "skip",
  );
  const selectedSession = sessions?.find((session: any) => session._id === selectedSessionId) ?? sessions?.[0];
  const workshops = useQuery(
    api.flexFriday.workshops.listBySession,
    selectedFriday?._id && selectedSession?._id
      ? { flexFridayId: selectedFriday._id as any, sessionId: selectedSession._id as any }
      : "skip",
  );
  const credits = useQuery(api.flexFriday.credits.getMyCredits, {});
  const register = useMutation(api.flexFriday.registration.register);
  const unregister = useMutation(api.flexFriday.registration.unregister);
  const { showToast } = useToast();
  const { color, cardBorder, cardShadow } = useTheme();

  useEffect(() => {
    if (!selectedFridayId && selectedFriday?._id) setSelectedFridayId(selectedFriday._id);
  }, [selectedFriday?._id, selectedFridayId]);

  useEffect(() => {
    if (selectedSession?._id && selectedSession._id !== selectedSessionId) {
      setSelectedSessionId(selectedSession._id);
    }
  }, [selectedSession?._id, selectedSessionId]);

  async function updateRegistration(workshop: any, isRegistered: boolean) {
    setPendingWorkshopId(workshop._id);
    try {
      if (isRegistered) await unregister({ workshopId: workshop._id });
      else await register({ workshopId: workshop._id });
      showToast({ title: isRegistered ? "Registration removed" : "You’re registered", tone: "success" });
    } catch (error) {
      showToast({
        title: "Registration not changed",
        body: errorMessage(error),
      });
    } finally {
      setPendingWorkshopId(null);
    }
  }

  return (
    <>
      <Screen
        header={
          <AppHeader
            title="Flex Friday"
            subtitle={selectedFriday ? [fridayList.length > 1 ? null : shortDate(selectedFriday.date), fridayAudience(selectedFriday)].filter(Boolean).join(" · ") : undefined}
            menu={fridayList.length > 1 && selectedFriday ? {
              label: "Choose a date",
              value: selectedFriday._id,
              onChange: (id: string) => {
                setSelectedFridayId(id);
                setSelectedSessionId(null);
              },
              options: fridayList.map((friday: any) => ({ value: friday._id, label: shortDate(friday.date) })),
            } : undefined}
            action={
              isAdmin ? (
                <IconButton
                  icon={Plus}
                  label="Create Flex Friday"
                  variant="ghost"
                  onPress={() => setShowCreate(true)}
                />
              ) : undefined
            }
          />
        }
        contentContainerStyle={{ gap: spacing.xl }}
    >

      {isStudent ? (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Show my Flex pass"
        onPress={() => router.push("/flex-friday/pass")}
      >
        <View
          style={{
            minHeight: 84,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            paddingHorizontal: spacing.lg,
            borderRadius: radii.lg,
            borderWidth: cardBorder,
            boxShadow: cardShadow,
            borderColor: color("border"),
            backgroundColor: color("card"),
          }}
        >
          <View style={{ width: 52, height: 52, borderRadius: radii.pill, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
            <QrCode size={24} color={color("primary")} strokeWidth={1.75} />
          </View>
          <View style={{ flex: 1, gap: layout.textGap }}>
            <Txt variant="section">
              My pass
            </Txt>
          </View>
          <Txt variant="label" style={{ fontWeight: "400", fontVariant: ["tabular-nums"] }}>
            {credits?.earned ?? 0} of {credits?.required ?? 12} credits
          </Txt>
          <ChevronRight size={19} color={color("mutedForeground")} strokeWidth={1.75} />
        </View>
      </PressableScale>
      ) : null}

      <DataBoundary data={fridays.value} emptyTitle="No Flex Fridays scheduled">
        {() => (selectedFriday?.notes ? <Txt>{selectedFriday.notes}</Txt> : null)}
      </DataBoundary>

      {selectedFriday && sessions?.length === 0 ? (
        canAddSessions ? (
          <Button title="Add the first session" icon={Plus} variant="secondary" onPress={() => setSessionForm("new")} />
        ) : (
          <Txt>Workshops for this Friday haven’t been posted yet.</Txt>
        )
      ) : null}

      {selectedFriday && selectedSession ? (
        <View style={{ gap: spacing.lg }}>
          {sessions && (sessions.length > 1 || canAddSessions) ? (
            <ScrollRow>
              {sessions.map((session: any) => (
                <FilterChip key={session._id} label={session.title} selected={selectedSession._id === session._id} onPress={() => setSelectedSessionId(session._id)} />
              ))}
              {canAddSessions ? <IconButton icon={Plus} label="New session" size="sm" onPress={() => setSessionForm("new")} /> : null}
            </ScrollRow>
          ) : null}
          <Section
            title={sessionTime(selectedSession, user?.use24HourTime) || selectedSession.title}
            action={
              canManage ? (
                <View style={{ flexDirection: "row" }}>
                  <IconButton icon={Pencil} label="Edit this session" size="sm" variant="ghost" onPress={() => setSessionForm("edit")} />
                  <IconButton icon={Plus} label="New workshop" size="sm" variant="ghost" onPress={() => setAddingWorkshop(true)} />
                </View>
              ) : undefined
            }
          >
            {canManage && workshops?.length === 0 ? (
              <Button title="Add the first workshop" icon={Plus} variant="secondary" onPress={() => setAddingWorkshop(true)} />
            ) : (
              <DataBoundary data={workshops?.length ? workshops : workshops && null} emptyTitle="No workshops in this session yet">
                {(items) => (
                  <RowGroup inset={spacing.lg}>
                    {items.map((workshop: any) => (
                      <WorkshopRow
                        key={workshop._id}
                        workshop={workshop}
                        fridayId={selectedFriday._id}
                        canRegister={isStudent && selectedSession.sessionType === "STUDENT_CHOICE" && schoolDateKey(selectedFriday.date) >= schoolDateKey()}
                        pending={pendingWorkshopId === workshop._id}
                        onUpdate={updateRegistration}
                      />
                    ))}
                  </RowGroup>
                )}
              </DataBoundary>
            )}
          </Section>
        </View>
      ) : null}
    </Screen>
    {selectedFriday && canAddSessions ? (
      <SessionSheet
        open={sessionForm !== null}
        fridayId={selectedFriday._id}
        session={sessionForm === "edit" ? selectedSession : undefined}
        onClose={() => setSessionForm(null)}
      />
    ) : null}
    {selectedFriday && canManage ? (
      <WorkshopSheet
        open={addingWorkshop}
        fridayId={selectedFriday._id}
        sessionId={selectedSession?._id}
        onClose={() => setAddingWorkshop(false)}
      />
    ) : null}
    {isAdmin ? (
      <CreateFlexFridaySheet
        open={showCreate}
        onClose={() => setShowCreate(false)}
      />
    ) : null}
    </>
  );
}

function WorkshopRow({
  workshop,
  fridayId,
  canRegister,
  pending,
  onUpdate,
}: {
  workshop: any;
  fridayId: string;
  canRegister: boolean;
  pending: boolean;
  onUpdate: (workshop: any, isRegistered: boolean) => void;
}) {
  const { color } = useTheme();
  const isRegistered = workshop.registrations?.length > 0;
  const isAssigned = workshop.assignments?.length > 0;
  const capacity = workshop.capacity
    ? `${workshop._count?.registrations ?? 0}/${workshop.capacity} seats`
    : null;
  const isFull =
    !!workshop.capacity &&
    (workshop._count?.registrations ?? 0) >= workshop.capacity;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.lg,
      }}
    >
      <PressableScale
        accessibilityRole="link"
        accessibilityLabel={`${workshop.title}. Open workshop details`}
        onPress={() => router.push(workshopDetailHref(fridayId, workshop._id) as Href)}
        style={{ minWidth: 0, flex: 1, gap: layout.textGap }}
      >
        <Txt variant="section" numberOfLines={2}>
          {workshop.title}
        </Txt>
        {workshop.description ? (
          <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>
            {workshop.description}
          </Txt>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.sm }}>
          {workshop.location ? <WorkshopDetail icon={MapPin} label={workshop.location} /> : null}
          {capacity ? <WorkshopDetail label={capacity} /> : null}
          {isAssigned || isRegistered ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Check size={13} color={badgeColors.green} strokeWidth={2.4} />
              <Txt variant="caption" style={{ fontWeight: "600" }}>
                {isAssigned ? "Assigned to you" : "Registered"}
              </Txt>
            </View>
          ) : null}
        </View>
      </PressableScale>
      {canRegister && !isAssigned ? (
        <Button
          title={isRegistered ? "Remove" : isFull ? "Full" : "Register"}
          accessibilityLabel={`${isRegistered ? "Remove registration for" : isFull ? "Full:" : "Register for"} ${workshop.title}`}
          size="sm"
          variant={isRegistered ? "ghost" : "secondary"}
          loading={pending}
          disabled={pending || (isFull && !isRegistered)}
          onPress={() => onUpdate(workshop, isRegistered)}
        />
      ) : (
        <ChevronRight size={18} color={color("mutedForeground")} strokeWidth={1.75} />
      )}
    </View>
  );
}

/** "1:00 PM – 2:30 PM", or nothing when the session has no times yet. */
function sessionTime(session: { startTime?: string; endTime?: string }, use24HourTime?: boolean) {
  return [session.startTime, session.endTime]
    .filter((time): time is string => !!time)
    .map((time) => formatClockTime(time, use24HourTime))
    .join(" – ");
}

function WorkshopDetail({
  icon: Icon,
  label,
}: {
  icon?: typeof MapPin;
  label: string;
}) {
  const { color } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {Icon ? <Icon size={13} color={color("mutedForeground")} strokeWidth={1.75} /> : null}
      <Txt variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}
