import { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Archive,
  Bookmark,
  Ellipsis,
  Flag,
  Mail,
  Pin,
  PinOff,
  SendHorizontal,
  Trash2,
} from "lucide-react-native";
import type { FunctionReturnType } from "convex/server";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import { Avatar, Badge, Button, Card, IconButton, ListRow, PressableScale, RowGroup, Sheet, TextField, Txt, useToast } from "@/components/ui";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import { AnnouncementMedia } from "@/features/announcements/announcement-media";
import { announcementAudience } from "@/features/announcements/model";
import { AnnouncementIconAction } from "@/features/announcements/ui";
import { hideComment, showNewComment } from "@/features/announcements/optimistic";
import { useAnnouncementActions } from "@/features/announcements/use-announcement-actions";
import { useAnnouncementFeedClock } from "@/features/announcements/use-announcement-feed-clock";
import { RichMessageBody } from "@/features/chat/rich-message-body";
import { ReportForm } from "@/features/moderation/report-form";
import { useCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { shortDate, timeAgo } from "@/lib/format";
import { success } from "@/lib/haptics";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { sentenceCaseEnum } from "~/apps/shared/labels";
import {
  MAX_ANNOUNCEMENT_COMMENT_CHARACTERS,
  MAX_ANNOUNCEMENT_REJECTION_NOTE_CHARACTERS,
} from "~/apps/shared/limits";
import { isAdmin, isStaff } from "~/apps/shared/roles";
import { displayName } from "~/apps/shared/user-name";

type Detail = NonNullable<FunctionReturnType<typeof api.announcements.feed.get>>;

export default function AnnouncementDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const announcementId = id as Id<"announcements">;
  const now = useAnnouncementFeedClock(3_600_000);
  const detail = useQuery(api.announcements.feed.get, id ? { announcementId, now } : "skip");
  const { markRead } = useAnnouncementActions();
  const isRead = detail?.announcement.isRead;

  // Opening it counts as reading it, once, so "Mark as unread" sticks.
  const openedId = useRef<string | null>(null);
  useEffect(() => {
    if (isRead === undefined || openedId.current === id) return;
    openedId.current = id;
    if (!isRead) markRead({ announcementId }).catch(() => {});
  }, [id, announcementId, isRead, markRead]);

  return (
    <Screen
      keyboardShouldPersistTaps="handled"
      navigation={<AppDetailHeader title="Announcement" action={detail ? <AnnouncementActions announcement={detail.announcement} /> : undefined} />}
    >
      <DataBoundary data={detail} missing="announcement">
        {(data) => (
          <View style={{ gap: spacing.xl }}>
            <AnnouncementBody announcement={data.announcement} now={now} />
            {data.announcement.status === "PENDING_APPROVAL" ? <ReviewCard announcement={data.announcement} /> : null}
            {data.announcement.allowComments ? <Comments announcementId={announcementId} comments={data.comments} /> : null}
          </View>
        )}
      </DataBoundary>
    </Screen>
  );
}

