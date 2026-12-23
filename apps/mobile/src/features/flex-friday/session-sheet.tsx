import { clockToDate, dateToClock } from "@/lib/clock-time";
import { useState } from "react";
import { Alert } from "react-native";
import { Button, DateTimePicker, SegmentedControl, Sheet, TextField, Txt, useToast } from "@/components/ui";
import { ClubFormField } from "@/features/clubs/club-management-controls";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { api } from "~/apps/convex/src/_generated/api";
import type { Doc, Id } from "~/apps/convex/src/_generated/dataModel";

type EditableSession = Pick<Doc<"flexSessions">, "_id" | "title" | "description" | "startTime" | "endTime" | "sessionType">;
type SessionSheetProps = {
  open: boolean;
  fridayId: Id<"flexFridays">;
  /** Left out for a new session. */
  session?: EditableSession;
  onClose: () => void;
};

const TYPES = [
  { value: "STUDENT_CHOICE", label: "Students choose" },
  { value: "TEACHER_ASSIGNED", label: "Teachers assign" },
] as const;

/** Creates or edits one block of a Flex Friday. */
export function SessionSheet({ open, onClose, ...props }: SessionSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={props.session ? "Edit session" : "New session"} scrollable>
      {open ? <SessionForm {...props} onClose={onClose} /> : null}
    </Sheet>
  );
}

function SessionForm({ fridayId, session, onClose }: Omit<SessionSheetProps, "open">) {
  const create = useMutation(api.flexFriday.sessions.create);
  const update = useMutation(api.flexFriday.sessions.update);
  const remove = useMutation(api.flexFriday.sessions.remove);
  const { showToast } = useToast();
  const [title, setTitle] = useState(session?.title ?? "");
  const [description, setDescription] = useState(session?.description ?? "");
  const [type, setType] = useState<Doc<"flexSessions">["sessionType"]>(session?.sessionType ?? "STUDENT_CHOICE");
  const [start, setStart] = useState(() => clockToDate(session?.startTime ?? "13:00"));
  const [end, setEnd] = useState(() => clockToDate(session?.endTime ?? "14:30"));
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const startTime = dateToClock(start);
    const endTime = dateToClock(end);
    if (!title.trim()) return setProblem("Give the session a title.");
    if (endTime <= startTime) return setProblem("The session must end after it starts.");
    setSaving(true);
    setProblem("");
    const fields = { title: title.trim(), sessionType: type, startTime, endTime };
    try {
      if (session) await update({ sessionId: session._id, ...fields, description: description.trim() || null });
      else await create({ flexFridayId: fridayId, ...fields, description: description.trim() || undefined });
      onClose();
      showToast({ title: session ? "Session saved" : "Session created", tone: "success" });
    } catch (error) {
      setProblem(errorMessage(error));
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!session) return;
    Alert.alert(`Delete ${session.title}?`, "Workshops must be removed from it first.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete session",
        style: "destructive",
        onPress: () => {
          remove({ sessionId: session._id })
            .then(() => {
              onClose();
              showToast({ title: "Session deleted" });
            })
            .catch((error: unknown) => setProblem(errorMessage(error)));
        },
      },
    ]);
  }

  return (
    <>
      <ClubFormField label="Title">
        <TextField accessibilityLabel="Title" placeholder="Afternoon session" value={title} onChangeText={setTitle} />
      </ClubFormField>
      <ClubFormField label="Description" hint="Optional">
        <TextField accessibilityLabel="Description" placeholder="Details about this session" value={description} onChangeText={setDescription} multiline style={{ minHeight: 64 }} />
      </ClubFormField>
      <SegmentedControl value={type} onChange={setType} segments={TYPES} />
      <DateTimePicker label="Starts" mode="time" value={start} onChange={setStart} />
      <DateTimePicker label="Ends" mode="time" value={end} onChange={setEnd} />
      {problem ? <Txt accessibilityRole="alert" variant="caption" tone="destructive">{problem}</Txt> : null}
      <Button title={session ? "Save" : "Create session"} loading={saving} disabled={saving || !title.trim()} onPress={() => void save()} />
      {session ? <Button title="Delete session" variant="ghost" disabled={saving} onPress={confirmDelete} /> : null}
    </>
  );
}
