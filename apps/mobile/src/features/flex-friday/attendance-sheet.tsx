import { useState } from "react";
import { View } from "react-native";
import { Check, Clock3, Minus, X, type LucideIcon } from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { Avatar, Button, PressableScale, Sheet, Skeleton, Txt, useToast } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { displayName } from "~/apps/shared/user-name";
import { unmarked, withMark } from "./roster-marks";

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
  const user = useCurrentUser();
  const { attendance } = api.flexFriday;
  const mark = useMutation(attendance.markAttendance).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(attendance.getRoster, { workshopId: args.workshopId });
    if (!current || !user) return;
    store.setQuery(attendance.getRoster, { workshopId: args.workshopId }, {
      ...current,
      attendances: withMark(current.attendances, { studentId: args.studentId, status: args.status, markedAt: Date.now(), markedById: user._id }),
    });
  });
  const clear = useMutation(attendance.clearAttendance).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(attendance.getRoster, { workshopId: args.workshopId });
    if (!current) return;
    store.setQuery(attendance.getRoster, { workshopId: args.workshopId }, {
      ...current,
      attendances: withMark(current.attendances, { studentId: args.studentId, status: null }),
    });
  });
  const { showToast } = useToast();
  const { color } = useTheme();
  const [markingRest, setMarkingRest] = useState(false);

  const students = new Map<string, Student>();
  for (const row of [...(roster?.registrations ?? []), ...(roster?.assignments ?? [])]) {
    if (row.student) students.set(row.student._id, row.student);
  }
  const statuses = new Map(roster?.attendances.map((row) => [row.studentId as string, row.status]));
  const sorted = [...students.values()].sort(
    (left, right) => left.lastName.localeCompare(right.lastName) || left.firstName.localeCompare(right.firstName),
  );
  const remaining = unmarked(sorted, roster?.attendances ?? []);

  async function choose(studentId: Id<"users">, status: Status) {
    try {
      if (statuses.get(studentId) === status) await clear({ workshopId, studentId });
      else await mark({ workshopId, studentId, status });
    } catch (error) {
      showToast({ title: "Attendance not saved", body: errorMessage(error), tone: "warning" });
    }
  }

  async function markRestPresent() {
    setMarkingRest(true);
    const results = await Promise.allSettled(
      remaining.map((student) => mark({ workshopId, studentId: student._id, status: "PRESENT" })),
    );
    setMarkingRest(false);
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed) {
      showToast({ title: `${failed} ${failed === 1 ? "student wasn’t" : "students weren’t"} marked`, body: "Try them again.", tone: "warning" });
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
          <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
            <Txt>{sorted.length - remaining.length} of {sorted.length} marked</Txt>
            {remaining.length ? (
              <Button
                title={remaining.length === sorted.length ? "All present" : "Rest present"}
                accessibilityLabel={`Mark ${remaining.length} unmarked students present`}
                icon={Check}
                size="sm"
                variant="secondary"
                loading={markingRest}
                onPress={() => void markRestPresent()}
              />
            ) : null}
          </View>
          {sorted.map((student) => {
            const name = displayName(student);
            return (
              <View key={student._id} style={{ gap: spacing.sm }}>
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
