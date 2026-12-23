import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, ChipGroup, Sheet, TextField, Txt, useToast } from "@/components/ui";
import { ClubFormField } from "@/features/clubs/club-management-controls";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useClock } from "@/lib/clock";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Doc, Id } from "~/apps/convex/src/_generated/dataModel";
import { GRADE_LEVELS, PATHWAY_OPTIONS } from "~/apps/shared/labels";
import { formatClockRange } from "~/apps/shared/school-time";

type EditableWorkshop = Pick<
  Doc<"flexWorkshops">,
  "_id" | "title" | "description" | "location" | "capacity" | "targetGrades" | "targetMajorPathways" | "targetMinorPathways"
> & { sessionIds: Id<"flexSessions">[] };

type WorkshopSheetProps = {
  open: boolean;
  fridayId: Id<"flexFridays">;
  /** Left out for a new workshop. */
  workshop?: EditableWorkshop;
  /** The session a new workshop starts in. */
  sessionId?: Id<"flexSessions">;
  onClose: () => void;
  onDeleted?: () => void;
};

const PATHWAYS = PATHWAY_OPTIONS.map((option) => option.value);
const PATHWAY_LABELS = Object.fromEntries(PATHWAY_OPTIONS.map((option) => [option.value, option.label]));
const GRADES = GRADE_LEVELS.map(String);

const toggle = <T,>(values: readonly T[], value: T) =>
  values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

/** Creates or edits one workshop. */
export function WorkshopSheet({ open, onClose, ...props }: WorkshopSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={props.workshop ? "Edit workshop" : "New workshop"} snapPoints={["90%"]} scrollable>
      {open ? <WorkshopForm {...props} onClose={onClose} /> : null}
    </Sheet>
  );
}

function WorkshopForm({ fridayId, workshop, sessionId, onClose, onDeleted }: Omit<WorkshopSheetProps, "open">) {
  const sessions = useQuery(api.flexFriday.sessions.listByFriday, { flexFridayId: fridayId });
  const { use24HourTime } = useClock();
  const create = useMutation(api.flexFriday.workshops.create);
  const update = useMutation(api.flexFriday.workshops.update);
  const remove = useMutation(api.flexFriday.workshops.remove);
  const { showToast } = useToast();
  const [title, setTitle] = useState(workshop?.title ?? "");
  const [description, setDescription] = useState(workshop?.description ?? "");
  const [location, setLocation] = useState(workshop?.location ?? "");
  const [capacity, setCapacity] = useState(workshop?.capacity ? String(workshop.capacity) : "");
  const [sessionIds, setSessionIds] = useState<Id<"flexSessions">[]>(workshop?.sessionIds ?? (sessionId ? [sessionId] : []));
  const [grades, setGrades] = useState<readonly number[]>(workshop?.targetGrades ?? []);
  const [majors, setMajors] = useState(workshop?.targetMajorPathways ?? []);
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!title.trim()) return setProblem("Give the workshop a title.");
    if (!sessionIds.length) return setProblem("Pick at least one session.");
    const seats = capacity.trim() ? Number(capacity) : null;
    if (seats !== null && (!Number.isInteger(seats) || seats < 1)) return setProblem("Seats must be a whole number, or empty for no limit.");
    setSaving(true);
    setProblem("");
    const fields = {
      title: title.trim(),
      sessionIds,
      targetGrades: [...grades],
      targetMajorPathways: majors,
      targetMinorPathways: workshop?.targetMinorPathways ?? [],
    };
    try {
      if (workshop) {
        // An emptied box clears what was saved before.
        await update({ workshopId: workshop._id, ...fields, description: description.trim() || null, location: location.trim() || null, capacity: seats });
      } else {
        await create({
          flexFridayId: fridayId,
          ...fields,
          description: description.trim() || undefined,
          location: location.trim() || undefined,
          capacity: seats ?? undefined,
        });
      }
      onClose();
      showToast({ title: workshop ? "Workshop saved" : "Workshop created", tone: "success" });
    } catch (error) {
      setProblem(errorMessage(error));
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!workshop) return;
    Alert.alert(`Delete ${workshop.title}?`, "Everyone’s registration and attendance for it are deleted too. This can’t be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete workshop",
        style: "destructive",
        onPress: () => {
          remove({ workshopId: workshop._id })
            .then(() => {
              onClose();
              showToast({ title: "Workshop deleted" });
              onDeleted?.();
            })
            .catch((error: unknown) => setProblem(errorMessage(error)));
        },
      },
    ]);
  }

  return (
    <>
      <ClubFormField label="Title">
        <TextField accessibilityLabel="Title" placeholder="Workshop title" value={title} onChangeText={setTitle} />
      </ClubFormField>
      <ClubFormField label="Description" hint="Optional">
        <TextField accessibilityLabel="Description" placeholder="What will students do?" value={description} onChangeText={setDescription} multiline style={{ minHeight: 72 }} />
      </ClubFormField>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 2 }}>
          <ClubFormField label="Where">
            <TextField accessibilityLabel="Where" placeholder="Room" value={location} onChangeText={setLocation} />
          </ClubFormField>
        </View>
        <View style={{ flex: 1 }}>
          <ClubFormField label="Seats">
            <TextField accessibilityLabel="Seats" placeholder="No limit" keyboardType="number-pad" value={capacity} onChangeText={setCapacity} />
          </ClubFormField>
        </View>
      </View>
      <ClubFormField label="Sessions">
        <ChipGroup
          values={(sessions ?? []).map((session) => session._id)}
          labels={Object.fromEntries((sessions ?? []).map((session) => [session._id, `${session.title} ${formatClockRange(session.startTime, session.endTime, use24HourTime)}`.trim()]))}
          selected={sessionIds}
          onToggle={(id) => setSessionIds((current) => toggle(current, id))}
        />
      </ClubFormField>
      <ClubFormField label="For grades" hint="Leave empty for everyone">
        <ChipGroup values={GRADES} selected={grades.map(String)} onToggle={(grade) => setGrades((current) => toggle(current, Number(grade)))} />
      </ClubFormField>
      <ClubFormField label="For pathways" hint="Leave empty for everyone">
        <ChipGroup values={PATHWAYS} labels={PATHWAY_LABELS} selected={majors} onToggle={(pathway) => setMajors((current) => toggle(current, pathway))} />
      </ClubFormField>
      {problem ? <Txt accessibilityRole="alert" variant="caption" tone="destructive">{problem}</Txt> : null}
      <Button title={workshop ? "Save" : "Create workshop"} loading={saving} disabled={saving || !title.trim() || !sessionIds.length} onPress={() => void save()} />
      {workshop ? <Button title="Delete workshop" variant="ghost" disabled={saving} onPress={confirmDelete} /> : null}
    </>
  );
}
