import { MAX_EVENT_DESCRIPTION_CHARACTERS, MAX_EVENT_TITLE_CHARACTERS } from "~/apps/shared/limits";
import { errorMessage } from "@/lib/errors";
import { EVENT_GENERAL_CREATOR_ROLES, hasAnyRole } from "~/apps/shared/roles";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@/lib/convex-react";
import { Button, ChipGroup, Sheet, TextField, useToast } from "@/components/ui";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { ClubFormField } from "@/features/clubs/club-management-controls";
import { useCurrentUser } from "@/lib/auth";
import { api } from "~/apps/convex/src/_generated/api";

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

  const [form, setForm] = useState({
    title: "",
    description: "",
    location: "",
    clubId: defaultClubId ?? (!canCreateGeneral ? (availableClubs[0]?._id ?? "") : ""),
  });
  const [startAt, setStartAt] = useState<Date | undefined>(undefined);
  const [endAt, setEndAt] = useState<Date | undefined>(undefined);
  const [creating, setCreating] = useState(false);

  const selectedClubId = form.clubId;
  // Admins and the club's sponsors publish straight away; a leader's event waits for a sponsor.
  const needsApproval =
    !canCreateGeneral && !(myClubs?.sponsoring ?? []).some((club: any) => club._id === selectedClubId);

  function reset() {
    setForm({
      title: "",
      description: "",
      location: "",
      clubId: defaultClubId ?? (!canCreateGeneral ? (availableClubs[0]?._id ?? "") : ""),
    });
    setStartAt(undefined);
    setEndAt(undefined);
  }

  function handleClose() {
    if (creating) return;
    reset();
    onClose();
  }

  async function submitCreate() {
    if (!form.title.trim() || !startAt) {
      showToast({ title: "Add a title and valid start time" });
      return;
    }
    if (!canCreateGeneral && !selectedClubId) {
      showToast({ title: "Choose a club" });
      return;
    }
    setCreating(true);
    try {
      await createEvent({
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        location: form.location.trim() || undefined,
        startAt: startAt.getTime(),
        endAt: endAt ? endAt.getTime() : undefined,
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
      <ClubFormField label="Title">
        <TextField
          accessibilityLabel="Title"
          value={form.title}
          onChangeText={(title) => setForm((current) => ({ ...current, title }))}
          placeholder="What is it?"
          maxLength={MAX_EVENT_TITLE_CHARACTERS}
        />
      </ClubFormField>
      <DateTimePicker
        label="Starts"
        value={startAt}
        onChange={setStartAt}
        mode="datetime"
        placeholder="Set start time"
      />
      <DateTimePicker
        label="Ends"
        value={endAt}
        onChange={setEndAt}
        mode="datetime"
        minimumDate={startAt}
        placeholder="Set end time (optional)"
      />
      <ClubFormField label="Where" hint="Optional">
        <TextField
          accessibilityLabel="Where"
          value={form.location}
          onChangeText={(location) => setForm((current) => ({ ...current, location }))}
          placeholder="Room or place"
        />
      </ClubFormField>
      <ClubFormField label="Details" hint="Optional">
        <TextField
          accessibilityLabel="Details"
          value={form.description}
          onChangeText={(description) => setForm((current) => ({ ...current, description }))}
          placeholder="What to know or bring"
          maxLength={MAX_EVENT_DESCRIPTION_CHARACTERS}
          multiline
        />
      </ClubFormField>

      {defaultClubId ? null : (
        <ClubFormField label="Organizer">
          {canCreateGeneral ? (
            <ChipGroup
              values={["GENERAL"] as const}
              selected={!form.clubId ? ["GENERAL"] : []}
              labels={{ GENERAL: "School" }}
              onToggle={() => setForm((current) => ({ ...current, clubId: "" }))}
            />
          ) : null}
          {availableClubs.length > 0 ? (
            <ChipGroup
              values={availableClubs.map((club: any) => club._id)}
              selected={selectedClubId ? [selectedClubId] : []}
              labels={Object.fromEntries(
                availableClubs.map((club: any) => [club._id, club.name]),
              )}
              onToggle={(clubId) => setForm((current) => ({ ...current, clubId }))}
            />
          ) : null}
        </ClubFormField>
      )}
      <Button
        title={needsApproval ? "Send for approval" : "Create event"}
        onPress={() => void submitCreate()}
        loading={creating}
        disabled={creating || !form.title.trim() || !startAt}
      />
    </Sheet>
  );
}
