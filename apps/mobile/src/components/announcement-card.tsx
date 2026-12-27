import { displayName } from '~/apps/shared/user-name';
import { View } from "react-native";
import { router } from "expo-router";
import { Bookmark, MessageCircle, Pin } from "lucide-react-native";
import { Avatar, ClubAvatar, PressableScale, Txt } from "@/components/ui";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import { announcementAudience } from "@/features/announcements/model";
import { AnnouncementIconAction } from "@/features/announcements/ui";
import { useAnnouncementActions } from "@/features/announcements/use-announcement-actions";
import { timeAgo } from "@/lib/format";
import { layout, radii, spacing } from "@/lib/tokens";
import { useTheme } from "@/lib/theme";

const PICTURE = 40;
/** Kept clear on the first line for the save button in the corner. */
const SAVE_ROOM = 32;

/** A post: who it is from and when, then what it says. */
export function AnnouncementCard({ announcement }: { announcement: any }) {
  const { color, cardBorder, cardShadow } = useTheme();
  const { toggleBookmark } = useAnnouncementActions();
  const audience = announcementAudience(announcement);
  const from = announcement.club?.name ?? (displayName(announcement.author) || "Innovation Academy");
  // Everyone sees a school post, so only a smaller audience is worth naming.
  const details = [announcement.club || audience === "School" ? null : audience, timeAgo(announcement.createdAt)].filter(Boolean).join(" · ");
  const comments = announcement.allowComments ? announcement.commentCount : 0;

  return (
    <View
      style={{
        borderRadius: radii.lg,
        borderWidth: cardBorder,
        boxShadow: cardShadow,
        borderColor: color("border"),
        backgroundColor: color("card"),
        paddingHorizontal: layout.cardPadding,
        paddingVertical: layout.cardPadding,
      }}
    >
      <PressableScale
        accessibilityRole="link"
        accessibilityLabel={`${announcement.isRead ? "" : "Unread: "}${announcement.title}, from ${from}, ${details}`}
        onPress={() => router.push(`/announcements/${announcement._id}`)}
        style={{ flexDirection: "row", gap: spacing.md }}
      >
        {announcement.club
          ? <ClubAvatar id={announcement.club._id} uri={announcement.club.logoUrl} name={announcement.club.name} size={PICTURE} />
          : <Avatar person={announcement.author} size={PICTURE} />}
        <View style={{ flex: 1, minWidth: 0, gap: layout.textGap }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: SAVE_ROOM }}>
            <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{from}</Txt>
            {announcement.club ? null : <DeveloperBadge user={announcement.author} size={12} />}
            <Txt variant="label" tone="muted" numberOfLines={1} style={{ fontWeight: "400" }}>{details}</Txt>
            <View style={{ flex: 1 }} />
            {announcement.isPinned ? (
              <View accessible accessibilityLabel="Pinned announcement">
                <Pin size={14} color={color("mutedForeground")} strokeWidth={1.75} />
              </View>
            ) : null}
            {announcement.isRead ? null : <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: color("primary") }} />}
          </View>
          <Txt variant="section" numberOfLines={2}>{announcement.title}</Txt>
          <Txt prose numberOfLines={3}>{announcement.body}</Txt>
          {comments ? (
            <View accessible accessibilityLabel={comments === 1 ? "1 comment" : `${comments} comments`} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: spacing.xs }}>
              <MessageCircle size={16} color={color("mutedForeground")} strokeWidth={1.75} />
              <Txt variant="caption" tone="muted">{comments}</Txt>
            </View>
          ) : null}
        </View>
      </PressableScale>

      <View style={{ position: "absolute", top: layout.cardPadding - 10, right: layout.cardPadding - 10 }}>
        <AnnouncementIconAction
          icon={Bookmark}
          filled={announcement.isBookmarked}
          label={announcement.isBookmarked ? "Unsave announcement" : "Save announcement"}
          selected={announcement.isBookmarked}
          accentWhenSelected
          onPress={() => void toggleBookmark(announcement._id, announcement.isBookmarked)}
        />
      </View>
    </View>
  );
}
