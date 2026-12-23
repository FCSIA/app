import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import type { FunctionReturnType } from "convex/server";
import { ExternalLink, RotateCcw } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { Avatar, Badge, Button, PressableScale, Section, TextField, Txt } from "@/components/ui";
import { AttachmentViewer } from "@/features/chat/attachment-viewer";
import type { ChatAttachment } from "@/features/chat/types";
import { useClock } from "@/lib/clock";
import { useLiveCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { shortDate } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { useTask } from "@/lib/use-task";
import { api } from "~/apps/convex/src/_generated/api";
import { STAFF_FEEDBACK_STATUS_LABELS, type FeedbackStatus } from "~/apps/shared/feedback-status";
import { canRetryGithubSync, githubSyncStaleAt } from "~/apps/shared/feedback-sync";
import { isSuperAdmin } from "~/apps/shared/roles";
import { displayName } from "~/apps/shared/user-name";

type Report = NonNullable<FunctionReturnType<typeof api.moderation.reports.getFeedback>>;

const STATUS_COLORS = { PENDING: "amber", IN_REVIEW: "blue", RESOLVED: "green", DISMISSED: "gray" } as const;

/** The likely next step comes first. */
const NEXT_STEPS: Record<FeedbackStatus, { label: string; status: FeedbackStatus }[]> = {
  PENDING: [{ label: "Start review", status: "IN_REVIEW" }, { label: "Resolve", status: "RESOLVED" }, { label: "Archive", status: "DISMISSED" }],
  IN_REVIEW: [{ label: "Resolve", status: "RESOLVED" }, { label: "Archive", status: "DISMISSED" }, { label: "Back to New", status: "PENDING" }],
  RESOLVED: [{ label: "Reopen", status: "IN_REVIEW" }],
  DISMISSED: [{ label: "Reopen", status: "IN_REVIEW" }],
};

export function FeedbackDetailScreen() {
  const { reportId } = useLocalSearchParams<{ reportId: string }>();
  const report = useQuery(api.moderation.reports.getFeedback, reportId ? { reportId } : "skip");
  const clock = useClock();

  return (
    <Screen
      navigation={
        <AppDetailHeader
          leading={report ? <Avatar person={report.submitter} size={36} /> : undefined}
          title={report ? displayName(report.submitter) : "Feedback"}
          subtitle={report ? `${shortDate(report._creationTime)}, ${clock.time(report._creationTime)}${report.appVersion ? ` · ${report.appVersion}` : ""}` : undefined}
        />
      }
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ gap: spacing.xl }}
    >
      <DataBoundary data={report} missing="feedback">
        {(item) => <FeedbackDetail key={item._id} report={item} />}
      </DataBoundary>
    </Screen>
  );
}

/** The current time, read again once `deadline` has passed. */
function useNowPast(deadline: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === undefined || now >= deadline) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [deadline, now]);
  return now;
}

