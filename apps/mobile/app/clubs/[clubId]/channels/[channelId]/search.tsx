import { useDeferredValue, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@/lib/convex-react";
import { Search } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Empty, TextField } from "@/components/ui";
import { MessagePreview } from "@/features/chat/message-preview";
import type { ChatMessage } from "@/features/chat/types";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

export default function ChannelSearchScreen() {
  const { clubId, channelId } = useLocalSearchParams<{
    clubId: string;
    channelId: string;
  }>();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());
  const context = useQuery(
    api.clubs.channels.getConversationContext,
    clubId && channelId
      ? {
          clubId: clubId as Id<"clubs">,
          channelId: channelId as Id<"clubChannels">,
        }
      : "skip",
  );
  const results = useQuery(
    api.clubs.channels.searchMessages,
    clubId && channelId && deferredQuery.length >= 2
      ? {
          clubId: clubId as Id<"clubs">,
          channelId: channelId as Id<"clubChannels">,
          search: deferredQuery,
        }
      : "skip",
  ) as ChatMessage[] | undefined;

  return (
    <Screen
      title="Search channel"
      subtitle={context?.channel.name ? `#${context.channel.name}` : undefined}
      keyboardShouldPersistTaps="handled"
    >
      <ChannelSearchField value={query} onChange={setQuery} />

      {deferredQuery.length < 2 ? (
        <Empty
          icon={Search}
          title="Find a message"
          body="Search for words or phrases used in this channel."
        />
      ) : (
        <DataBoundary data={results} emptyTitle="No messages found">
          {(messages) => (
            <View style={{ gap: spacing.xl }}>
              {messages.map((message) => (
                <MessagePreview
                  key={message._id}
                  message={message}
                  onPress={() =>
                    router.push(
                      `/clubs/${clubId}/channels/${channelId}/threads/${message.threadRootId ?? message._id}`,
                    )
                  }
                />
              ))}
            </View>
          )}
        </DataBoundary>
      )}
    </Screen>
  );
}

function ChannelSearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { color } = useTheme();
  return (
    <View
      style={{
        minHeight: 48,
        borderRadius: radii.pill,
        backgroundColor: color("secondary"),
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
      }}
    >
      <Search size={18} color={color("mutedForeground")} strokeWidth={1.75} />
      <TextField
        accessibilityLabel="Search channel messages"
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Search messages"
        returnKeyType="search"
        value={value}
        onChangeText={onChange}
        style={{
          minHeight: 48,
          flex: 1,
          borderWidth: 0,
          backgroundColor: "transparent",
          paddingHorizontal: 0,
        }}
      />
    </View>
  );
}
