import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { FunctionReturnType } from "convex/server";
import { Check, Link2, UsersRound } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { Avatar, Button, Empty, Skeleton, Txt } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { isStudent } from "~/apps/shared/roles";
import { displayName, greetingName } from "~/apps/shared/user-name";

type Redemption = FunctionReturnType<typeof api.schedule.shareLinks.redeem>;

/** Where a friend's invite link lands. */
export default function FriendLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const user = useCurrentUser();
  const student = isStudent(user);
  const preview = useQuery(api.schedule.shareLinks.preview, token && student ? { token } : "skip");
  const redeem = useMutation(api.schedule.shareLinks.redeem);
  const [result, setResult] = useState<Redemption | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const toFriends = <Button title="Open friends" onPress={() => router.replace("/calendar?view=friends")} />;

  async function accept() {
    setSaving(true);
    setProblem("");
    try {
      setResult(await redeem({ token }));
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen title="Friend link">
      {user && !student ? (
        <Empty icon={UsersRound} title="For students" body="Friend links connect two student accounts." />
      ) : preview === undefined ? (
        <Skeleton style={{ height: 160 }} />
      ) : result ? (
        <Empty
          icon={Check}
          title={
            result.status === "REQUEST_SENT"
              ? "Friend request sent"
              : result.status === "PENDING"
                ? `${greetingName(result.owner)}’s request is already waiting`
                : `You and ${greetingName(result.owner)} are friends`
          }
          body={result.status === "PENDING" ? "Open your friends to accept or decline it." : "Compare your schedules from the Friends page."}
          action={toFriends}
        />
      ) : preview.state === "SELF" ? (
        <Empty icon={UsersRound} title="This is your link" body="Share it with another student." action={toFriends} />
      ) : preview.state === "INVALID" || !preview.owner ? (
        <Empty icon={Link2} title="This link doesn’t work anymore" body="Ask your friend for a new one." action={toFriends} />
      ) : (
        <View style={{ alignItems: "center", gap: spacing.md, paddingTop: spacing.xl }}>
          <Avatar person={preview.owner} size={64} />
          <Txt variant="title" style={{ textAlign: "center" }}>Add {displayName(preview.owner)}?</Txt>
          <Txt style={{ textAlign: "center" }}>
            {preview.mode === "AUTO_ACCEPT" ? "You’ll become friends right away." : `${greetingName(preview.owner)} will get your request and can accept it.`}
          </Txt>
          {problem ? <Txt accessibilityRole="alert" variant="caption" tone="destructive">{problem}</Txt> : null}
          <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
            <Button title={preview.mode === "AUTO_ACCEPT" ? "Add friend" : "Send friend request"} loading={saving} onPress={() => void accept()} />
            <Button title="Not now" variant="ghost" onPress={() => router.replace("/calendar?view=friends")} />
          </View>
        </View>
      )}
    </Screen>
  );
}
