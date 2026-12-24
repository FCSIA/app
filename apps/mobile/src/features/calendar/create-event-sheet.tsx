import { MAX_EVENT_DESCRIPTION_CHARACTERS, MAX_EVENT_TITLE_CHARACTERS } from "~/apps/shared/limits";
import { errorMessage } from "@/lib/errors";
import { EVENT_GENERAL_CREATOR_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@/lib/convex-react";
import { addHours, startOfHour } from "date-fns";
import { Button, ChipGroup, MoreOptions, Sheet, TextField, useToast } from "@/components/ui";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { ClubFormField, FieldProblem } from "@/features/clubs/club-management-controls";
import { useCurrentUser } from "@/lib/auth";
import { useFieldChecks } from "@/lib/use-field-checks";
import { api } from "~/apps/convex/src/_generated/api";

/** The next full hour, for an hour: close to right for most events, and quick to change. */
function defaultTimes() {
  const start = addHours(startOfHour(new Date()), 1);
  return { start, end: addHours(start, 1) };
}

const EMPTY = { title: "", description: "", location: "" };

type CreateEventSheetProps = {
  open: boolean;
  onClose: () => void;
  defaultClubId?: string;
};

export function CreateEventSheet({ open, onClose, defaultClubId }: CreateEventSheetProps) {
  const user = useCurrentUser();
  const myClubs = useQuery(api.clubs.management.getMyClubs, {});
  const createEvent = useMutation(api.events.events.create);
  const { showToast } = useToast();

  const canCreateGeneral = hasAnyRole(user, EVENT_GENERAL_CREATOR_ROLES);

  const availableClubs = useMemo(
    () =>
      [
        ...((myClubs?.memberOf ?? []).filter(
          (club: any) => club.role === "LEADER" || club.role === "SPONSOR",
        )),
        ...(myClubs?.sponsoring ?? []),
      ].filter(
        (club: any, index: number, list: any[]) =>
          list.findIndex((item) => item._id === club._id) === index,
      ),
    [myClubs],
  );

  const [form, setForm] = useState(EMPTY);
  // Null until someone picks, so the first club fills in once the list has loaded.
  const [pickedClubId, setPickedClubId] = useState<string | null>(null);
  const [{ start: startAt, end: endAt }, setTimes] = useState(defaultTimes);
  const [creating, setCreating] = useState(false);

  const selectedClubId = pickedClubId ?? defaultClubId ?? (canCreateGeneral ? "" : (availableClubs[0]?._id ?? ""));
  const { error, checkOnLeave, checkAll, reset: resetChecks } = useFieldChecks({
    title: !form.title.trim() && "Give the event a title.",
    club: !canCreateGeneral && !selectedClubId && "Choose which club this is for.",
  });
  // Dates are always filled in, so a wrong pair shows straight away.
  const timeProblem = endAt.getTime() <= startAt.getTime() ? "It must end after it starts." : undefined;
  // Admins and the club's sponsors publish straight away; a leader's event waits for a sponsor.
  const needsApproval =
    !canCreateGeneral && !(myClubs?.sponsoring ?? []).some((club: any) => club._id === selectedClubId);

  function reset() {
    setForm(EMPTY);
    setPickedClubId(null);
    setTimes(defaultTimes());
    resetChecks();
  }

  /** Moving the start keeps the length, as for calendar reminders. */
  function moveStart(next: Date) {
    setTimes((current) => ({ start: next, end: new Date(next.getTime() + Math.max(0, current.end.getTime() - current.start.getTime())) }));
  }

  function handleClose() {
    if (creating) return;
    reset();
    onClose();
  }

  async function submitCreate() {
    if (!checkAll() || timeProblem) return;
    setCreating(true);
    try {
      await createEvent({
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        location: form.location.trim() || undefined,
        startAt: startAt.getTime(),
        endAt: endAt.getTime(),
        clubId: selectedClubId ? (selectedClubId as any) : undefined,
      });
      showToast({
        title: needsApproval ? "Sent for approval" : "Event created",
        body: needsApproval ? "A sponsor will review it first." : undefined,
        tone: "success",
      });
      handleClose();
    } catch (error) {
      showToast({
        title: needsApproval ? "Event not sent" : "Event not created",
        body: errorMessage(error),
        tone: "warning",
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <Sheet open={open} onClose={handleClose} title="New event" scrollable>
      <ClubFormField label="Title" error={error("title")}>
        <TextField
          accessibilityLabel="Title"
          state={error("title") ? "invalid" : "default"}
          onBlur={checkOnLeave("title", form.title)}
          value={form.title}
          onChangeText={(title) => setForm((current) => ({ ...current, title }))}
          placeholder="What is it?"
          maxLength={MAX_EVENT_TITLE_CHARACTERS}
        />
      </ClubFormField>
      <DateTimePicker label="Starts" value={startAt} onChange={moveStart} mode="datetime" />
      <DateTimePicker label="Ends" value={endAt} onChange={(end) => setTimes((current) => ({ ...current, end }))} mode="datetime" />
      {timeProblem ? <FieldProblem>{timeProblem}</FieldProblem> : null}
      <ClubFormField label="Where" hint="Optional">
        <TextField
          accessibilityLabel="Where"
          value={form.location}
          onChangeText={(location) => setForm((current) => ({ ...current, location }))}
          placeholder="Room or place"
        />
      </ClubFormField>
      {defaultClubId ? null : (
        <ClubFormField label="Organizer" error={error("club")}>
          {canCreateGeneral ? (
            <ChipGroup
              values={["GENERAL"] as const}
              selected={!selectedClubId ? ["GENERAL"] : []}
              labels={{ GENERAL: "School" }}
              onToggle={() => setPickedClubId("")}
            />
          ) : null}
          {availableClubs.length > 0 ? (
            <ChipGroup
              values={availableClubs.map((club: any) => club._id)}
              selected={selectedClubId ? [selectedClubId] : []}
              labels={Object.fromEntries(
                availableClubs.map((club: any) => [club._id, club.name]),
              )}
              onToggle={setPickedClubId}
            />
          ) : null}
        </ClubFormField>
      )}
      <MoreOptions label="Add details">
        <ClubFormField label="Details">
          <TextField
            accessibilityLabel="Details"
            value={form.description}
            onChangeText={(description) => setForm((current) => ({ ...current, description }))}
            placeholder="What to know or bring"
            maxLength={MAX_EVENT_DESCRIPTION_CHARACTERS}
            multiline
          />
        </ClubFormField>
      </MoreOptions>
      <Button
        title={needsApproval ? "Send for approval" : "Create event"}
        onPress={() => void submitCreate()}
        loading={creating}
      />
    </Sheet>
  );
}
