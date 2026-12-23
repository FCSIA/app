import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { router, type Href } from "expo-router";
import { Camera, Settings } from "lucide-react-native";
import { appMenuSections, isTabItem } from "@/components/app-menu-items";
import { AppHeader } from "@/components/app-header";
import { Screen } from "@/components/screen";
import { Avatar, Button, Card, IconButton, ListRow, PressableScale, RowGroup, Txt, useToast } from "@/components/ui";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import { canAccessAdminWorkspace, canReviewFeedback, useLiveCurrentUser } from "@/lib/auth";
import { discardPreparedAvatarImage, prepareAvatarImage, type PreparedAvatarImage } from "@/lib/avatar-image";
import { useAction, useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { openPage } from "@/lib/open-page";
import { calendarQueries, clubsQueries, studentFlexQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { isStudent as hasStudentRole } from "~/apps/shared/roles";
import { displayName, regularName } from "~/apps/shared/user-name";

/** Who you are, your settings, and every page that is not a tab. */
export default function ProfileScreen() {
  const user = useLiveCurrentUser();
  const { color } = useTheme();
  const saveImage = useAction(api.users.me.saveUserImage);
  const clearImage = useMutation(api.users.me.clearUserImage);
  const generateUploadUrl = useMutation(api.uploads.files.generateUploadUrl);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const { showToast } = useToast();
  const fullName = displayName(user);
  const realName = regularName(user);
  const { groups } = appMenuSections({
    isStudent: hasStudentRole(user),
    canAdmin: canAccessAdminWorkspace(user),
    canReviewFeedback: canReviewFeedback(user),
  });
  const pages = groups
    .map((group) => ({ ...group, items: group.items.filter((item) => !isTabItem(item)) }))
    .filter((group) => group.items.length);

  async function pickAvatar() {
    let prepared: PreparedAvatarImage | undefined;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
      });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      setAvatarUploading(true);
      prepared = await prepareAvatarImage(asset.uri);
      const { uploadUrl, uploadIntentId } = await generateUploadUrl({
        purpose: "USER_IMAGE",
      });
      const upload = await prepared.file.upload(uploadUrl, {
        httpMethod: "POST",
        headers: { "Content-Type": prepared.mimeType },
        mimeType: prepared.mimeType,
      });
      if (upload.status < 200 || upload.status >= 300) {
        throw new Error("The image could not be uploaded.");
      }
      const { storageId } = JSON.parse(upload.body) as { storageId: Id<"_storage"> };
      await saveImage({
        kind: "avatar",
        uploadIntentId,
        storageId,
        mimeType: prepared.mimeType,
        size: prepared.size,
      });
      showToast({ title: "Photo updated", tone: "success" });
    } catch (error) {
      showToast({ title: "Photo wasn’t updated", body: errorMessage(error), tone: "warning" });
    } finally {
      discardPreparedAvatarImage(prepared);
      setAvatarUploading(false);
    }
  }

  return (
    <Screen
      header={<AppHeader title="Profile" action={<IconButton icon={Settings} label="Settings" variant="ghost" onPress={() => router.push("/settings")} />} />}
      contentContainerStyle={{ gap: spacing.xl }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
        <PressableScale
          accessibilityLabel={user?.avatarUrl ? "Change photo" : "Add photo"}
          disabled={avatarUploading}
          onPress={() => void pickAvatar()}
        >
          <Avatar person={user} size={72} />
          <View style={{ position: "absolute", right: -4, bottom: -4, width: 30, height: 30, borderRadius: radii.pill, borderWidth: 3, borderColor: color("background"), backgroundColor: color("secondary"), alignItems: "center", justifyContent: "center" }}>
            {avatarUploading ? <ActivityIndicator size="small" color={color("foreground")} /> : <Camera size={14} color={color("foreground")} strokeWidth={1.75} />}
          </View>
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start", gap: layout.textGap }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Txt variant="title" numberOfLines={2} style={{ flexShrink: 1 }}>{fullName || "Innovation Academy"}</Txt>
            <DeveloperBadge user={user} size={18} />
          </View>
          {realName && realName !== fullName ? <Txt variant="caption" tone="muted">{realName}</Txt> : null}
          {user?.avatarUrl ? (
            <Button
              title="Remove photo"
              size="sm"
              variant="ghost"
              disabled={avatarUploading}
              style={{ marginLeft: -spacing.md }}
              onPress={() => clearImage({ kind: "avatar" }).then(() => showToast({ title: "Photo removed", tone: "success" })).catch((error) => showToast({ title: "Photo wasn’t removed", body: errorMessage(error), tone: "warning" }))}
            />
          ) : null}
        </View>
      </View>

      {hasStudentRole(user) ? <StudentStats /> : null}

      {pages.map((group) => (
        <RowGroup key={group.title} title={group.title}>
          {group.items.map((item) => (
            <ListRow key={item.label} icon={item.icon} title={item.label} onPress={() => openPage(item.href)} />
          ))}
        </RowGroup>
      ))}
    </Screen>
  );
}

/** Clubs, friends and Flex credits at a glance, each one a way in. */
function StudentStats() {
  const clubsQuery = clubsQueries.mine();
  const scheduleQuery = calendarQueries.mySchedule();
  const creditsQuery = studentFlexQueries.credits();
  const clubs = useQuery(clubsQuery.query, clubsQuery.args)?.clubs.length;
  const friends = useQuery(scheduleQuery.query, scheduleQuery.args)?.friends.length;
  const credits = useQuery(creditsQuery.query, creditsQuery.args);
  const stats: { label: string; value: string | undefined; href: Href }[] = [
    { label: clubs === 1 ? "Club" : "Clubs", value: clubs?.toString(), href: "/clubs" },
    { label: friends === 1 ? "Friend" : "Friends", value: friends?.toString(), href: "/calendar?view=friends" },
    { label: "Flex credits", value: credits ? `${credits.earned}/${credits.required}` : undefined, href: "/flex-friday" },
  ];
  return (
    <Card style={{ flexDirection: "row", padding: 0, paddingVertical: spacing.lg }}>
      {stats.map(({ label, value, href }) => (
        <PressableScale
          key={label}
          accessibilityLabel={`${value ?? "Loading"} ${label}`}
          onPress={() => openPage(href)}
          style={{ flex: 1, alignItems: "center", gap: layout.textGap }}
        >
          <Txt variant="title" style={{ fontVariant: ["tabular-nums"] }}>{value ?? "–"}</Txt>
          <Txt variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>{label}</Txt>
        </PressableScale>
      ))}
    </Card>
  );
}