/** Save is one tap; everything used less often is in the menu. */
function AnnouncementActions({ announcement }: { announcement: Detail["announcement"] }) {
  const user = useCurrentUser();
  const { color } = useTheme();
  const { toggleRead, toggleBookmark, togglePin, confirmArchive } = useAnnouncementActions();
  const [sheet, setSheet] = useState<"menu" | "report" | null>(null);
  const isActive = announcement.status === "ACTIVE";
  const isMine = announcement.authorId === user?._id;
  const close = () => setSheet(null);
  const choose = (action: () => void) => () => {
    close();
    action();
  };

  if (!isActive && isMine) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {isActive ? (
        <PressableScale
          accessibilityLabel={announcement.isBookmarked ? "Unsave announcement" : "Save announcement"}
          accessibilityState={{ selected: announcement.isBookmarked }}
          onPress={() => void toggleBookmark(announcement._id, announcement.isBookmarked)}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Bookmark
            size={22}
            color={color(announcement.isBookmarked ? "primary" : "foreground")}
            fill={announcement.isBookmarked ? color("primary") : "none"}
          />
        </PressableScale>
      ) : null}
      <IconButton icon={Ellipsis} label="More" variant="ghost" onPress={() => setSheet("menu")} />
      <Sheet open={sheet !== null} onClose={close} title={sheet === "report" ? "Report this announcement" : "Announcement"}>
        {sheet === "report" ? (
          <ReportForm contentType="ANNOUNCEMENT" contentId={announcement._id} reportedUserId={announcement.authorId} onSent={close} />
        ) : (
          <RowGroup>
            {isActive ? (
              <ListRow
                icon={announcement.isPinned ? PinOff : Pin}
                title={announcement.isPinned ? "Unpin" : "Pin to the top for me"}
                trailing={null}
                onPress={choose(() => void togglePin(announcement._id, announcement.isPinned))}
              />
            ) : null}
            {isActive && announcement.isRead ? (
              <ListRow icon={Mail} title="Mark as unread" trailing={null} onPress={choose(() => void toggleRead(announcement._id, true))} />
            ) : null}
            {isMine ? null : <ListRow icon={Flag} title="Report" trailing={null} onPress={() => setSheet("report")} />}
            {isActive && (isMine || isAdmin(user)) ? (
              <ListRow
                icon={Archive}
                title="Archive"
                destructive
                trailing={null}
                onPress={choose(() => confirmArchive(announcement._id, () => router.back()))}
              />
            ) : null}
          </RowGroup>
        )}
      </Sheet>
    </View>
  );
}

function AnnouncementBody({ announcement, now }: { announcement: Detail["announcement"]; now: number }) {
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar person={announcement.author} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Txt numberOfLines={1} style={{ flexShrink: 1, fontWeight: "600" }}>{displayName(announcement.author) || "Innovation Academy"}</Txt>
            <DeveloperBadge user={announcement.author} size={12} />
          </View>
          <Txt variant="label" tone="muted" style={{ fontWeight: "400" }}>
            {[
              announcementAudience(announcement),
              timeAgo(announcement.createdAt),
              announcement.expiresAt ? `${announcement.expiresAt <= now ? "Ended" : "Until"} ${shortDate(announcement.expiresAt)}` : null,
            ].filter(Boolean).join(" · ")}
          </Txt>
        </View>
        {announcement.isPromoted ? <Badge label="Important" color="amber" /> : null}
        {announcement.status === "ACTIVE" ? null : <Badge label={sentenceCaseEnum(announcement.status)} color="gray" />}
      </View>
      <Txt variant="display" accessibilityRole="header">{announcement.title}</Txt>

      <RichMessageBody body={announcement.body} bodyMarkdown={announcement.bodyMarkdown} />
      <AnnouncementMedia images={announcement.images} embedUrls={announcement.embedUrls} />
      {announcement.status === "REJECTED" && announcement.rejectionNote ? (
        <Card>
          <Txt variant="label">What the reviewer said</Txt>
          <Txt>{announcement.rejectionNote}</Txt>
        </Card>
      ) : null}
    </View>
  );
}

