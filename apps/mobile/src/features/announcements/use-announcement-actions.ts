import { Alert } from "react-native";
import { useToast } from "@/components/ui";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { success } from "@/lib/haptics";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type AnnouncementId = Id<"announcements">;

/** What a person can do to an announcement, shared by the feed card and the detail screen. */
export function useAnnouncementActions() {
  const markRead = useMutation(api.announcements.engagement.markRead);
  const markUnread = useMutation(api.announcements.engagement.markUnread);
  const bookmark = useMutation(api.announcements.engagement.bookmark);
  const unbookmark = useMutation(api.announcements.engagement.unbookmark);
  const pin = useMutation(api.announcements.engagement.pin);
  const unpin = useMutation(api.announcements.engagement.unpin);
  const archiveMutation = useMutation(api.announcements.engagement.archive);
  const approveMutation = useMutation(api.announcements.feed.approve);
  const rejectMutation = useMutation(api.announcements.feed.reject);
  const { showToast } = useToast();

  /** Runs a change, then says how it went. Returns whether it worked. */
  async function run(change: () => Promise<unknown>, done: string, failed: string) {
    try {
      await change();
      await success();
      showToast({ title: done, tone: "success" });
      return true;
    } catch (error) {
      showToast({ title: failed, body: errorMessage(error), tone: "warning" });
      return false;
    }
  }

  const toggleRead = (announcementId: AnnouncementId, isRead: boolean) =>
    run(
      () => (isRead ? markUnread({ announcementId }) : markRead({ announcementId })),
      isRead ? "Marked unread" : "Marked read",
      "Read status didn’t change",
    );

  const toggleBookmark = (announcementId: AnnouncementId, isBookmarked: boolean) =>
    run(
      () => (isBookmarked ? unbookmark({ announcementId }) : bookmark({ announcementId })),
      isBookmarked ? "Removed from saved" : "Saved",
      "Saved status didn’t change",
    );

  const togglePin = (announcementId: AnnouncementId, isPinned: boolean) =>
    run(
      () => (isPinned ? unpin({ announcementId }) : pin({ announcementId })),
      isPinned ? "Unpinned" : "Pinned to the top for you",
      "Pin didn’t change",
    );

  const approve = (announcementId: AnnouncementId) =>
    run(() => approveMutation({ announcementId }), "Announcement approved", "Announcement not approved");

  const reject = (announcementId: AnnouncementId, note: string) =>
    run(
      () => rejectMutation({ announcementId, note: note.trim() || undefined }),
      "Announcement declined",
      "Announcement not declined",
    );

  function confirmArchive(announcementId: AnnouncementId, onArchived?: () => void) {
    Alert.alert("Archive this announcement?", "It leaves everyone’s feed and moves to past announcements.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Archive",
        style: "destructive",
        onPress: () => {
          void run(() => archiveMutation({ announcementId }), "Announcement archived", "Announcement not archived").then((archived) => {
            if (archived) onArchived?.();
          });
        },
      },
    ]);
  }

  return { markRead, toggleRead, toggleBookmark, togglePin, approve, reject, confirmArchive };
}
