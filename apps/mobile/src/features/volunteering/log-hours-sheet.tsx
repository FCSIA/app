import { useRef, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { format } from "date-fns";
import { ImagePlus } from "lucide-react-native";
import { Button, DateTimePicker, Sheet, TextField, Txt, useToast } from "@/components/ui";
import { ClubFormField } from "@/features/clubs/club-management-controls";
import { useAction, useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { pickImages, uploadImage, type SelectedImage } from "@/lib/staged-image";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { MAX_VOLUNTEER_PROOF_BYTES } from "~/apps/shared/limits";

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
    const hours = Number(form.hours || 0);
    const minutes = Number(form.minutes || 0);
    const total = hours * 60 + minutes;
    if (form.activity.trim().length < 3) return setError("Say what you did, in at least 3 characters.");
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || minutes > 59 || total < 1 || total > 1440) {
      return setError("Enter between 1 minute and 24 hours, using whole hours and minutes.");
    }
    if (!proof) return setError("Add a proof photo.");
    setBusy(true);
    setError("");
    try {
      if (staged.current?.image !== proof) {
        const uploaded = await uploadImage(proof, await generateUploadUrl({ purpose: "VOLUNTEER_PROOF" }));
        staged.current = { image: proof, ...(await finalize(uploaded)) };
      }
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
      onClose();
      showToast({ title: "Hours submitted", body: "Your approved total updates after review.", tone: "success" });
    } catch (cause) {
      const message = errorMessage(cause);
      if (/Proof image not found|already been submitted/.test(message)) staged.current = null;
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title="Log service hours" snapPoints={["88%"]} scrollable>
      <ClubFormField label="Activity">
        <TextField {...field("activity")} placeholder="What did you do?" maxLength={120} />
      </ClubFormField>
      <DateTimePicker label="Date of service" value={date} onChange={setDate} maximumDate={new Date()} />
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <ClubFormField label="Hours">
            <TextField {...field("hours")} placeholder="0" keyboardType="number-pad" maxLength={2} />
          </ClubFormField>
        </View>
        <View style={{ flex: 1 }}>
          <ClubFormField label="Minutes">
            <TextField {...field("minutes")} placeholder="0" keyboardType="number-pad" maxLength={2} />
          </ClubFormField>
        </View>
      </View>
      <ClubFormField label="Proof photo" hint="Required, up to 5 MB">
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
      <ClubFormField label="Notes" hint="Optional">
        <TextField {...field("notes")} placeholder="Details that help a reviewer" maxLength={1000} multiline style={{ minHeight: 72 }} />
      </ClubFormField>
      {error ? <Txt accessibilityRole="alert" variant="caption" tone="destructive">{error}</Txt> : null}
      <Button title="Submit for review" loading={busy} onPress={() => void save()} />
    </Sheet>
  );
}
