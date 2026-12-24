import { useRef, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { format } from "date-fns";
import { ImagePlus } from "lucide-react-native";
import { Button, DateTimePicker, MoreOptions, Sheet, TextField, WorkProgress, useToast } from "@/components/ui";
import { ClubFormField, FieldProblem } from "@/features/clubs/club-management-controls";
import { useAction, useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { pickImages, type SelectedImage } from "@/lib/staged-image";
import { useFieldChecks } from "@/lib/use-field-checks";
import { usePhotoUpload } from "@/lib/use-photo-upload";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { readDuration } from "~/apps/shared/forgiving-input";
import { MAX_VOLUNTEER_PROOF_BYTES } from "~/apps/shared/limits";

const MAX_MINUTES = 24 * 60;
const EMPTY = { activity: "", hours: "", minutes: "", notes: "" };

export function LogHoursSheet({ clubId, open, onClose }: { clubId: Id<"clubs">; open: boolean; onClose: () => void }) {
  const { color } = useTheme();
  const { showToast } = useToast();
  const generateUploadUrl = useMutation(api.uploads.files.generateUploadUrl);
  const finalize = useAction(api.uploads.files.finalizeVolunteerProof);
  const submit = useMutation(api.clubs.volunteering.submit);
  const [form, setForm] = useState(EMPTY);
  const [date, setDate] = useState(() => new Date());
  const [proof, setProof] = useState<SelectedImage | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { step, setStep, uploadPhotos } = usePhotoUpload();
  const total = readDuration(form.hours, form.minutes);
  const checks = useFieldChecks({
    activity: form.activity.trim().length < 3 && "Say what you did, in at least 3 characters.",
    time: (!total || total > MAX_MINUTES) && "Enter up to 24 hours, like 1.5.",
    proof: !proof && "Add a photo that shows you were there.",
  });
  // An uploaded photo is kept when the form needs a correction, so sending
  // again does not upload it twice.
  const staged = useRef<{ image: SelectedImage; proofUploadId: Id<"volunteerProofUploads"> } | null>(null);
  const field = (key: keyof typeof EMPTY) => ({
    accessibilityLabel: { activity: "Activity", hours: "Hours", minutes: "Minutes", notes: "Notes" }[key],
    value: form[key],
    editable: !busy,
    onChangeText: (value: string) => {
      setForm((current) => ({ ...current, [key]: value }));
      setError("");
    },
  });

  /** Turns "1.5" or 90 minutes into 1 hour 30, once the person has moved on. */
  function tidyTime() {
    checks.checkOnLeave("time", form.hours + form.minutes)();
    if (!total || total > MAX_MINUTES) return;
    setForm((current) => ({ ...current, hours: String(Math.floor(total / 60) || ""), minutes: String(total % 60 || "") }));
  }

  async function choosePhoto() {
    try {
      const { images, problem } = await pickImages({ limit: 1, maxBytes: MAX_VOLUNTEER_PROOF_BYTES });
      if (images[0]) {
        staged.current = null;
        setProof(images[0]);
      }
      if (images[0] || problem) setError(problem ?? "");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function save() {
    if (!checks.checkAll() || !proof || !total) return;
    setBusy(true);
    setError("");
    try {
      if (staged.current?.image !== proof) {
        const [uploaded] = await uploadPhotos([proof], () => generateUploadUrl({ purpose: "VOLUNTEER_PROOF" }), finalize);
        staged.current = { image: proof, proofUploadId: uploaded.proofUploadId };
      }
      setStep({ label: "Sending for review" });
      await submit({
        clubId,
        activity: form.activity.trim(),
        serviceDate: format(date, "yyyy-MM-dd"),
        minutes: total,
        notes: form.notes.trim(),
        proofUploadId: staged.current.proofUploadId,
      });
      staged.current = null;
      setForm(EMPTY);
      setDate(new Date());
      setProof(null);
      checks.reset();
      onClose();
      showToast({ title: "Hours submitted", body: "Your approved total updates after review.", tone: "success" });
    } catch (cause) {
      const message = errorMessage(cause);
      if (/Proof image not found|already been submitted/.test(message)) staged.current = null;
      setError(message);
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title="Log service hours" snapPoints={["88%"]} scrollable>
      <ClubFormField label="Activity" error={checks.error("activity")}>
        <TextField {...field("activity")} state={checks.error("activity") ? "invalid" : "default"} onBlur={checks.checkOnLeave("activity", form.activity)} placeholder="What did you do?" maxLength={120} />
      </ClubFormField>
      <DateTimePicker label="Date of service" value={date} onChange={setDate} maximumDate={new Date()} />
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <ClubFormField label="Hours">
              <TextField {...field("hours")} placeholder="0" keyboardType="decimal-pad" maxLength={5} state={checks.error("time") ? "invalid" : "default"} onBlur={tidyTime} />
            </ClubFormField>
          </View>
          <View style={{ flex: 1 }}>
            <ClubFormField label="Minutes">
              <TextField {...field("minutes")} placeholder="0" keyboardType="number-pad" maxLength={4} state={checks.error("time") ? "invalid" : "default"} onBlur={tidyTime} />
            </ClubFormField>
          </View>
        </View>
        {checks.error("time") ? <FieldProblem>{checks.error("time")!}</FieldProblem> : null}
      </View>
      <ClubFormField label="Proof photo" hint="Up to 5 MB" error={checks.error("proof")}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          {proof ? (
            <Image
              source={{ uri: proof.uri }}
              accessibilityLabel="Selected proof photo"
              contentFit="cover"
              style={{ width: 72, height: 72, borderRadius: radii.sm, backgroundColor: color("muted") }}
            />
          ) : null}
          <Button
            title={proof ? "Change photo" : "Choose photo"}
            icon={ImagePlus}
            size="sm"
            variant="secondary"
            disabled={busy}
            onPress={() => void choosePhoto()}
          />
        </View>
      </ClubFormField>
      <MoreOptions label="Add a note">
        <ClubFormField label="Notes">
          <TextField {...field("notes")} placeholder="Details that help a reviewer" maxLength={1000} multiline style={{ minHeight: 72 }} />
        </ClubFormField>
      </MoreOptions>
      {error ? <FieldProblem>{error}</FieldProblem> : null}
      <WorkProgress step={step} />
      <Button title="Submit for review" loading={busy} onPress={() => void save()} />
    </Sheet>
  );
}
