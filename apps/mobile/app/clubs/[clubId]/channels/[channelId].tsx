import { Redirect, useLocalSearchParams, type Href } from "expo-router";
import { ClubChatScreen } from "@/features/chat/club-chat-screen";

export default function ChannelRoute() {
  const { clubId, channelId, message, board } = useLocalSearchParams<{
    clubId: string;
    channelId: string;
    message?: string;
    board?: string;
  }>();
  // Links to one message or whiteboard, such as from a report, open exactly
  // that instead of the end of the chat.
  const target = message ? `threads/${message}` : board ? `whiteboards/${board}` : null;
  if (target) return <Redirect href={`/clubs/${clubId}/channels/${channelId}/${target}` as Href} />;
  return <ClubChatScreen clubId={clubId} channelId={channelId} />;
}
