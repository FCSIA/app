import { useState } from "react";
import { Linking, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { ExternalLink } from "lucide-react-native";
import { PressableScale, Sheet, Txt, useToast } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

type AnnouncementMediaProps = {
  images: { _id: string; url: string }[];
  embedUrls?: string[];
};

/** The photos and links attached to an announcement. A photo opens larger. */
export function AnnouncementMedia({ images, embedUrls = [] }: AnnouncementMediaProps) {
  // A link typed into an announcement can only open a web page.
  const links = embedUrls.filter(isWebLink);
  const { color } = useTheme();
  const { showToast } = useToast();
  const { height } = useWindowDimensions();
  const [openUrl, setOpenUrl] = useState<string | null>(null);

  if (!images.length && !links.length) return null;

  return (
    <View style={{ gap: spacing.md }}>
      {images.map((image, index) => (
        <PressableScale
          key={image._id}
          accessibilityLabel={`Open photo ${index + 1} of ${images.length}`}
          onPress={() => setOpenUrl(image.url)}
          style={{ borderRadius: radii.md, overflow: "hidden", backgroundColor: color("muted") }}
        >
          <Image source={{ uri: image.url }} contentFit="cover" style={{ width: "100%", aspectRatio: 16 / 10 }} />
        </PressableScale>
      ))}
      {links.map((url) => (
        <PressableScale
          key={url}
          accessibilityRole="link"
          accessibilityLabel={`Open ${linkLabel(url)}`}
          onPress={() => {
            Linking.openURL(url).catch(() => showToast({ title: "Link couldn’t be opened", tone: "warning" }));
          }}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            borderRadius: radii.md,
            backgroundColor: color("secondary"),
            paddingHorizontal: spacing.md,
          }}
        >
          <ExternalLink size={16} color={color("mutedForeground")} strokeWidth={1.75} />
          <Txt variant="label" numberOfLines={1} style={{ flex: 1 }}>{linkLabel(url)}</Txt>
        </PressableScale>
      ))}
      <Sheet open={openUrl !== null} onClose={() => setOpenUrl(null)} title="Photo">
        {openUrl ? <Image source={{ uri: openUrl }} contentFit="contain" style={{ width: "100%", height: height * 0.6 }} /> : null}
      </Sheet>
    </View>
  );
}

function linkLabel(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

function isWebLink(url: string) {
  return /^https?:\/\//i.test(url);
}
