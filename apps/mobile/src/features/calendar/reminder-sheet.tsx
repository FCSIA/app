import { useState } from "react";
import { addDays, set, startOfDay } from "date-fns";
import { Button, DateTimePicker, Sheet, SwitchRow, TextField, useToast } from "@/components/ui";
import { ClubFormField, FieldProblem } from "@/features/clubs/club-management-controls";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useFieldChecks } from "@/lib/use-field-checks";
import { api } from "~/apps/convex/src/_generated/api";
import type { Doc } from "~/apps/convex/src/_generated/dataModel";
import { MAX_EVENT_DESCRIPTION_CHARACTERS, MAX_EVENT_TITLE_CHARACTERS } from "~/apps/shared/limits";

export type EditableReminder = Pick<
  Doc<"calendarEntries">,
  "_id" | "title" | "description" | "location" | "startAt" | "endAt" | "allDay"
>;

type ReminderSheetProps = {
  open: boolean;
  /** Left out for a new reminder. */
  reminder?: EditableReminder;
  /** Where a new reminder starts. */
  initialStart: Date;
  onClose: () => void;
};

const HOUR_MS = 3_600_000;
/** After the last bell. */
const DEFAULT_START_HOUR = 16;

/** Adds or edits one of the person's own calendar entries. */
export function ReminderSheet({ open, onClose, ...props }: ReminderSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={props.reminder ? "Edit reminder" : "Add to calendar"} scrollable>
      {open ? <ReminderForm {...props} onClose={onClose} /> : null}
    </Sheet>
  );
}

function ReminderForm({ reminder, initialStart, onClose }: Omit<ReminderSheetProps, "open">) {
  const create = useMutation(api.events.calendar.create);
  const update = useMutation(api.events.calendar.update);
  const { showToast } = useToast();
  const [title, setTitle] = useState(reminder?.title ?? "");
  const [location, setLocation] = useState(reminder?.location ?? "");
  const [description, setDescription] = useState(reminder?.description ?? "");
  const [allDay, setAllDay] = useState(reminder?.allDay ?? false);
  const [start, setStart] = useState(() => (reminder ? new Date(reminder.startAt) : initialStart));
  // An all-day entry is stored as ending when the next day begins.
  const [end, setEnd] = useState(() =>
    reminder
      ? new Date(reminder.allDay && reminder.endAt ? addDays(reminder.endAt, -1) : (reminder.endAt ?? reminder.startAt + HOUR_MS))
      : new Date(initialStart.getTime() + HOUR_MS),
  );
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const { error, checkAll } = useFieldChecks({ title: !title.trim() && "Give it a title." });
  const startAt = allDay ? startOfDay(start).getTime() : start.getTime();
  const endAt = allDay ? startOfDay(addDays(end, 1)).getTime() : end.getTime();
  const timeProblem = endAt <= startAt ? "It must end after it starts." : undefined;

  /** Moving the start keeps the length, as on the website. */
  function moveStart(next: Date) {
    setEnd((current) => new Date(next.getTime() + Math.max(0, current.getTime() - start.getTime())));
    setStart(next);
  }

  function changeAllDay(next: boolean) {
    setAllDay(next);
    // All-day entries sit at midnight, so give a timed one school-day hours to start from.
    if (next || start.getTime() !== startOfDay(start).getTime()) return;
    setStart(set(start, { hours: DEFAULT_START_HOUR }));
    setEnd(set(end, { hours: DEFAULT_START_HOUR + 1, minutes: 0 }));
  }

  async function save() {
    if (!checkAll() || timeProblem) return;
    setSaving(true);
    setProblem("");
    const fields = {
      title: title.trim(),
      location: location.trim() || undefined,
      description: description.trim() || undefined,
      startAt,
      endAt,
      allDay,
    };
    try {
      await (reminder ? update({ entryId: reminder._id, ...fields }) : create({ ...fields, source: "PERSONAL" }));
      onClose();
      showToast({ title: reminder ? "Changes saved" : "Added to calendar", tone: "success" });
    } catch (error) {
      setProblem(errorMessage(error));
      setSaving(false);
    }
  }

  return (
    <>
      <ClubFormField label="Title" error={error("title")}>
        <TextField accessibilityLabel="Title" state={error("title") ? "invalid" : "default"} placeholder="What is it?" maxLength={MAX_EVENT_TITLE_CHARACTERS} value={title} onChangeText={setTitle} />
      </ClubFormField>
      <SwitchRow label="All day" value={allDay} onValueChange={changeAllDay} />
      <DateTimePicker label="Starts" mode={allDay ? "date" : "datetime"} value={start} onChange={moveStart} />
      <DateTimePicker label="Ends" mode={allDay ? "date" : "datetime"} value={end} onChange={setEnd} />
      {timeProblem ? <FieldProblem>{timeProblem}</FieldProblem> : null}
      <ClubFormField label="Where" hint="Optional">
        <TextField accessibilityLabel="Where" placeholder="Room or place" value={location} onChangeText={setLocation} />
      </ClubFormField>
      <ClubFormField label="Notes" hint="Optional">
        <TextField accessibilityLabel="Notes" placeholder="Anything to remember" maxLength={MAX_EVENT_DESCRIPTION_CHARACTERS} value={description} onChangeText={setDescription} multiline />
      </ClubFormField>
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
      <Button title={reminder ? "Save" : "Add"} loading={saving} onPress={() => void save()} />
    </>
  );
}
