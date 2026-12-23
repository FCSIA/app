import { useState } from "react";
import { View } from "react-native";
import { Check, Clock3, Minus, X, type LucideIcon } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { Avatar, PressableScale, Sheet, Skeleton, Txt, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { displayName } from "~/apps/shared/user-name";

type Roster = NonNullable<FunctionReturnType<typeof api.flexFriday.attendance.getRoster>>;
type Status = Roster["attendances"][number]["status"];
type Student = NonNullable<Roster["registrations"][number]["student"]>;

const STATUSES: ReadonlyArray<{ value: Status; label: string; icon: LucideIcon }> = [
  { value: "PRESENT", label: "Present", icon: Check },
  { value: "TARDY", label: "Late", icon: Clock3 },
  { value: "ABSENT", label: "Absent", icon: X },
  { value: "EXCUSED", label: "Excused", icon: Minus },
];

/** Takes attendance for one workshop. Tapping the chosen mark again clears it. */
export function AttendanceSheet({
  open,
  workshopId,
  onClose,
}: {
  open: boolean;
  workshopId: Id<"flexWorkshops">;
  onClose: () => void;
}) {
  const roster = useQuery(api.flexFriday.attendance.getRoster, open ? { workshopId } : "skip");
  const mark = useMutation(api.flexFriday.attendance.markAttendance);
  const clear = useMutation(api.flexFriday.attendance.clearAttendance);
  const { showToast } = useToast();
  const { color } = useTheme();
  const [pending, setPending] = useState<string | null>(null);

  const students = new Map<string, Student>();
  for (const row of [...(roster?.registrations ?? []), ...(roster?.assignments ?? [])]) {
    if (row.student) students.set(row.student._id, row.student);
  }
  const statuses = new Map(roster?.attendances.map((row) => [row.studentId as string, row.status]));
  const sorted = [...students.values()].sort(
    (left, right) => left.lastName.localeCompare(right.lastName) || left.firstName.localeCompare(right.firstName),
  );
  const marked = sorted.filter((student) => statuses.has(student._id)).length;

  async function choose(studentId: Id<"users">, status: Status) {
    setPending(studentId);
    try {
      if (statuses.get(studentId) === status) await clear({ workshopId, studentId });
      else await mark({ workshopId, studentId, status });
    } catch (error) {
      showToast({ title: "Attendance not saved", body: errorMessage(error) });
    } finally {
      setPending(null);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Attendance" snapPoints={["88%"]} scrollable>
      {roster === undefined ? (
        <Skeleton style={{ height: 120 }} />
      ) : roster === null ? (
        <Txt>Only this workshop’s teacher or an admin can take attendance.</Txt>
      ) : !sorted.length ? (
        <Txt>No students have signed up yet.</Txt>
      ) : (
        <>
          <Txt>{marked} of {sorted.length} marked</Txt>
          {sorted.map((student) => {
            const name = displayName(student);
            return (
              <View key={student._id} style={{ gap: spacing.sm, opacity: pending === student._id ? 0.6 : 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                  <Avatar person={student} size={32} />
                  <Txt variant="label" numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
                  <Txt variant="caption" tone="muted">{student.gradeLevel ? `Grade ${student.gradeLevel}` : ""}</Txt>
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  {STATUSES.map(({ value, label, icon: Icon }) => {
                    const selected = statuses.get(student._id) === value;
                    const ink = color(selected ? "primaryForeground" : "mutedForeground");
                    return (
                      <PressableScale
                        key={value}
                        accessibilityLabel={`${name}: ${label}`}
                        accessibilityState={{ selected }}
                        disabled={pending !== null}
                        onPress={() => void choose(student._id, value)}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 4,
                          borderRadius: radii.pill,
                          backgroundColor: color(selected ? "primary" : "secondary"),
                        }}
                      >
                        <Icon size={13} color={ink} strokeWidth={2.4} />
                        <Txt variant="caption" numberOfLines={1} style={{ color: ink, fontWeight: "600" }}>{label}</Txt>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </>
      )}
    </Sheet>
  );
}
