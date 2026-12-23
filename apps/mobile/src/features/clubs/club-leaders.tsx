import type { FunctionReturnType } from "convex/server";
import { View } from "react-native";
import { Avatar, RowGroup, Txt } from "@/components/ui";
import { rowInset, spacing } from "@/lib/tokens";
import type { api } from "~/apps/convex/src/_generated/api";
import { displayName } from "~/apps/shared/user-name";

type ClubDetail = NonNullable<FunctionReturnType<typeof api.clubs.detail.get>>;

/** Who to talk to about a club, for someone deciding whether to join. */
export function ClubLeaders({ sponsors, leaders }: Pick<ClubDetail, "sponsors" | "leaders">) {
  const sponsorIds = new Set(sponsors.map((sponsor) => sponsor.userId));
  const people = [
    ...sponsors.map(({ user }) => ({ user, role: "Sponsor" })),
    ...leaders.filter((leader) => !sponsorIds.has(leader.userId)).map(({ user }) => ({ user, role: "Student leader" })),
  ];
  if (!people.length) return null;
  return (
    <RowGroup title="Run by" inset={rowInset(40)}>
      {people.map(({ user, role }) => {
        const name = displayName(user) || "Member";
        return (
          <View
            key={user._id}
            accessible
            accessibilityLabel={`${name}, ${role}`}
            style={{ minHeight: 72, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md }}
          >
            <Avatar person={user} size={40} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: "500" }} numberOfLines={1}>{name}</Txt>
            </View>
            <Txt variant="label" tone="muted" style={{ fontWeight: "400" }}>{role}</Txt>
          </View>
        );
      })}
    </RowGroup>
  );
}
