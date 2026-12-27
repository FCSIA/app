import { useState } from "react";
import { Dimensions, PixelRatio, Platform, View } from "react-native";
import { Image } from "expo-image";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { ImagePlus, X } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { FormScreen } from "@/components/screen";
import { Card, Badge, Button, IconButton, Section, TextField, Txt, useToast, WorkProgress } from "@/components/ui";
import { useAction, useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { timeAgo } from "@/lib/format";
import { usePhotoUpload } from "@/lib/use-photo-upload";
import { pickImages, type SelectedImage } from "@/lib/staged-image";
import { useTheme } from "@/lib/theme";
import { getLastMobileFeedbackRoute } from "@/lib/feedback-route";
import { layout, radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { FeedbackMetadata } from "~/apps/shared/feedback-metadata";
import { SUBMITTER_FEEDBACK_STATUS_LABELS, meaningfulReviewNote } from "~/apps/shared/feedback-status";
import { MAX_FEEDBACK_IMAGES, MAX_FEEDBACK_IMAGE_BYTES } from "~/apps/shared/limits";

const MAX_FEEDBACK_CHARACTERS = 1_000;

function feedbackMetadata(): FeedbackMetadata {
  const window = Dimensions.get("window");
  const screen = Dimensions.get("screen");
  const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const previousRoute = getLastMobileFeedbackRoute();
  return {
    userAgent: `IA App ${Constants.expoConfig?.version ?? ""} (${Device.modelName ?? Platform.OS}; ${Device.osName ?? Platform.OS} ${Device.osVersion ?? ""})`.slice(0, 512),
    platform: Platform.OS,
    language: locale,
    timezone: timeZone,
    viewportWidth: Math.round(window.width),
    viewportHeight: Math.round(window.height),
    screenWidth: Math.round(screen.width),
    screenHeight: Math.round(screen.height),
    pixelRatio: PixelRatio.get(),
    touchPoints: 5,
    displayMode: "standalone",
    ...(previousRoute ? { previousRoute } : {}),
  };
}

export default function FeedbackScreen() {
  const { color } = useTheme();
  const { showToast } = useToast();
  const submitReport = useMutation(api.moderation.reports.submit);
  const generateUploadUrl = useMutation(api.uploads.files.generateUploadUrl);
  const finalizeImage = useAction(api.uploads.files.finalizeFeedbackImage);
  const history = useQuery(api.moderation.reports.listMyFeedback);
  const [message, setMessage] = useState("");
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [sending, setSending] = useState(false);
  const { step, setStep, uploadPhotos } = usePhotoUpload();
  const trimmed = message.trim();

  async function addImages() {
    try {
      const picked = await pickImages({ limit: MAX_FEEDBACK_IMAGES - images.length, maxBytes: MAX_FEEDBACK_IMAGE_BYTES });
      if (picked.problem) showToast({ title: picked.problem, tone: "warning" });
      setImages((current) => [...current, ...picked.images].slice(0, MAX_FEEDBACK_IMAGES));
    } catch (error) {
      showToast({ title: "Photo wasn’t added", body: errorMessage(error), tone: "warning" });
    }
  }

  async function send() {
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const uploaded = await uploadPhotos(images, () => generateUploadUrl({ purpose: "FEEDBACK_IMAGE" }), finalizeImage);
      if (uploaded.length) setStep({ label: "Sending feedback" });
      await submitReport({
        contentType: "GENERAL",
        contentId: "report-page",
        reason: trimmed,
        imageUploadIds: uploaded.map((image) => image.imageUploadId),
        appVersion: `${Platform.OS} ${Constants.expoConfig?.version ?? "app"}`,
        clientMetadata: feedbackMetadata(),
      });
      setMessage("");
      setImages([]);
      showToast({ title: "Feedback sent", body: "School staff will review it.", tone: "success" });
    } catch (error) {
      showToast({ title: "Feedback wasn’t sent", body: errorMessage(error), tone: "warning" });
    } finally {
      setSending(false);
      setStep(null);
    }
  }

  return (
    <FormScreen title="Feedback" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ gap: spacing.md }}>
        <Txt variant="label">What would you like to change?</Txt>
        <TextField
          accessibilityLabel="What would you like to change?"
          placeholder="Describe an issue or suggest an improvement…"
          multiline
          editable={!sending}
          maxLength={MAX_FEEDBACK_CHARACTERS}
          value={message}
          onChangeText={setMessage}
          style={{ minHeight: 120 }}
        />
        {images.length ? (
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {images.map((image, index) => (
              <View key={`${image.uri}-${index}`} style={{ width: 72, height: 72, borderRadius: radii.sm, overflow: "hidden", backgroundColor: color("muted") }}>
                <Image source={{ uri: image.uri }} accessibilityLabel={image.name} contentFit="cover" style={{ flex: 1 }} />
                <View style={{ position: "absolute", top: 2, right: 2 }}>
                  <IconButton
                    icon={X}
                    size="xs"
                    label={`Remove ${image.name}`}
                    disabled={sending}
                    onPress={() => setImages((current) => current.filter((_, position) => position !== index))}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Button
            title={images.length ? `${images.length} of ${MAX_FEEDBACK_IMAGES} images` : "Add image"}
            icon={ImagePlus}
            size="sm"
            variant="secondary"
            disabled={sending || images.length >= MAX_FEEDBACK_IMAGES}
            onPress={() => void addImages()}
          />
          <Txt variant="caption" tone="muted">{message.length > MAX_FEEDBACK_CHARACTERS * 0.8 ? `${MAX_FEEDBACK_CHARACTERS - message.length} left` : `Up to ${MAX_FEEDBACK_IMAGES}, 5 MB each`}</Txt>
        </View>
        <Txt variant="label" style={{ fontWeight: "400" }}>
          This is posted on GitHub with your device type and app version, so leave out personal information.
        </Txt>
        <WorkProgress step={step} />
        <Button title="Send feedback" disabled={!trimmed} loading={sending} onPress={() => void send()} />
      </View>

      <Section title="Your feedback">
        <DataBoundary data={history} emptyTitle="No feedback yet">
          {(items) => (
            <Card style={{ paddingVertical: 0 }}>
              {items.map((item, index) => {
                const note = meaningfulReviewNote(item.reviewNote);
                return (
                  <View
                    key={item._id}
                    style={{ gap: spacing.sm, paddingVertical: spacing.lg, borderTopWidth: index ? 1 : 0, borderTopColor: color("border") }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
                      <Badge label={SUBMITTER_FEEDBACK_STATUS_LABELS[item.status]} />
                      <Txt variant="caption" tone="muted">{timeAgo(item.createdAt)}</Txt>
                    </View>
                    <Txt>{item.reason}</Txt>
                    {note ? <Txt variant="caption" tone="muted">{note}</Txt> : null}
                    {item.responses.map((response) => (
                      <View key={response._id} style={{ gap: layout.textGap, paddingLeft: spacing.md, borderLeftWidth: 2, borderLeftColor: color("border") }}>
                        <Txt variant="label" style={{ fontWeight: "600" }}>School staff<Txt variant="caption" tone="muted">{`  ${timeAgo(response.createdAt)}`}</Txt></Txt>
                        <Txt>{response.body}</Txt>
                      </View>
                    ))}
                  </View>
                );
              })}
            </Card>
          )}
        </DataBoundary>
      </Section>
    </FormScreen>
  );
}
