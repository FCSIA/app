import { Alert } from "react-native";
import { useToast } from "@/components/ui";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { success } from "@/lib/haptics";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { markAnnouncement } from "./optimistic";

type AnnouncementId = Id<"announcements">;

/** What a person can do to an announcement, shared by the feed card and the detail screen. */
export function useAnnouncementActions() {
  const markRead = useMutation(api.announcements.engagement.markRead).withOptimisticUpdate((store, { announcementId }) =>
    markAnnouncement(store, announcementId, { isRead: true }),
  );
  const markUnread = useMutation(api.announcements.engagement.markUnread).withOptimisticUpdate((store, { announcementId }) =>
    markAnnouncement(store, announcementId, { isRead: false }),
  );
  const bookmark = useMutation(api.announcements.engagement.bookmark).withOptimisticUpdate((store, { announcementId }) =>
    markAnnouncement(store, announcementId, { isBookmarked: true }),
  );
  const unbookmark = useMutation(api.announcements.engagement.unbookmark).withOptimisticUpdate((store, { announcementId }) =>
    markAnnouncement(store, announcementId, { isBookmarked: false }),
  );
  const pin = useMutation(api.announcements.engagement.pin).withOptimisticUpdate((store, { announcementId }) =>
    markAnnouncement(store, announcementId, { isPinned: true }),
  );
  const unpin = useMutation(api.announcements.engagement.unpin).withOptimisticUpdate((store, { announcementId }) =>
    markAnnouncement(store, announcementId, { isPinned: false }),
  );
  const archiveMutation = useMutation(api.announcements.engagement.archive);
  const approveMutation = useMutation(api.announcements.feed.approve);
  const rejectMutation = useMutation(api.announcements.feed.reject);
  const { showToast } = useToast();

  /** Runs a change, then says how it went. Returns whether it worked. */
  async function run(change: () => Promise<unknown>, done: string | null, failed: string) {
    try {
      await change();
      void success();
      if (done) showToast({ title: done, tone: "success" });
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
      // The bookmark fills or empties on tap, which already says what happened.
      null,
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
