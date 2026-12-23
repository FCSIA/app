import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import {
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Pin,
  type LucideIcon,
} from "lucide-react-native";
import { CompactList, CompactListItem, Sheet, Skeleton, Txt, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import {
  CHANNEL_NOTIFICATION_MODES,
  MUTE_DURATIONS,
  channelModeLevels,
  channelNotificationMode,
  formatMuteRemaining,
  type ChannelNotificationMode,
} from "~/apps/shared/channel-notifications";
import { useMutedChannels } from "./channel-alerts";
import { MessagePreview } from "./message-preview";
import type { ChatMessage } from "./types";

type View_ = "main" | "pinned" | "alerts" | "mute";

type ChannelDetailsSheetProps = {
  open: boolean;
  onClose: () => void;
  clubId: string;
  channelId: string;
  channelName: string;
};

/** Everything about a channel that isn't the conversation: pins, files, alerts and mute. */
export function ChannelDetailsSheet({ open, onClose, clubId, channelId, channelName }: ChannelDetailsSheetProps) {
  const { color } = useTheme();
  const { showToast } = useToast();
  const [view, setView] = useState<View_>("main");
  const ids = { clubId: clubId as Id<"clubs">, channelId: channelId as Id<"clubChannels"> };
  const pinned = useQuery(api.clubs.channels.listPinned, open ? ids : "skip");
  const preferences = useQuery(api.notifications.preferences.list, open ? {} : "skip");
  const upsert = useMutation(api.notifications.preferences.upsert);
  const resetChannel = useMutation(api.notifications.preferences.resetChannel);
  const setChannelMute = useMutation(api.notifications.preferences.setChannelMute);
  const muted = useMutedChannels();
  const isMuted = muted.has(channelId);
  const mutedUntil = muted.get(channelId) ?? null;
  const mode = channelNotificationMode(preferences ?? [], channelId);

  const close = () => {
    onClose();
    setView("main");
  };

  const save = async (operation: () => Promise<unknown>, done: string) => {
    close();
    try {
      await operation();
      showToast({ title: done });
    } catch (error) {
      showToast({ title: "Channel setting not saved", body: errorMessage(error), tone: "warning" });
    }
  };

  const chooseMode = (next: ChannelNotificationMode, label: string) =>
    save(
      () =>
        next === "default"
          ? resetChannel({ channelId })
          : Promise.all(channelModeLevels(next).map((level) => upsert({ ...level, clubId, channelId }))),
      `Alerts: ${label}`,
    );

  const mute = (duration: number | null) =>
    save(
      () =>
        setChannelMute({
          clubId,
          channelId,
          muted: true,
          mutedUntil: duration === null ? null : Date.now() + duration,
        }),
      `#${channelName} muted`,
    );

  const chevron = <ChevronRight size={18} color={color("mutedForeground")} strokeWidth={1.75} />;
  const check = <Check size={18} color={color("primary")} strokeWidth={1.75} />;
  const pinnedCount = pinned ? `${pinned.messages.length}${pinned.hasMore ? "+" : ""}` : undefined;
  const titles: Record<View_, string> = {
    main: `#${channelName}`,
    pinned: "Pinned messages",
    alerts: "Channel alerts",
    mute: "Mute channel",
  };

  return (
    <Sheet open={open} onClose={close} title={titles[view]} scrollable>
      {view === "main" ? (
        <CompactList density="comfortable">
          <Row
            icon={Pin}
            title="Pinned messages"
            detail={pinnedCount === "0" ? "Nothing pinned" : undefined}
            trailing={
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                {pinnedCount && pinnedCount !== "0" ? (
                  <Txt variant="caption" tone="muted">{pinnedCount}</Txt>
                ) : null}
                {chevron}
              </View>
            }
            onPress={() => setView("pinned")}
          />
          <Row
            icon={FolderOpen}
            title="Shared files"
            trailing={chevron}
            onPress={() => {
              close();
              router.push(`/clubs/${clubId}/shared?channelId=${channelId}`);
            }}
          />
          <Row
            icon={Bell}
            title="Alerts"
            detail={CHANNEL_NOTIFICATION_MODES.find((option) => option.value === mode)?.label}
            trailing={chevron}
            onPress={() => setView("alerts")}
          />
          {isMuted ? (
            <Row
              icon={BellOff}
              title="Unmute channel"
              detail={mutedUntil === null ? "Muted" : `Muted, ${formatMuteRemaining(mutedUntil)} left`}
              onPress={() =>
                void save(
                  () => setChannelMute({ clubId, channelId, muted: false, mutedUntil: null }),
                  `#${channelName} unmuted`,
                )
              }
            />
          ) : (
            <Row icon={BellOff} title="Mute channel" trailing={chevron} onPress={() => setView("mute")} />
          )}
        </CompactList>
      ) : (
        <>
          {view === "pinned" ? (
            pinned === undefined ? (
              <Skeleton style={{ height: 48, width: "100%", borderRadius: radii.sm }} />
            ) : pinned.messages.length ? (
              <View style={{ gap: spacing.lg }}>
                {(pinned.messages as ChatMessage[]).map((message) => (
                  <MessagePreview
                    key={message._id}
                    message={message}
                    onPress={() => {
                      close();
                      router.push(
                        `/clubs/${clubId}/channels/${channelId}/threads/${message.threadRootId ?? message._id}`,
                      );
                    }}
                  />
                ))}
              </View>
            ) : (
              <Txt>Nothing is pinned in this channel.</Txt>
            )
          ) : null}
          {view === "alerts" ? (
            <CompactList density="comfortable">
              {CHANNEL_NOTIFICATION_MODES.map((option) => (
                <CompactListItem
                  key={option.value}
                  title={option.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: option.value === mode }}
                  trailing={option.value === mode ? check : undefined}
                  onPress={() => void chooseMode(option.value, option.label)}
                />
              ))}
            </CompactList>
          ) : null}
          {view === "mute" ? (
            <CompactList density="comfortable">
              {MUTE_DURATIONS.map((option) => (
                <CompactListItem
                  key={option.label}
                  title={option.label}
                  onPress={() => void mute(option.duration)}
                />
              ))}
            </CompactList>
          ) : null}
          <Row icon={ChevronLeft} title="Back" onPress={() => setView("main")} />
        </>
      )}
    </Sheet>
  );
}

function Row(props: {
  icon: LucideIcon;
  title: string;
  detail?: string;
  trailing?: React.ReactNode;
  onPress: () => void;
}) {
  return <CompactListItem density="comfortable" {...props} />;
}
