import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { X } from "lucide-react-native";
import { ClubAvatar, Button, IconButton, Txt, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { displayName } from "~/apps/shared/user-name";

/** Clubs that asked this person to join, with an answer one tap away. */
export function ClubInvites() {
  const invites = useQuery(api.clubs.management.listMyInvites, {});
  const respond = useMutation(api.clubs.invitations.respondToInvite);
  const { showToast } = useToast();
  const { color } = useTheme();
  const [pending, setPending] = useState<Id<"clubInvites"> | null>(null);

  if (!invites?.length) return null;

  async function answer(inviteId: Id<"clubInvites">, clubId: Id<"clubs">, accept: boolean) {
    setPending(inviteId);
    try {
      const result = await respond({ inviteId, accept });
      if (!accept) {
        showToast({ title: "Invite declined" });
      } else if (result.kind === "memberLimitReached") {
        showToast({ title: "Club is full", body: "Someone has to leave before you can join." });
      } else {
        showToast({ title: "Invite accepted", tone: "success" });
        router.push(`/clubs/${clubId}`);
      }
    } catch (error) {
      showToast({ title: "Invite not answered", body: errorMessage(error) });
    } finally {
      setPending(null);
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <Txt variant="section" accessibilityRole="header">Club invites</Txt>
      {invites.map((invite) => (
        <View
          key={invite._id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            borderRadius: radii.lg,
            backgroundColor: color("card"),
            padding: spacing.lg,
          }}
        >
          <ClubAvatar id={invite.club._id} uri={invite.club.logoUrl} name={invite.club.name} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt variant="label" numberOfLines={1}>{invite.club.name}</Txt>
            <Txt variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>From {displayName(invite.sender)}</Txt>
          </View>
          <Button
            title="Accept"
            accessibilityLabel={`Accept ${invite.club.name} invite`}
            size="sm"
            disabled={pending !== null}
            loading={pending === invite._id}
            onPress={() => void answer(invite._id, invite.club._id, true)}
          />
          <IconButton
            icon={X}
            label={`Decline ${invite.club.name} invite`}
            size="sm"
            variant="ghost"
            disabled={pending !== null}
            onPress={() => void answer(invite._id, invite.club._id, false)}
          />
        </View>
      ))}
    </View>
  );
}