/** Approve and decline, for staff and the club's sponsors. Others see that it is waiting. */
function ReviewCard({ announcement }: { announcement: Detail["announcement"] }) {
  const user = useCurrentUser();
  const waiting = useQuery(api.dashboard.needsYou.list, {});
  const { approve, reject } = useAnnouncementActions();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState<"approve" | "reject" | null>(null);
  const canReview = isStaff(user) || !!waiting?.items.some((item) => item.id === `announcement:${announcement._id}`);

  if (!canReview) return <Txt>Waiting for a sponsor to approve this.</Txt>;

  async function decide(decision: "approve" | "reject") {
    setSaving(decision);
    await (decision === "approve" ? approve(announcement._id) : reject(announcement._id, note));
    setSaving(null);
  }

  return (
    <Card style={{ gap: spacing.sm }}>
      <Txt variant="section">Waiting for approval</Txt>
      {declining ? (
        <TextField
          accessibilityLabel="Reason"
          placeholder="What should change? (optional)"
          maxLength={MAX_ANNOUNCEMENT_REJECTION_NOTE_CHARACTERS}
          value={note}
          onChangeText={setNote}
          multiline
          style={{ minHeight: 72 }}
        />
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {declining ? (
          <>
            <Button title="Decline" size="sm" style={{ flex: 1 }} loading={saving === "reject"} onPress={() => void decide("reject")} />
            <Button title="Back" size="sm" variant="ghost" style={{ flex: 1 }} disabled={saving !== null} onPress={() => setDeclining(false)} />
          </>
        ) : (
          <>
            <Button title="Approve" size="sm" style={{ flex: 1 }} loading={saving === "approve"} onPress={() => void decide("approve")} />
            <Button title="Decline" size="sm" variant="tertiary" style={{ flex: 1 }} disabled={saving !== null} onPress={() => setDeclining(true)} />
          </>
        )}
      </View>
    </Card>
  );
}

function Comments({ announcementId, comments }: { announcementId: Id<"announcements">; comments: Detail["comments"] }) {
  const user = useCurrentUser();
  const addComment = useMutation(api.announcements.comments.add).withOptimisticUpdate((store, args) => {
    if (user) showNewComment(store, { ...args, author: user });
  });
  const removeComment = useMutation(api.announcements.comments.remove).withOptimisticUpdate((store, { commentId }) =>
    hideComment(store, commentId),
  );
  const { showToast } = useToast();
  const [comment, setComment] = useState("");
  const [posting, setPosting] = useState(false);

  async function submit() {
    const body = comment.trim();
    if (!body || posting) return;
    setPosting(true);
    setComment("");
    try {
      await addComment({ announcementId, body });
      void success();
    } catch (error) {
      // Give the words back unless something new has been typed since.
      setComment((current) => current || body);
      showToast({ title: "Comment wasn’t posted", body: errorMessage(error), tone: "warning" });
    } finally {
      setPosting(false);
    }
  }

  function confirmDelete(commentId: Id<"comments">) {
    Alert.alert("Delete this comment?", "This can’t be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          removeComment({ commentId }).catch((error: unknown) =>
            showToast({ title: "Comment wasn’t deleted", body: errorMessage(error), tone: "warning" }),
          );
        },
      },
    ]);
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.sm }}>
        <Txt variant="section">Comments</Txt>
        {comments.length ? <Txt variant="caption" tone="muted">{comments.length}</Txt> : null}
      </View>
      {comments.length ? (
        comments.map((row) => {
          const author = displayName(row.author) || "Community member";
          return (
            <View key={row._id} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
              <Avatar person={row.author} name={author} size={32} />
              <View style={{ flex: 1, gap: spacing.xs }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.sm }}>
                  <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{author}</Txt>
                  <DeveloperBadge user={row.author} size={12} />
                  <Txt variant="caption" tone="muted">{timeAgo(row.createdAt)}</Txt>
                </View>
                <Txt prose>{row.body}</Txt>
              </View>
              {row.authorId === user?._id || isAdmin(user) ? (
                <IconButton icon={Trash2} label={`Delete comment by ${author}`} size="xs" variant="ghost" onPress={() => confirmDelete(row._id)} />
              ) : null}
            </View>
          );
        })
      ) : (
        <Txt>No comments yet.</Txt>
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        <TextField
          accessibilityLabel="Write a comment"
          placeholder="Write a comment…"
          maxLength={MAX_ANNOUNCEMENT_COMMENT_CHARACTERS}
          value={comment}
          onChangeText={setComment}
          multiline
          style={{ flex: 1, maxHeight: 128 }}
        />
        <AnnouncementIconAction icon={SendHorizontal} label="Post comment" disabled={!comment.trim() || posting} tone="primary" onPress={() => void submit()} />
      </View>
    </View>
  );
}
