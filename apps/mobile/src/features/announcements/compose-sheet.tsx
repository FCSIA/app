import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { ImagePlus, X } from "lucide-react-native";
import {
  Button,
  ChipGroup,
  DateTimePicker,
  IconButton,
  SegmentedControl,
  Sheet,
  SwitchRow,
  TextField,
  Txt,
  MoreOptions,
  WorkProgress,
  useToast,
} from "@/components/ui";
import { ClubFormField, FieldProblem } from "@/features/clubs/club-management-controls";
import { useCurrentUser } from "@/lib/auth";
import { useAction, useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { pickImages, type SelectedImage } from "@/lib/staged-image";
import { usePhotoUpload } from "@/lib/use-photo-upload";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { GRADE_LEVELS, PATHWAY_OPTIONS } from "~/apps/shared/labels";
import {
  MAX_ANNOUNCEMENT_BODY_CHARACTERS,
  MAX_ANNOUNCEMENT_EMBEDS,
  MAX_ANNOUNCEMENT_IMAGES,
  MAX_ANNOUNCEMENT_IMAGE_BYTES,
  MAX_ANNOUNCEMENT_TITLE_CHARACTERS,
} from "~/apps/shared/limits";
import { readLink } from "~/apps/shared/forgiving-input";
import { isAdmin } from "~/apps/shared/roles";

type ComposeSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Set to post to one club instead of the school. */
  clubId?: Id<"clubs">;
  /** A club leader's post waits for a sponsor to approve it. */
  needsApproval?: boolean;
};

const GRADES = GRADE_LEVELS.map(String);
const PATHWAYS = PATHWAY_OPTIONS.map((option) => option.value);
const PATHWAY_LABELS = Object.fromEntries(PATHWAY_OPTIONS.map((option) => [option.value, option.label]));

const toggle = <T,>(values: readonly T[], value: T) =>
  values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

/** Writes a new announcement, for the whole school, some students, or one club. */
export function ComposeAnnouncementSheet({ open, onClose, ...props }: ComposeSheetProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={props.needsApproval ? "Propose announcement" : "New announcement"}
      snapPoints={["90%"]}
      scrollable
    >
      {open ? <ComposeForm {...props} onClose={onClose} /> : null}
    </Sheet>
  );
}

