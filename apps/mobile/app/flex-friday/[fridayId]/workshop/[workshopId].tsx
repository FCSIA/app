import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Armchair, CalendarDays, ClipboardList, MapPin, Pencil, Ticket, UsersRound } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Avatar, Badge, Button, ListRow, RowGroup, Txt, useToast } from "@/components/ui";
import { AttendanceSheet } from "@/features/flex-friday/attendance-sheet";
import { WorkshopSheet } from "@/features/flex-friday/workshop-sheet";
import { useCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { shortDate } from "@/lib/format";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { pathwayLabel } from "~/apps/shared/labels";
import { FLEX_ATTENDANCE_MANAGER_ROLES, FLEX_MANAGER_ROLES, STUDENT_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { formatClockTime, schoolDateKey } from "~/apps/shared/school-time";
import { displayName } from "~/apps/shared/user-name";

export default function WorkshopScreen() {
  const { fridayId, workshopId } = useLocalSearchParams<{ fridayId: string; workshopId: string }>();
  const user = useCurrentUser();
  const detail = useQuery(api.flexFriday.workshops.detail, fridayId && workshopId ? { flexFridayId: fridayId, workshopId } : "skip");
  const register = useMutation(api.flexFriday.registration.register);
  const unregister = useMutation(api.flexFriday.registration.unregister);
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [takingAttendance, setTakingAttendance] = useState(false);
  const [editing, setEditing] = useState(false);
  const student = hasAnyRole(user, STUDENT_ROLES);

  return (
    <Screen title="Workshop">
      <DataBoundary data={detail} missing="workshop">
        {({ friday, workshop, sessions, teacher, viewer }) => {
          const assignedOnly = sessions.some((session) => session.sessionType === "TEACHER_ASSIGNED");
          const canRegister = student && !viewer.assigned && !viewer.registered && !assignedOnly && schoolDateKey(friday.date) >= schoolDateKey();
          const pathways = (values?: readonly string[]) => values?.map((value) => pathwayLabel(value) ?? value).join(", ");
          const audience = [
            workshop.targetGrades?.length ? `Grades ${workshop.targetGrades.join(", ")}` : null,
            pathways(workshop.targetMajorPathways),
            pathways(workshop.targetMinorPathways),
          ].filter(Boolean).join(" · ");
          const teacherName = displayName(teacher);

          async function updateRegistration() {
            setSaving(true);
            try {
              if (viewer.registered) await unregister({ workshopId: workshop._id });
              else await register({ workshopId: workshop._id });
              showToast({ title: viewer.registered ? "Registration removed" : "You’re registered", tone: "success" });
            } catch (error) {
              showToast({ title: "Registration not changed", body: errorMessage(error) });
            } finally {
              setSaving(false);
            }
          }

          return (
            <View style={{ gap: spacing.lg }}>
              <View style={{ gap: spacing.xs }}>
                <Txt variant="display" accessibilityRole="header">{workshop.title}</Txt>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  {viewer.registered ? <Badge label="You’re registered" color="green" /> : null}
                  {viewer.assigned ? <Badge label="Assigned to you" color="amber" /> : null}
                  {viewer.teaching ? <Badge label="You’re teaching" /> : null}
                </View>
              </View>
              {workshop.description ? <Txt prose>{workshop.description}</Txt> : null}
              <RowGroup>
                {sessions.map((session) => (
                  <ListRow
                    key={session._id}
                    icon={CalendarDays}
                    title={`${shortDate(friday.date)}, ${formatClockTime(session.startTime, user?.use24HourTime)} – ${formatClockTime(session.endTime, user?.use24HourTime)}`}
                    titleLines={2}
                    subtitle={session.description || session.title}
                  />
                ))}
                {workshop.location ? <ListRow icon={MapPin} title={workshop.location} titleLines={2} /> : null}
                {teacherName ? <ListRow leading={<Avatar person={teacher} size={36} />} title={teacherName} value="Teacher" /> : null}
                {workshop.capacity !== undefined ? <ListRow icon={Armchair} title={`${workshop.capacity} seats`} /> : null}
                {audience ? <ListRow icon={UsersRound} title={`For ${audience}`} titleLines={3} /> : null}
              </RowGroup>
              {viewer.assigned ? (
                <Txt>Your teacher placed you here. Ask them if you need to change workshops.</Txt>
              ) : student && !viewer.registered && assignedOnly ? (
                <Txt>Teachers choose who joins this workshop. Ask your teacher about joining.</Txt>
              ) : student && sessions.length > 1 ? (
                <Txt>Registering covers all {sessions.length} sessions.</Txt>
              ) : null}
              <View style={{ gap: spacing.md }}>
                {canRegister || viewer.registered ? (
                  <Button
                    title={viewer.registered ? "Remove registration" : "Register"}
                    variant={viewer.registered ? "tertiary" : "primary"}
                    loading={saving}
                    onPress={() => void updateRegistration()}
                  />
                ) : null}
                {viewer.registered || viewer.assigned ? (
                  <Button title="Show my pass" icon={Ticket} variant="secondary" onPress={() => router.push("/flex-friday/pass")} />
                ) : null}
                {viewer.teaching || hasAnyRole(user, FLEX_ATTENDANCE_MANAGER_ROLES) ? (
                  <Button title="Take attendance" icon={ClipboardList} variant={canRegister ? "secondary" : "primary"} onPress={() => setTakingAttendance(true)} />
                ) : null}
                {hasAnyRole(user, FLEX_MANAGER_ROLES) ? (
                  <Button title="Edit workshop" icon={Pencil} variant="secondary" onPress={() => setEditing(true)} />
                ) : null}
              </View>
              <AttendanceSheet open={takingAttendance} workshopId={workshop._id} onClose={() => setTakingAttendance(false)} />
              <WorkshopSheet
                open={editing}
                fridayId={friday._id}
                workshop={{ ...workshop, sessionIds: sessions.map((session) => session._id) }}
                onClose={() => setEditing(false)}
                onDeleted={() => router.back()}
              />
            </View>
          );
        }}
      </DataBoundary>
    </Screen>
  );
}
