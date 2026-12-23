import { View } from "react-native";
import { format } from "date-fns";
import { Avatar, PressableScale, Txt } from "@/components/ui";
import { spacing } from "@/lib/tokens";
import { useClock } from "@/lib/clock";
import { chatAuthorName, type ChatMessage } from "./types";

/** A message in a list outside the chat: who, when and the first lines. Opens its conversation. */
export function MessagePreview({ message, onPress }: { message: ChatMessage; onPress: () => void }) {
  const clock = useClock();
  const author = chatAuthorName(message);
  const body = message.body.trim() || message.attachments[0]?.fileName || "Attachment";
  return (
    <PressableScale
      accessibilityLabel={`Open message from ${author}: ${body}`}
      haptic={false}
      onPress={onPress}
      style={{ minHeight: 48, flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}
    >
      <Avatar person={message.author} name={author} size={32} />
      <View style={{ minWidth: 0, flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs }}>
          <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {author}
          </Txt>
          <Txt variant="caption" tone="muted">
            {format(new Date(message.createdAt), `MMM d · ${clock.pattern}`)}
          </Txt>
        </View>
        <Txt numberOfLines={3}>{body}</Txt>
      </View>
    </PressableScale>
  );
}
