import { Avatar } from "@/components/ui";
import { clubListInitials } from "./club-list-display";

/** The club list keeps a recognizable fallback even when a logo fails to load. */
export function ClubListAvatar({ id, name, logoUrl, size }: {
  id: string;
  name: string;
  logoUrl?: string | null;
  size: number;
}) {
  // Avatar takes first and last initials from a name. Each club glyph supplies one.
  const initials = Array.from(clubListInitials(name)).join(" ");
  return <Avatar person={{ avatarUrl: logoUrl }} name={initials} seed={id} size={size} />;
}