function ComposeForm({ onClose, clubId, needsApproval }: Omit<ComposeSheetProps, "open">) {
  const user = useCurrentUser();
  const create = useMutation(api.announcements.feed.create);
  const generateUploadUrl = useMutation(api.uploads.files.generateUploadUrl);
  const finalizeImage = useAction(api.uploads.files.finalizeAnnouncementImage);
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [links, setLinks] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [audience, setAudience] = useState<"everyone" | "some">("everyone");
  const [grades, setGrades] = useState<string[]>([]);
  const [pathways, setPathways] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState<Date>();
  const [allowComments, setAllowComments] = useState(false);
  const [notify, setNotify] = useState(false);
  const [important, setImportant] = useState(false);
  const [problem, setProblem] = useState("");
  const [linkProblem, setLinkProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const { step, setStep, uploadPhotos } = usePhotoUpload();
  const targeted = !clubId && audience === "some";
  const canPromote = !clubId && isAdmin(user);

  async function addPhotos() {
    try {
      const picked = await pickImages({
        limit: MAX_ANNOUNCEMENT_IMAGES - images.length,
        maxBytes: MAX_ANNOUNCEMENT_IMAGE_BYTES,
      });
      setImages((current) => [...current, ...picked.images].slice(0, MAX_ANNOUNCEMENT_IMAGES));
      setProblem(picked.problem ?? "");
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  /** The typed link added to the list, or null when it can't be used. */
  function withTypedLink() {
    if (!link.trim()) return links;
    const url = readLink(link);
    if (!url) {
      setLinkProblem("Enter a web address, like school.org.");
      return null;
    }
    return links.includes(url) ? links : [...links, url];
  }

  async function post() {
    if (!title.trim() || !body.trim()) return setProblem("Add a title and a message.");
    if (targeted && !grades.length && !pathways.length) return setProblem("Pick at least one grade or pathway.");
    if (expiresAt && expiresAt.getTime() <= Date.now()) return setProblem("The end date must be in the future.");
    const embedUrls = withTypedLink();
    if (!embedUrls) return;
    setSaving(true);
    setProblem("");
    try {
      const uploaded = await uploadPhotos(images, () => generateUploadUrl({ purpose: "ANNOUNCEMENT_IMAGE" }), finalizeImage);
      if (uploaded.length) setStep({ label: needsApproval ? "Sending for approval" : "Posting" });
      await create({
        title: title.trim(),
        body: body.trim(),
        targetType: clubId
          ? "CLUB"
          : !targeted
            ? "SCHOOL_WIDE"
            : grades.length && pathways.length
              ? "INTERSECTION"
              : grades.length
                ? "GRADE"
                : "PATHWAY",
        clubId,
        targetGrades: targeted ? grades.map(Number) : [],
        targetMajorPathways: targeted ? pathways : [],
        targetMinorPathways: [],
        allowComments,
        isAdminGeneral: canPromote && notify,
        promoted: canPromote && important,
        expiresAt: expiresAt?.getTime(),
        imageUploadIds: uploaded.map((image) => image.imageUploadId),
        embedUrls,
      });
      onClose();
      showToast({
        title: needsApproval ? "Sent for approval" : "Announcement posted",
        body: needsApproval ? "A sponsor will review it first." : undefined,
        tone: "success",
      });
    } catch (error) {
      setProblem(errorMessage(error));
      setSaving(false);
      setStep(null);
    }
  }

  return (
    <>
      <ClubFormField label="Title">
        <TextField accessibilityLabel="Title" placeholder="What’s it about?" maxLength={MAX_ANNOUNCEMENT_TITLE_CHARACTERS} value={title} onChangeText={setTitle} />
      </ClubFormField>
      <ClubFormField label="Message">
        <TextField accessibilityLabel="Message" placeholder="Write the update…" maxLength={MAX_ANNOUNCEMENT_BODY_CHARACTERS} value={body} onChangeText={setBody} multiline style={{ minHeight: 110 }} />
      </ClubFormField>

      {images.length ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {images.map((image, index) => (
            <View key={image.uri}>
              <Image source={{ uri: image.uri }} contentFit="cover" style={{ width: 84, height: 84, borderRadius: radii.sm }} />
              <View style={{ position: "absolute", top: 2, right: 2 }}>
                <IconButton
                  icon={X}
                  label={`Remove photo ${index + 1}`}
                  size="xs"
                  disabled={saving}
                  onPress={() => setImages((current) => current.filter((item) => item !== image))}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {images.length < MAX_ANNOUNCEMENT_IMAGES ? (
        <Button title="Add photos" icon={ImagePlus} size="sm" variant="secondary" disabled={saving} onPress={() => void addPhotos()} style={{ alignSelf: "flex-start" }} />
      ) : null}

      {clubId ? null : (
        <ClubFormField label="Who sees it">
          <SegmentedControl
            value={audience}
            onChange={setAudience}
            segments={[
              { value: "everyone", label: "Whole school" },
              { value: "some", label: "Some students" },
            ]}
          />
        </ClubFormField>
      )}
      {targeted ? (
        <>
          <ClubFormField label="Grades">
            <ChipGroup values={GRADES} selected={grades} onToggle={(grade) => setGrades((current) => toggle(current, grade))} />
          </ClubFormField>
          <ClubFormField label="Pathways">
            <ChipGroup values={PATHWAYS} labels={PATHWAY_LABELS} selected={pathways} onToggle={(pathway) => setPathways((current) => toggle(current, pathway))} />
          </ClubFormField>
        </>
      ) : null}
      <MoreOptions>
        {links.map((url) => (
          <View key={url} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Txt variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>{url}</Txt>
            <IconButton icon={X} label={`Remove link ${url}`} size="xs" variant="ghost" onPress={() => setLinks((current) => current.filter((item) => item !== url))} />
          </View>
        ))}
        {links.length < MAX_ANNOUNCEMENT_EMBEDS ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <TextField
              accessibilityLabel="Link"
              placeholder="Add a link"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={link}
              state={linkProblem ? "invalid" : "default"}
              onChangeText={(value) => {
                setLink(value);
                setLinkProblem("");
              }}
              style={{ flex: 1 }}
            />
            <Button
              title="Add"
              size="sm"
              variant="tertiary"
              disabled={!link.trim()}
              onPress={() => {
                const next = withTypedLink();
                if (!next) return;
                setLinks(next);
                setLink("");
              }}
            />
          </View>
        ) : null}
        {linkProblem ? <FieldProblem>{linkProblem}</FieldProblem> : null}
        {clubId ? null : (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <DateTimePicker label="Ends" mode="datetime" placeholder="Set an end date" value={expiresAt} onChange={setExpiresAt} minimumDate={new Date()} />
            </View>
            {expiresAt ? <IconButton icon={X} label="Remove end date" size="sm" variant="ghost" onPress={() => setExpiresAt(undefined)} /> : null}
          </View>
        )}
        <SwitchRow label="Allow comments" value={allowComments} onValueChange={setAllowComments} />
        {canPromote ? (
          <>
            <SwitchRow label="Send a push notification" value={notify} onValueChange={setNotify} />
            <SwitchRow label="Mark important for a month" value={important} onValueChange={setImportant} />
          </>
        ) : null}
      </MoreOptions>
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
      <WorkProgress step={step} />
      <Button title={needsApproval ? "Send for approval" : "Post"} loading={saving} disabled={saving || !title.trim() || !body.trim()} onPress={() => void post()} />
    </>
  );
}
