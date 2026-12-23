import { errorMessage } from "@/lib/errors";
import { REPORTED_CONTENT_LABELS } from "~/apps/shared/labels";
import { isStaff } from "~/apps/shared/roles";
import { displayName } from '~/apps/shared/user-name';
import { useMemo, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { router, type Href } from "expo-router";
import { useMutation, useStreamPaginatedQuery, useQuery, useTransientQuery } from "@/lib/convex-react";
import type { FunctionReturnType } from "convex/server";
import { Flag, Plus, ShieldAlert, Trash2 } from "lucide-react-native";
import { AppDetailHeader, Screen } from "@/components/screen";
import {
  Avatar,
  Button,
  Empty,
  IconButton,
  PressableScale,
  RowGroup,
  Section,
  Sheet,
  SkeletonList,
  TextField,
  Txt,
  useToast,
} from "@/components/ui";
import { useLiveCurrentUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type Report = FunctionReturnType<typeof api.moderation.reports.listPage>["page"][number];
type ReportStatus = Report["status"];

const statuses = [
  { label: "Pending", value: "PENDING" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "Dismissed", value: "DISMISSED" },
] as const;

export function ModerationScreen() {
  const [status, setStatus] = useState<ReportStatus>("PENDING");
  const [selectedId, setSelectedId] = useState<Id<"moderationReports"> | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [updatingId, setUpdatingId] = useState<Id<"moderationReports"> | null>(null);
  const reviewPending = useRef(false);
  const actor = useLiveCurrentUser();
  const { results: reports, status: queueStatus, loadMore } = useStreamPaginatedQuery(
    api.moderation.reports.listPage, { status }, { initialNumItems: 25 },
  );
  const updateReport = useMutation(api.moderation.reports.update);
  const { showToast } = useToast();
  const selectedReport = useTransientQuery(api.moderation.reports.getReport, selectedId ? { reportId: selectedId } : "skip");
  const canReview = isStaff(actor) && selectedReport?.status === "PENDING";
  const hasMore = queueStatus === "CanLoadMore" || queueStatus === "LoadingMore";

  function openReport(report: Report) {
    setSelectedId(report._id);
    setReviewNote(report.reviewNote ?? "");
  }

  function closeReport() {
    if (updatingId) return;
    setSelectedId(null);
    setReviewNote("");
  }

  async function submitReview(nextStatus: Extract<ReportStatus, "RESOLVED" | "DISMISSED">) {
    if (!selectedReport || !canReview || !reviewNote.trim() || reviewPending.current) return;
    reviewPending.current = true;
    setUpdatingId(selectedReport._id);
    try {
      await updateReport({
        reportId: selectedReport._id,
        status: nextStatus,
        expectedStatus: selectedReport.status,
        reviewNote: reviewNote.trim(),
      });
      showToast({
        title: nextStatus === "RESOLVED" ? "Report resolved" : "Report dismissed",
        tone: "success",
      });
      setSelectedId(null);
      setReviewNote("");
    } catch (error) {
      showToast({
        title: "Report not updated",
        body: errorMessage(error),
        tone: "warning",
      });
    } finally {
      reviewPending.current = false;
      setUpdatingId(null);
    }
  }

  function confirmDismiss() {
    if (!reviewNote.trim()) return;
    Alert.alert(
      "Dismiss this report?",
      "It moves to Dismissed with your note.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Dismiss", style: "destructive", onPress: () => void submitReview("DISMISSED") },
      ],
    );
  }

  return (
    <Screen
      header={<AppDetailHeader title="Moderation" menu={{ label: "Choose which reports to see", options: statuses, value: status, onChange: setStatus }} />}
    >

      <Section title="Reports">
        {queueStatus === "LoadingFirstPage" ? (
          <SkeletonList count={4} />
        ) : reports.length === 0 ? (
          <Empty
            icon={Flag}
            title={hasMore ? "No reports on this page" : `No ${status.toLowerCase()} reports`}
            body={hasMore ? "Load more to keep looking." : undefined}
          />
        ) : (
          <ReportList reports={reports} onOpen={openReport} />
        )}
        {hasMore ? (
          <Button
            title="Load more reports"
            variant="secondary"
            loading={queueStatus === "LoadingMore"}
            onPress={() => loadMore(25)}
          />
        ) : null}
      </Section>

      <KeywordRules />

      <Sheet open={selectedId !== null} onClose={closeReport} title={selectedReport ? `Reported ${contentLabel(selectedReport).toLowerCase()}` : "Report"} snapPoints={["72%", "90%"]}>
        {selectedReport ? (
          <>
            <ReportedContent report={selectedReport} onOpen={closeReport} />
            <View style={{ gap: layout.textGap }}>
              <Txt variant="caption" tone="muted">
                {selectedReport.submitter ? displayName(selectedReport.submitter) : "Someone"} reported this {formatDateTime(selectedReport.createdAt)}
                {selectedReport.isEscalated ? " · Escalated" : ""}
              </Txt>
              <Txt>{selectedReport.reason}</Txt>
            </View>

            <View style={{ gap: spacing.xs }}>
              <Txt variant="label">Review note</Txt>
              <TextField
                accessibilityLabel="Review note"
                editable={!updatingId && canReview}
                multiline
                numberOfLines={4}
                placeholder="What you checked and decided"
                value={reviewNote}
                onChangeText={setReviewNote}
                style={{ minHeight: 104 }}
              />
              {canReview && !reviewNote.trim() ? (
                <Txt>Add a note to close the report.</Txt>
              ) : null}
            </View>

            {canReview ? (
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Button
                  title="Resolve"
                  style={{ flex: 1 }}
                  loading={updatingId === selectedReport._id}
                  disabled={!reviewNote.trim()}
                  onPress={() => void submitReview("RESOLVED")}
                />
                <Button
                  title="Dismiss"
                  variant="tertiary"
                  style={{ flex: 1 }}
                  disabled={!reviewNote.trim() || !!updatingId}
                  onPress={confirmDismiss}
                />
              </View>
            ) : selectedReport.reviewedAt ? (
              <Txt variant="caption" tone="muted">
                Reviewed {formatDateTime(selectedReport.reviewedAt)}
              </Txt>
            ) : null}
          </>
        ) : selectedId ? (
          <Txt>{selectedReport === null ? "This report was removed." : "Loading report…"}</Txt>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** The item itself, so a report can be judged without hunting for it. */
function ReportedContent({ report, onOpen }: { report: Report; onOpen: () => void }) {
  const { color } = useTheme();
  const { showToast } = useToast();
  const content = useTransientQuery(api.moderation.reports.getReportedContent, { reportId: report._id });
  const deleteMessage = useMutation(api.clubs.channels.deleteMessage);
  const [deleting, setDeleting] = useState(false);
  if (content === undefined) return <SkeletonList count={1} />;
  if (content === null) return null;

  const author = report.reportedUser ? displayName(report.reportedUser) : null;
  const { href, deletableMessageId } = content;
  const kind = contentLabel(report).toLowerCase();

  async function remove(messageId: Id<"clubChannelMessages">) {
    setDeleting(true);
    try {
      await deleteMessage({ messageId });
      showToast({ title: "Message deleted", tone: "success" });
    } catch (error) {
      showToast({ title: "Message not deleted", body: errorMessage(error), tone: "warning" });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <View style={{ gap: spacing.sm, borderRadius: radii.lg, backgroundColor: color("secondary"), padding: spacing.lg }}>
      {author || content.place ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          {author ? <Avatar person={report.reportedUser} size={36} /> : null}
          <View style={{ flex: 1 }}>
            {author ? <Txt variant="label">{author}</Txt> : null}
            {content.place ? <Txt variant="caption" tone="muted">{content.place}</Txt> : null}
          </View>
        </View>
      ) : null}
      {content.isDeleted ? (
        <Txt>This {kind} was deleted.</Txt>
      ) : content.text ? (
        <Txt selectable>{content.text}</Txt>
      ) : null}
      {content.attachmentNames.map((name, index) => (
        <Txt key={`${index}-${name}`} variant="caption" tone="muted">Attached: {name}</Txt>
      ))}
      {!content.isDeleted && (href || deletableMessageId) ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {href ? (
            <Button
              title={deletableMessageId ? "Open in chat" : `Open ${kind}`}
              size="sm"
              variant="tertiary"
              onPress={() => {
                onOpen();
                router.push(href as Href);
              }}
            />
          ) : null}
          {deletableMessageId ? (
            <Button
              title="Delete message"
              size="sm"
              icon={Trash2}
              variant="destructive"
              loading={deleting}
              onPress={() =>
                Alert.alert("Delete this message?", "It’s removed for everyone in the channel. This can’t be undone.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Delete", style: "destructive", onPress: () => void remove(deletableMessageId) },
                ])
              }
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ReportList({ reports, onOpen }: { reports: Report[]; onOpen: (report: Report) => void }) {
  return (
    <RowGroup inset={spacing.lg}>
      {reports.map((report) => <ReportRow key={report._id} report={report} onPress={() => onOpen(report)} />)}
    </RowGroup>
  );
}

function ReportRow({ report, onPress }: { report: Report; onPress: () => void }) {
  const { color } = useTheme();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Review report: ${report.reason}`}
      onPress={onPress}
      style={{
        minHeight: 60,
        justifyContent: "center",
        gap: layout.textGap,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
        <Txt variant="label" numberOfLines={2} style={{ flex: 1 }}>
          {report.reason}
        </Txt>
        {report.isEscalated ? <ShieldAlert size={16} color={color("destructive")} strokeWidth={1.75} /> : null}
      </View>
      <Txt variant="label" numberOfLines={2} style={{ fontWeight: "400" }}>
        {reportContext(report)}
      </Txt>
    </PressableScale>
  );
}

function KeywordRules() {
  const user = useLiveCurrentUser();
  const canManageRules = isStaff(user);
  const rules = useQuery(api.moderation.keywords.list, canManageRules ? {} : "skip");
  const addRule = useMutation(api.moderation.keywords.add);
  const removeRule = useMutation(api.moderation.keywords.remove);
  const [keyword, setKeyword] = useState("");
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<Id<"moderationKeywordRules"> | null>(null);
  const { showToast } = useToast();
  const normalizedKeyword = useMemo(() => keyword.trim().toLowerCase(), [keyword]);

  if (!canManageRules) return null;

  async function addKeyword() {
    if (!normalizedKeyword || adding) return;
    setAdding(true);
    try {
      await addRule({ keyword: normalizedKeyword });
      setKeyword("");
      showToast({ title: "Word added", tone: "success" });
    } catch (error) {
      showToast({
        title: "Word not added",
        body: errorMessage(error),
        tone: "warning",
      });
    } finally {
      setAdding(false);
    }
  }

  async function removeKeyword(ruleId: Id<"moderationKeywordRules">) {
    if (removingId) return;
    setRemovingId(ruleId);
    try {
      await removeRule({ ruleId });
      showToast({ title: "Word removed", tone: "success" });
    } catch (error) {
      showToast({
        title: "Word not removed",
        body: errorMessage(error),
        tone: "warning",
      });
    } finally {
      setRemovingId(null);
    }
  }

  function confirmRemove(ruleId: Id<"moderationKeywordRules">, value: string) {
    Alert.alert(`Remove “${value}”?`, "New preferred names can use it again.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void removeKeyword(ruleId) },
    ]);
  }

  return (
    <Section title="Blocked words">
      <Txt>
        A preferred name with one of these is hidden and reported here. Chat messages aren’t checked.
      </Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <TextField
          accessibilityLabel="New blocked word"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Word or phrase"
          value={keyword}
          onChangeText={setKeyword}
          onSubmitEditing={() => void addKeyword()}
          style={{ flex: 1 }}
        />
        <Button
          title="Add"
          icon={Plus}
          size="sm"
          loading={adding}
          disabled={!normalizedKeyword}
          onPress={() => void addKeyword()}
        />
      </View>

      {rules === undefined ? (
        <SkeletonList count={2} />
      ) : rules.length === 0 ? (
        <Txt>No blocked words yet.</Txt>
      ) : (
        <RowGroup inset={spacing.lg}>
          {rules.map((rule) => (
            <View key={rule._id} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.xs }}>
              <Txt style={{ flex: 1 }}>{rule.keyword}</Txt>
              <IconButton
                icon={Trash2}
                label={`Remove ${rule.keyword}`}
                variant="ghost"
                disabled={!!removingId && removingId !== rule._id}
                onPress={() => confirmRemove(rule._id, rule.keyword)}
              />
            </View>
          ))}
        </RowGroup>
      )}
    </Section>
  );
}

function contentLabel(report: Report) {
  return REPORTED_CONTENT_LABELS[report.contentType] ?? "Content";
}

/** What was reported, whose it is, and when: "Club message by Morgan Patel · Dec 23, 1:51 AM". */
function reportContext(report: Report) {
  const author = report.reportedUser ? ` by ${displayName(report.reportedUser)}` : "";
  return `${contentLabel(report)}${author} · ${formatDateTime(report.createdAt)}`;
}

function formatDateTime(value: number | undefined) {
  if (!value) return "Unknown time";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
