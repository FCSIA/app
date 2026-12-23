import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { ChevronRight, Megaphone } from "lucide-react-native";
import { Button, ListRow, RowGroup, Txt } from "@/components/ui";
import { ComposeAnnouncementSheet } from "@/features/announcements/compose-sheet";
import { useAnnouncementFeedClock } from "@/features/announcements/use-announcement-feed-clock";
import { useQuery } from "@/lib/convex-react";
import { timeAgo } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

const SHORT_LIST = 3;

type ClubAnnouncementsProps = {
  clubId: Id<"clubs">;
  canPost: boolean;
  /** Sponsors and admins post directly; other leaders wait for approval. */
  needsApproval: boolean;
};

/** A club's announcements, newest first, with the rest one tap away. */
export function ClubAnnouncements({ clubId, canPost, needsApproval }: ClubAnnouncementsProps) {
  const now = useAnnouncementFeedClock(3_600_000);
  const announcements = useQuery(api.announcements.feed.list, { clubId, now });
  const [composing, setComposing] = useState(false);
  const { color } = useTheme();
  const [showAll, setShowAll] = useState(false);

  if (!announcements || (!announcements.length && !canPost)) return null;
  const visible = showAll ? announcements : announcements.slice(0, SHORT_LIST);

  return (
    <View style={{ gap: spacing.md }}>
      <RowGroup
        title="Announcements"
        inset={spacing.lg}
        action={
          canPost ? (
            <Button title={needsApproval ? "Propose" : "Post"} icon={Megaphone} size="sm" variant="secondary" onPress={() => setComposing(true)} />
          ) : null
        }
      >
        {visible.length ? (
          visible.map((item) => (
            <ListRow
              key={item._id}
              title={item.title}
              titleLines={2}
              value={timeAgo(item.createdAt)}
              trailing={
                <>
                  {item.isRead ? null : <View accessible accessibilityLabel="New" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color("primary") }} />}
                  <ChevronRight size={17} color={color("mutedForeground")} strokeWidth={1.75} />
                </>
              }
              onPress={() => router.push(`/announcements/${item._id}`)}
            />
          ))
        ) : (
          <Txt style={{ padding: spacing.lg }}>No announcements yet</Txt>
        )}
      </RowGroup>
      {announcements.length > SHORT_LIST ? (
        <Button title={showAll ? "Show fewer" : `Show all ${announcements.length}`} size="sm" variant="ghost" onPress={() => setShowAll((current) => !current)} />
      ) : null}
      <ComposeAnnouncementSheet open={composing} onClose={() => setComposing(false)} clubId={clubId} needsApproval={needsApproval} />
    </View>
  );
}
