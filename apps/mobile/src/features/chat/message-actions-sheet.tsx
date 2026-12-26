import { View } from "react-native";
import * as Clipboard from "expo-clipboard";
import {
  Ban,
  Copy,
  Flag,
  Link2,
  MessageCircle,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react-native";
import { Avatar, ListRow, PressableScale, RowGroup, Sheet, Txt, useToast } from "@/components/ui";
import { CHAT_REACTIONS } from "~/apps/shared/chat/protocol";
import { messageGifUrls } from "~/apps/shared/chat/gifs";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { useClock } from "@/lib/clock";
import { hasPendingAction, pendingKey } from "./pending-actions";
import {
  normalizeReactionSummaries,
} from "./quick-reactions";
import {
  chatAuthorName,
  type ChatMessage,
  type QuickReaction,
} from "./types";

type MessageActionsSheetProps = {
  message: ChatMessage | null;
  currentUserId?: string;
  canPost?: boolean;
  canPinMessages: boolean;
  canModerateMessages: boolean;
  pendingActions: ReadonlySet<string>;
  onClose: () => void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onReport: (message: ChatMessage) => void;
  onBlock: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onTogglePin: (message: ChatMessage) => void;
  onToggleReaction: (message: ChatMessage, reaction: QuickReaction) => void;
};

export function MessageActionsSheet({
  message,
  currentUserId,
  canPost,
  canPinMessages,
  canModerateMessages,
  pendingActions,
  onClose,
  onReply,
  onEdit,
  onReport,
  onBlock,
  onDelete,
  onTogglePin,
  onToggleReaction,
}: MessageActionsSheetProps) {
  const clock = useClock();
  const { color } = useTheme();
  const { showToast } = useToast();
  const mine = !!message && message.authorId === currentUserId;
  const gifUrls = message ? messageGifUrls(message) : [];
  const copy = (text: string, what: string) => {
    void Clipboard.setStringAsync(text).then(
      () => {
        onClose();
        showToast({ title: `${what} copied`, tone: "success" });
      },
      () => showToast({ title: `${what} not copied`, tone: "warning" }),
    );
  };
  const canPinMessage = mine || canPinMessages;
  const canDeleteMessage = mine || canModerateMessages;
  const disabled =
    !!message && hasPendingAction(pendingActions, message._id);
  const reactions = normalizeReactionSummaries(message?.reactions ?? []);

  return (
    <Sheet
      open={!!message}
      onClose={onClose}
      title="Message"
      scrollable
    >
      {message ? (
        <>
          <View
            style={{
              minHeight: 52,
              flexDirection: "row",
              alignItems: "flex-start",
              gap: spacing.sm,
            }}
          >
            <Avatar
              person={message.author}
              name={chatAuthorName(message)}
              size={36}
            />
            <View style={{ minWidth: 0, flex: 1, gap: 2 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "baseline",
                  gap: spacing.xs,
                }}
              >
                <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {chatAuthorName(message)}
                </Txt>
                <Txt variant="caption" tone="muted">
                  {clock.time(message.createdAt)}
                </Txt>
              </View>
              <Txt variant="body" numberOfLines={3}>
                {message.body ||
                  (message.attachments?.length
                    ? `${message.attachments.length} ${message.attachments.length === 1 ? "attachment" : "attachments"}`
                    : "Message")}
              </Txt>
            </View>
          </View>

          <View accessibilityLabel="Choose a reaction" style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {CHAT_REACTIONS.map(({ token, name, glyph }) => {
              const reaction = reactions.find((entry) => entry.emoji === token);
              const selected = !!reaction?.reactedByCurrentUser;
              const pending = disabled || pendingActions.has(pendingKey.reaction(message._id, token));
              return (
                <PressableScale
                  key={token}
                  accessibilityLabel={`${selected ? "Remove" : "Add"} ${name.toLowerCase()} reaction${reaction?.count ? `, ${reaction.count}` : ""}`}
                  accessibilityState={{ selected, disabled: pending }}
                  disabled={pending}
                  onPress={() => {
                    onClose();
                    onToggleReaction(message, token);
                  }}
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: radii.pill,
                    borderWidth: selected ? 2 : 0,
                    borderColor: color("primary"),
                    backgroundColor: color("secondary"),
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Txt maxFontSizeMultiplier={1} style={{ fontSize: 23, lineHeight: 28 }}>{glyph}</Txt>
                </PressableScale>
              );
            })}
          </View>

          <View pointerEvents={disabled ? "none" : "auto"} style={{ opacity: disabled ? 0.55 : 1 }}>
            <RowGroup>
              {canPost === true ? <ListRow icon={MessageCircle} title="Reply" trailing={null} onPress={() => onReply(message)} /> : null}
              {message.body ? <ListRow icon={Copy} title="Copy text" trailing={null} onPress={() => copy(message.body!, "Message")} /> : null}
              {gifUrls.map((url, index) => (
                <ListRow
                  key={url}
                  icon={Link2}
                  title={gifUrls.length === 1 ? "Copy GIF link" : `Copy GIF ${index + 1} link`}
                  trailing={null}
                  onPress={() => copy(url, "GIF link")}
                />
              ))}
              {mine ? <ListRow icon={Pencil} title="Edit" trailing={null} onPress={() => onEdit(message)} /> : null}
              {canPinMessage ? (
                <ListRow
                  icon={message.isPinned ? PinOff : Pin}
                  title={message.isPinned ? "Unpin" : "Pin"}
                  trailing={null}
                  onPress={() => onTogglePin(message)}
                />
              ) : null}
              {!mine ? <ListRow icon={Flag} title="Report" trailing={null} onPress={() => onReport(message)} /> : null}
              {!mine && message.author ? (
                <ListRow icon={Ban} title={`Block ${chatAuthorName(message)}`} trailing={null} onPress={() => onBlock(message)} />
              ) : null}
              {canDeleteMessage ? (
                <ListRow icon={Trash2} title="Delete" destructive trailing={null} onPress={() => onDelete(message)} />
              ) : null}
            </RowGroup>
          </View>
        </>
      ) : null}
    </Sheet>
  );
}
