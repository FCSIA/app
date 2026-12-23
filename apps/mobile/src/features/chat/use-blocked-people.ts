import { useCallback, useMemo } from "react";
import { Alert } from "react-native";
import { useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** The people this person has blocked, and a way to block one more. */
export function useBlockedPeople() {
  const blocked = useQuery(api.users.safety.listBlocked, {});
  const block = useMutation(api.users.safety.block);
  const { showToast } = useToast();
  const blockedIds = useMemo(() => new Set<string>(blocked?.map((person) => person._id)), [blocked]);
  const isHidden = useCallback(
    (message: { authorId?: string | null }) => !!message.authorId && blockedIds.has(message.authorId),
    [blockedIds],
  );

  function confirmBlock(userId: string, name: string) {
    Alert.alert(
      `Block ${name}?`,
      "You won’t see their messages in this app, and they can’t send you friend requests. They aren’t told. You can undo this in Profile.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block",
          style: "destructive",
          onPress: () =>
            void block({ userId: userId as Id<"users"> }).then(
              () => showToast({ title: `${name} is blocked`, tone: "success" }),
              (error) => showToast({ title: `${name} wasn’t blocked`, body: errorMessage(error), tone: "warning" }),
            ),
        },
      ],
    );
  }

  return { isHidden, confirmBlock };
}
