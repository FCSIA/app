import { useMemo } from "react";
import { displayName } from '~/apps/shared/user-name';
import { badgeColors } from "@ia/design-tokens";
import { View } from "react-native";
import { useQuery } from "@/lib/convex-react";
import { Check, MapPin } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { SchoolPhotoCard, Skeleton, Txt } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { shortDate } from "@/lib/format";
import { useOfflineValue } from "@/lib/offline-cache";
import { useTheme } from "@/lib/theme";
import { layout, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";

export default function FlexPassScreen() {
  const user = useCurrentUser();
  const liveRegistrations = useQuery(api.flexFriday.registration.getMyRegistrations, {});
  const liveAssignments = useQuery(api.flexFriday.registration.getMyAssignments, {});
  const livePass = useMemo(() =>
    liveRegistrations && liveAssignments ? [...liveAssignments, ...liveRegistrations] : undefined,
    [liveRegistrations, liveAssignments],
  );
  const pass = useOfflineValue("flex-pass", livePass);
  const isLoading = pass.value === undefined;
  const items = pass.value ?? [];
  const ready = !pass.isOffline && !isLoading && items.length > 0;
  const name = displayName(user) || "IA member";

  return (
    <Screen
      title="Flex pass"
      contentContainerStyle={{
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
        gap: spacing.xl,
      }}
    >
      <View accessible accessibilityLabel={`Flex pass for ${name}`}>
        <SchoolPhotoCard style={{ minHeight: 236, gap: layout.textGap }}>
          <Txt variant="label">Innovation Academy</Txt>
          <Txt variant="largeTitle" numberOfLines={2}>{name}</Txt>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md }}>
            {ready ? <Check size={18} color={badgeColors.green} strokeWidth={2.4} /> : null}
            <Txt variant="label">
              {pass.isOffline ? "Reconnect to verify this pass" : isLoading ? "Checking pass…" : ready ? "Ready for check-in" : "No active check-in"}
            </Txt>
          </View>
        </SchoolPhotoCard>
      </View>

      <View style={{ gap: spacing.lg }}>
        <Txt variant="section">Check-in schedule</Txt>
        <View style={{ gap: spacing.lg }}>
          {isLoading && pass.isOffline ? (
            <Txt>Reconnect to load your check-in schedule.</Txt>
          ) : isLoading ? (
            <View style={{ minHeight: 68, justifyContent: "center", gap: spacing.sm }}>
              <Skeleton style={{ width: "64%", height: 18 }} />
              <Skeleton style={{ width: "42%", height: 14 }} />
            </View>
          ) : items.length === 0 ? (
            <Txt>Workshops you register for show up here.</Txt>
          ) : (
            items.map((item: any) => <CheckInRow key={item._id} item={item} />)
          )}
        </View>
      </View>
    </Screen>
  );
}

function CheckInRow({ item }: { item: any }) {
  const { color } = useTheme();
  const session = item.workshop?.sessions?.[0]?.session;
  const schedule = [
    session?.flexFriday?.date ? shortDate(session.flexFriday.date) : null,
    session?.title,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      style={{
        minHeight: 64,
        gap: layout.textGap,
      }}
    >
      <Txt variant="section" numberOfLines={2}>
        {item.workshop?.title ?? "Workshop"}
      </Txt>
      {schedule ? (
        <Txt numberOfLines={2}>
          {schedule}
        </Txt>
      ) : null}
      {item.workshop?.location ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <MapPin size={13} color={color("mutedForeground")} strokeWidth={1.75} />
          <Txt numberOfLines={1}>
            {item.workshop.location}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}
