import { useState } from "react";
import { View } from "react-native";
import { KeyRound } from "lucide-react-native";
import { Button, TextField } from "@/components/ui";
import { useRedeemClubCode } from "@/features/clubs/use-club-join-link";
import { spacing } from "@/lib/tokens";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** "I have a code": opens a field only when it is wanted. */
export function JoinCodeForm({ clubId, disabled }: { clubId: Id<"clubs">; disabled: boolean }) {
  const redeem = useRedeemClubCode(clubId);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);

  async function join() {
    if (!code.trim() || joining) return;
    setJoining(true);
    if (await redeem(code)) setCode("");
    setJoining(false);
  }

  if (!open) {
    return <Button title="I have a join code" icon={KeyRound} variant="ghost" disabled={disabled} onPress={() => setOpen(true)} />;
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <TextField
          accessibilityLabel="Join code"
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          onChangeText={(value) => setCode(value.toUpperCase())}
          onSubmitEditing={() => void join()}
          placeholder="Enter join code"
          returnKeyType="join"
          value={code}
        />
      </View>
      <Button title="Join" disabled={disabled || !code.trim()} loading={joining} onPress={() => void join()} />
    </View>
  );
}
