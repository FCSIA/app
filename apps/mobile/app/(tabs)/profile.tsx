import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { Href } from "expo-router";
import { Camera, Presentation, UsersRound, Waypoints, type LucideIcon } from "lucide-react-native";
import { appMenuSections, isTabItem } from "@/components/app-menu-items";
import { Screen } from "@/components/screen";
import { Avatar, Button, IconButton, ListRow, PressableScale, RowGroup, Txt, useToast } from "@/components/ui";
import { DeveloperBadge } from "@/components/ui/developer-badge";
import { SettingsSections } from "@/features/profile/settings-sections";
import { canAccessAdminWorkspace, canReviewFeedback, useLiveCurrentUser } from "@/lib/auth";
import { discardPreparedAvatarImage, prepareAvatarImage, type PreparedAvatarImage } from "@/lib/avatar-image";
import { useAction, useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { openPage } from "@/lib/open-page";
import { calendarQueries, clubsQueries, studentFlexQueries } from "@/lib/tab-queries";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { isStudent as hasStudentRole, isSuperAdmin } from "~/apps/shared/roles";
import { displayName, regularName } from "~/apps/shared/user-name";

/** Who you are, every page that is not a tab, and your settings. */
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

  const pages = groups.flatMap(({ items }) => items.filter((item) => !isTabItem(item)));
  const pagesPerRow = pages.length > 7 ? Math.ceil(pages.length / 2) : pages.length;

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
    <Screen navigation={null} contentContainerStyle={{ gap: spacing.lg }}>
      <View style={{ alignItems: "center", gap: spacing.sm }}>
        <PressableScale
          accessibilityLabel={user?.avatarUrl ? "Change photo" : "Add photo"}
          disabled={avatarUploading}
          onPress={() => void pickAvatar()}
        >
          <Avatar person={user} size={76} />
          <View style={{ position: "absolute", right: -3, bottom: -3, width: 24, height: 24, borderRadius: radii.pill, borderWidth: 2, borderColor: color("background"), backgroundColor: color("secondary"), alignItems: "center", justifyContent: "center" }}>
            {avatarUploading ? <ActivityIndicator size="small" color={color("foreground")} /> : <Camera size={14} color={color("foreground")} strokeWidth={1.75} />}
          </View>
        </PressableScale>
        <View style={{ alignItems: "center", gap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Txt variant="title" accessibilityRole="header" style={{ flexShrink: 1, textAlign: "center" }}>{fullName || "Profile"}</Txt>
            <DeveloperBadge user={user} size={18} />
          </View>
          {realName && realName !== fullName ? <Txt tone="muted">{realName}</Txt> : null}
          {hasStudentRole(user) && user?.gradeLevel ? <Txt variant="label">Grade {user.gradeLevel}</Txt> : null}
          {hasStudentRole(user) && user?.uniqueId ? <Txt variant="caption" tone="muted" selectable>ID {user.uniqueId}</Txt> : null}
          {user?.avatarUrl ? (
            <Button
              title="Remove photo"
              size="sm"
              variant="ghost"
              disabled={avatarUploading}
              onPress={() => clearImage({ kind: "avatar" }).then(() => showToast({ title: "Photo removed", tone: "success" })).catch((error) => showToast({ title: "Photo wasn’t removed", body: errorMessage(error), tone: "warning" }))}
            />
          ) : null}
        </View>
      </View>

      {hasStudentRole(user) ? <StudentStats /> : null}

      {isSuperAdmin(user) ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.md }}>
          {pages.map((item) => (
            <View key={item.path} style={{ width: `${100 / pagesPerRow}%`, alignItems: "center" }}>
              <IconButton icon={item.icon} label={item.label} size="lg" onPress={() => openPage(item.href)} />
            </View>
          ))}
        </View>
      ) : groups.map(({ title, items }) => {
        const pages = items.filter((item) => !isTabItem(item));
        if (!pages.length) return null;
        return (
          <RowGroup key={title} title={title}>
            {pages.map((item) => (
              <ListRow
                key={item.path}
                icon={item.icon}
                title={item.label}
                titleLines={0}
                onPress={() => openPage(item.href)}
              />
            ))}
          </RowGroup>
        );
      })}

      <SettingsSections />
    </Screen>
  );
}

/** Clubs, friends and Flex credits at a glance, each one a way in. */
function StudentStats() {
  const { color } = useTheme();
  const clubsQuery = clubsQueries.mine();
  const scheduleQuery = calendarQueries.mySchedule();
  const creditsQuery = studentFlexQueries.credits();
  const clubs = useQuery(clubsQuery.query, clubsQuery.args)?.clubs.length;
  const friends = useQuery(scheduleQuery.query, scheduleQuery.args)?.friends.length;
  const credits = useQuery(creditsQuery.query, creditsQuery.args);
  const stats: { icon: LucideIcon; label: string; value: string | undefined; href: Href }[] = [
    { icon: Waypoints, label: clubs === 1 ? "Club" : "Clubs", value: clubs?.toString(), href: "/clubs" },
    { icon: UsersRound, label: friends === 1 ? "Friend" : "Friends", value: friends?.toString(), href: "/calendar?view=friends" },
    { icon: Presentation, label: "Flex credits", value: credits ? `${credits.earned}/${credits.required}` : undefined, href: "/flex-friday" },
  ];
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap" }}>
      {stats.map(({ icon: Icon, label, value, href }) => (
        <PressableScale
          key={label}
          accessibilityLabel={`${value ?? "Loading"} ${label}`}
          onPress={() => openPage(href)}
          style={{ minHeight: 44, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.sm }}
        >
          <Icon size={20} color={color("foreground")} strokeWidth={1.75} />
          <Txt variant="section" style={{ fontVariant: ["tabular-nums"] }}>{value ?? "–"}</Txt>
        </PressableScale>
      ))}
    </View>
  );
}
