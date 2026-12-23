import { displayName } from '~/apps/shared/user-name';
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { usePaginatedQuery, useQuery } from "@/lib/convex-react";
import { FileText, FolderOpen, ImageIcon } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import {
  Button,
  Empty,
  PressableScale,
  Txt,
} from "@/components/ui";
import { AttachmentViewer } from "@/features/chat/attachment-viewer";
import { formatAttachmentSize, isImageAttachment } from "~/apps/shared/chat/attachments";
import type { ChatAttachment } from "@/features/chat/types";
import { MembersOnly } from "@/features/clubs/members-only";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

export default function ClubSharedScreen() {
  const { clubId, channelId: initialChannelId } = useLocalSearchParams<{
    clubId: string;
    channelId?: string;
  }>();
  const club = useQuery(
    api.clubs.detail.get,
    clubId ? { clubId: clubId as Id<"clubs"> } : "skip",
  );
  const [channelId, setChannelId] = useState<string | null>(
    initialChannelId ?? null,
  );
  const [query, setQuery] = useState("");
  const selectedChannelId = club?.channels.some(
    (channel: any) => channel._id === channelId,
  )
    ? channelId
    : (club?.channels[0]?._id ?? null);
  const { results, status, loadMore } = usePaginatedQuery(
    api.clubs.shared.listChannelAttachments,
    clubId && selectedChannelId
      ? {
          clubId: clubId as Id<"clubs">,
          channelId: selectedChannelId as Id<"clubChannels">,
        }
      : "skip",
    { initialNumItems: 30 },
  );
  const [selectedAttachment, setSelectedAttachment] = useState<ChatAttachment | null>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleAttachments = useMemo(
    () =>
      results.filter((item) => {
        if (!normalizedQuery) return true;
        const authorName = item.author
          ? displayName(item.author)
          : "";
        return `${item.fileName} ${item.messagePreview} ${authorName}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      }),
    [normalizedQuery, results],
  );

  return (
    <Screen
      header={
        <AppDetailHeader
          title="Files"
          menu={club?.viewer.canAccessWorkspace && club.channels.length ? {
            label: "Choose a channel",
            value: selectedChannelId,
            onChange: setChannelId,
            options: club.channels.map((channel) => ({ value: channel._id, label: `#${channel.name}` })),
          } : undefined}
          search={results.length ? { value: query, onChange: setQuery, placeholder: "Search files" } : undefined}
        />
      }
      keyboardShouldPersistTaps="handled"
    >
      <DataBoundary data={club} missing="club">
        {(data) => !data.viewer.canAccessWorkspace ? <MembersOnly clubId={clubId} what="files" /> : (
          <View style={{ width: "100%", maxWidth: 720, alignSelf: "center", gap: spacing.lg }}>
            {!data.channels.length ? (
              <Empty
                title="No channels yet"
                phoenix
              />
            ) : status === "LoadingFirstPage" ? (
              <Txt>Loading files…</Txt>
            ) : visibleAttachments.length ? (
              <View>
                {visibleAttachments.map((item, index) => (
                  <SharedAttachmentRow
                    key={item._id}
                    attachment={item}
                    showDivider={index < visibleAttachments.length - 1}
                    onPress={() => setSelectedAttachment(item)}
                  />
                ))}
              </View>
            ) : (
              <Empty
                title={normalizedQuery ? "No shared content matches" : "Nothing shared here yet"}
                icon={FolderOpen}
                phoenix={!normalizedQuery}
              />
            )}

            {status === "CanLoadMore" || status === "LoadingMore" ? (
              <Button
                title={results.length ? "Load older" : "Check older messages"}
                variant="ghost"
                loading={status === "LoadingMore"}
                onPress={() => loadMore(30)}
              />
            ) : null}
          </View>
        )}
      </DataBoundary>
      <AttachmentViewer attachment={selectedAttachment} onClose={() => setSelectedAttachment(null)} />
    </Screen>
  );
}

function SharedAttachmentRow({
  attachment,
  showDivider,
  onPress,
}: {
  attachment: ChatAttachment & {
    author?: { firstName?: string | null; lastName?: string | null; preferredName?: string | null } | null;
    createdAt: string;
    messagePreview: string;
  };
  showDivider: boolean;
  onPress: () => void;
}) {
  const { color } = useTheme();
  const image = isImageAttachment(attachment);
  const authorName = attachment.author
    ? displayName(attachment.author)
    : "Member";
  const details = [authorName, formatAttachmentSize(attachment.size), formatSharedDate(attachment.createdAt)]
    .filter(Boolean)
    .join(" · ");

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Open ${attachment.fileName}`}
      onPress={onPress}
      style={{ minHeight: 56 }}
    >
      <View
        style={{
          minHeight: 56,
          paddingVertical: spacing.md,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          borderBottomWidth: showDivider ? 1 : 0,
          borderBottomColor: color("border"),
        }}
      >
        <View
          style={{
            width: 48,
            height: 48,
            overflow: "hidden",
            borderRadius: radii.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: color("secondary"),
          }}
        >
          {image ? (
            <Image
              source={{ uri: attachment.fileUrl }}
              alt=""
              contentFit="cover"
              cachePolicy="memory-disk"
              style={{ width: "100%", height: "100%" }}
            />
          ) : (
            <FileText size={21} color={color("mutedForeground")} strokeWidth={1.75} />
          )}
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Txt numberOfLines={1} style={{ fontWeight: "500" }}>{attachment.fileName}</Txt>
          <Txt variant="caption" tone="muted" numberOfLines={1}>{details}</Txt>
        </View>
        {image ? (
          <ImageIcon size={18} color={color("mutedForeground")} strokeWidth={1.75} />
        ) : null}
      </View>
    </PressableScale>
  );
}

function formatSharedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
