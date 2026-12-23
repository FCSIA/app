import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Txt } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { typingLabel } from "~/apps/shared/channel-notifications";
import { CHANNEL_TYPING_TTL_MS } from "~/apps/shared/chat/protocol";

/** How long after the last keystroke someone still counts as typing. */
const TYPING_IDLE_MS = 4_000;

type TypingPresenceProps = {
  clubId: Id<"clubs">;
  channelId: Id<"clubChannels">;
  /** Goes up with every edit made by hand; restored drafts leave it alone. */
  revision: number;
  hasText: boolean;
  canPost: boolean;
};

/** Tells the channel when this person is typing and shows who else is. */
export function TypingPresence({ clubId, channelId, revision, hasText, canPost }: TypingPresenceProps) {
  const heartbeat = useMutation(api.clubs.channels.typingHeartbeat);
  const disconnect = useMutation(api.presence.status.disconnect);
  const people = useQuery(api.clubs.channels.typingUsers, { clubId, channelId });
  const [active, setActive] = useState(false);
  const seenRevision = useRef(revision);

  useEffect(() => {
    if (!hasText || !canPost) {
      seenRevision.current = revision;
      setActive(false);
      return;
    }
    if (seenRevision.current === revision) return;
    seenRevision.current = revision;
    setActive(true);
  }, [canPost, hasText, revision]);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setActive(false), TYPING_IDLE_MS);
    return () => clearTimeout(timer);
  }, [active, revision]);

  useEffect(() => {
    if (!active) return;
    const sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    let stopped = false;
    let token: string | null = null;
    const ping = () => {
      void heartbeat({ clubId, channelId, sessionId })
        .then((result) => {
          if (stopped) void disconnect(result).catch(() => {});
          else token = result.sessionToken;
        })
        .catch(() => {});
    };
    ping();
    const timer = setInterval(ping, CHANNEL_TYPING_TTL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      if (token) void disconnect({ sessionToken: token }).catch(() => {});
    };
  }, [active, channelId, clubId, disconnect, heartbeat]);

  const label = typingLabel((people ?? []).map((person) => person.name));
  if (!label) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs }}
    >
      <Txt variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}