function FeedbackDetail({ report }: { report: Report }) {
  const { color } = useTheme();
  const clock = useClock();
  const canAnswer = isSuperAdmin(useLiveCurrentUser());
  const updateReport = useMutation(api.moderation.reports.update);
  const addResponse = useMutation(api.moderation.reports.addFeedbackResponse);
  const retrySync = useMutation(api.moderation.reports.retryGithubIssueSync);
  const { busy, run } = useTask();
  const [reply, setReply] = useState("");
  const [openImage, setOpenImage] = useState<Report["images"][number] | null>(null);
  const now = useNowPast(githubSyncStaleAt(report));
  const person = displayName(report.submitter);
  const device = report.clientMetadata;

  async function sendReply() {
    if (await run("reply", "Reply not sent", () => addResponse({ reportId: report._id, body: reply.trim() }), "Reply sent")) setReply("");
  }

  return (
    <>
      <View style={{ gap: spacing.lg }}>
        <Badge label={STAFF_FEEDBACK_STATUS_LABELS[report.status]} color={STATUS_COLORS[report.status]} variant="dot" />
        <Txt selectable>{report.reason}</Txt>
        {report.images.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {report.images.map((image, index) => (
              <PressableScale key={image._id} accessibilityLabel={`Open picture ${index + 1}`} onPress={() => setOpenImage(image)}>
                <Image
                  source={{ uri: image.url }}
                  autoplay={false}
                  contentFit="cover"
                  style={{ width: 84, height: 84, borderRadius: radii.md, backgroundColor: color("secondary") }}
                />
              </PressableScale>
            ))}
          </View>
        ) : null}
        {report.githubIssueUrl ? (
          <Button
            title={`GitHub issue #${report.githubIssueNumber}`}
            icon={ExternalLink}
            size="sm"
            variant="tertiary"
            style={{ alignSelf: "flex-start" }}
            onPress={() => void Linking.openURL(report.githubIssueUrl!)}
          />
        ) : report.githubIssueSyncState && canRetryGithubSync(report, now) ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
              {report.githubIssueSyncState === "FAILED" ? "Not on GitHub yet" : "GitHub sync stalled"}
            </Txt>
            {canAnswer ? (
              <Button
                title="Retry"
                icon={RotateCcw}
                size="sm"
                variant="tertiary"
                loading={busy === "sync"}
                onPress={() => void run("sync", "Couldn’t retry", () => retrySync({ reportId: report._id }), "Trying GitHub again")}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      {canAnswer ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {NEXT_STEPS[report.status].map((step, index) => (
            <Button
              key={step.status}
              title={step.label}
              size="sm"
              variant={index === 0 ? "primary" : "secondary"}
              style={{ flex: 1 }}
              loading={busy === step.status}
              disabled={busy !== null}
              onPress={() =>
                void run(step.status, "Status not changed", () =>
                  updateReport({ reportId: report._id, status: step.status, expectedStatus: report.status, reviewNote: "" }))
              }
            />
          ))}
        </View>
      ) : null}

      {report.responses.length || canAnswer ? (
        <Section title="Replies">
          {report.responses.map((response) => (
            <View key={response._id} style={{ flexDirection: "row", gap: spacing.md, paddingBottom: spacing.sm }}>
              <Avatar person={response.author} seed={response.authorId} size={36} />
              <View style={{ flex: 1, gap: layout.textGap }}>
                <Txt variant="label" style={{ fontWeight: "600" }}>
                  {displayName(response.author)}
                  <Txt variant="caption" tone="muted">{`  ${shortDate(response.createdAt)}, ${clock.time(response.createdAt)}`}</Txt>
                </Txt>
                <Txt selectable>{response.body}</Txt>
              </View>
            </View>
          ))}
          {canAnswer ? (
            <>
              <TextField
                accessibilityLabel={`Reply to ${person}`}
                placeholder={`Reply to ${person}`}
                multiline
                maxLength={1000}
                value={reply}
                onChangeText={setReply}
                style={{ minHeight: 72 }}
              />
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Txt variant="caption" tone="muted" style={{ flex: 1 }}>They can read replies but can’t answer back.</Txt>
                <Button title="Send reply" size="sm" loading={busy === "reply"} disabled={!reply.trim() || busy !== null} onPress={() => void sendReply()} />
              </View>
            </>
          ) : null}
        </Section>
      ) : null}

      {device ? (
        <Section title="Their device">
          <Txt variant="caption" tone="muted" selectable>
            {device.userAgent}{"\n"}
            {device.screenWidth}×{device.screenHeight} screen · {device.viewportWidth}×{device.viewportHeight} window · {device.pixelRatio}× · {device.displayMode}{"\n"}
            {device.language} · {device.timezone}
          </Txt>
        </Section>
      ) : null}

      <AttachmentViewer
        attachment={openImage ? asAttachment(openImage) : null}
        onClose={() => setOpenImage(null)}
      />
    </>
  );
}

/** Feedback pictures open in the chat's viewer, which only uses the id to tell pictures apart. */
function asAttachment(image: Report["images"][number]): ChatAttachment {
  return {
    _id: image._id as unknown as ChatAttachment["_id"],
    fileName: `feedback-picture.${image.mimeType.split("/")[1] ?? "jpg"}`,
    fileUrl: image.url,
    mimeType: image.mimeType,
    size: image.size,
  };
}
