import { useState } from "react";
import { Image, View } from "react-native";
import { Txt } from "@/components/ui/typography";
import { avatarGradient } from "@/lib/avatar-gradient";
import { clubInitials } from "@/lib/club-initials";
import { useTheme } from "@/lib/theme";
import { radii } from "@/lib/tokens";
import { avatarSeed } from "~/apps/shared/avatar-gradient";
import { displayName, nameInitials, type PersonName } from "~/apps/shared/user-name";

type AvatarPerson = PersonName & {
  _id?: string | null;
  userId?: string | null;
  uniqueId?: string | null;
  avatarUrl?: string | null;
};

type AvatarProps = {
  size?: number;
  /** For data that names someone without their first and last name. */
  name?: string | null;
  /** Keeps one color per person when the record itself has no id. */
  seed?: string | null;
};

/** Below this the website shows only a person's colors, since letters would be too small to read. */
const INITIALS_MIN_SIZE = 32;

/** The picture to show, or null when there is none or it did not load. */
function useLoadablePicture(uri: string | null | undefined) {
  const [failed, setFailed] = useState<string | null>(null);
  return { uri: uri && uri !== failed ? uri : null, onError: () => setFailed(uri ?? null) };
}

/** A person, looking the same as on the website: their photo, or their own two colors behind their initials. */
export function Avatar({ person, name, seed, size = 40 }: AvatarProps & { person?: AvatarPerson | null }) {
  const { scheme } = useTheme();
  const shape = { width: size, height: size, borderRadius: radii.pill };
  const photo = useLoadablePicture(person?.avatarUrl);
  if (photo.uri) return <Image source={{ uri: photo.uri }} onError={photo.onError} style={shape} />;

  const label = displayName(person) || name || "";
  const initials = nameInitials(person) || nameInitials({ preferredName: label }) || "IA";
  const { from, to, ink } = avatarGradient(seed || avatarSeed(person, label), scheme === "dark");
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ ...shape, alignItems: "center", justifyContent: "center", backgroundColor: from, experimental_backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}>
      {size < INITIALS_MIN_SIZE ? null : <Txt maxFontSizeMultiplier={1} style={{ color: ink, fontWeight: "500", fontSize: Math.max(11, Math.round(size * 0.34)), lineHeight: Math.round(size * 0.48) }}>
        {initials.toUpperCase()}
      </Txt>}
    </View>
  );
}

/** A club: its logo, or its grade number or initials on its own two colors, so clubs in a list tell apart. */
export function ClubAvatar({ id, uri, name, size }: { id: string; uri?: string | null; name: string; size?: number }) {
  // Avatar takes first and last initials from a name. Each club glyph supplies one.
  return <Avatar person={{ avatarUrl: uri }} name={Array.from(clubInitials(name)).join(" ")} seed={id} size={size} />;
}
