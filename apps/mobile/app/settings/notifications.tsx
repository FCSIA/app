import { errorMessage } from "@/lib/errors";
import { GLOBAL_SCOPE_KEY, NOTIFICATION_CATEGORY_DETAILS } from "~/apps/shared/notifications";
import { useState } from "react";
import { useAction, useConvex, useMutation, useQuery } from "@/lib/convex-react";
import { BellRing, Smartphone } from "lucide-react-native";
import { Screen } from "@/components/screen";
import {
  ListRow,
  RowGroup,
  Switch,
  useToast,
} from "@/components/ui";
import { withTopicSetting } from "@/features/notifications/topic-setting";
import { spacing } from "@/lib/tokens";
import { nativePushUnavailableReason, registerNativePushToken } from "@/lib/push";
import { api } from "~/apps/convex/src/_generated/api";

const categories = [
  ["SCHOOL_ANNOUNCEMENT", "School announcements"],
  ["CLUB_ANNOUNCEMENT", "Club announcements"],
  ["CLUB_CHANNEL_MESSAGE", "Club messages"],
  ["CLUB_CHANNEL_MENTION", "Mentions"],
  ["EVENT", "Events"],
  ["FLEX_FRIDAY", "Flex Friday"],
  ["FRIEND_REQUEST", "Friend requests"],
  ["FRIEND_SCHEDULE_CHANGE", "Friend schedule changes"],
] as const;

export default function NotificationSettingsScreen() {
  const convex = useConvex();
  const preferences = useQuery(api.notifications.preferences.list, {});
  const nativeTokens = useQuery(api.notifications.pushExpo.listMine, {});
  const upsertPreference = useMutation(api.notifications.preferences.upsert).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.notifications.preferences.list, {});
    if (current) store.setQuery(api.notifications.preferences.list, {}, withTopicSetting(current, args.category, args.enabled));
  });
  const sendTestPush = useAction(api.notifications.pushExpo.sendTestToMe);
  const [pushLoading, setPushLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const pushUnavailableReason = nativePushUnavailableReason();
  const { showToast } = useToast();

  async function enablePush() {
    setPushLoading(true);
    try {
      const result = await registerNativePushToken(convex);
      showToast({
        title: result.ok ? "Alerts are on" : "Alerts are still off",
        body: result.ok ? undefined : result.reason,
        tone: result.ok ? "success" : "default",
      });
    } finally {
      setPushLoading(false);
    }
  }

  async function sendTest() {
    setTestLoading(true);
    try {
      await sendTestPush({ title: "Innovation Academy", body: "Push notifications are connected." });
      showToast({ title: "Test sent", body: "It should arrive in a few seconds.", tone: "success" });
    } catch (error) {
      showToast({ title: "Test not sent", body: errorMessage(error), tone: "warning" });
    } finally {
      setTestLoading(false);
    }
  }

  return (
    <Screen title="Notifications" contentContainerStyle={{ gap: spacing.xl }}>
      <RowGroup title="Topics" inset={spacing.lg}>
        {categories.map(([category, label]) => {
          const pref = preferences?.find((item: any) => item.category === category && item.scopeKey === GLOBAL_SCOPE_KEY);
          const enabled = pref ? pref.enabled : NOTIFICATION_CATEGORY_DETAILS[category].defaultEnabled;
          return (
            <ListRow
              key={category}
              title={label}
              trailing={
                <Switch
                  label={`${label} notifications`}
                  value={enabled}
                  onValueChange={(next) =>
                    upsertPreference({
                      category: category as any,
                      enabled: next,
                      scopeKey: GLOBAL_SCOPE_KEY,
                      level: next ? "PUSH" : "OFF",
                    }).catch(() => showToast({ title: "Setting not saved", body: "Try again.", tone: "warning" }))
                  }
                />
              }
            />
          );
        })}
      </RowGroup>

      <RowGroup
        title="This iPhone"
        note={pushUnavailableReason ?? undefined}
      >
        {nativeTokens?.map((token) => (
          <ListRow
            key={token.token}
            icon={Smartphone}
            title={token.deviceName ?? "This iPhone"}
            value="On"
          />
        ))}
        {nativeTokens?.length ? (
          <ListRow icon={BellRing} title={testLoading ? "Sending…" : "Send a test alert"} trailing={null} onPress={testLoading ? undefined : () => void sendTest()} />
        ) : (
          <ListRow
            icon={BellRing}
            title={pushLoading ? "Turning on…" : "Turn on alerts"}
            trailing={null}
            onPress={pushLoading || pushUnavailableReason ? undefined : () => void enablePush()}
          />
        )}
      </RowGroup>
    </Screen>
  );
}
