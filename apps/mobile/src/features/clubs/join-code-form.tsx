import { useState } from "react";
import { View } from "react-native";
import { KeyRound } from "lucide-react-native";
import { Button, TextField } from "@/components/ui";
import { FieldProblem } from "@/features/clubs/club-management-controls";
import { useRedeemClubCode } from "@/features/clubs/use-club-join-link";
import { spacing } from "@/lib/tokens";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { readJoinCode } from "~/apps/shared/forgiving-input";

/** "I have a code": opens a field only when it is wanted. */
export function JoinCodeForm({ clubId, disabled }: { clubId: Id<"clubs">; disabled: boolean }) {
  const redeem = useRedeemClubCode(clubId);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [joining, setJoining] = useState(false);

  async function join() {
    if (!code || joining) return;
    setJoining(true);
    setProblem("");
    const failure = await redeem(code);
    if (failure) setProblem(failure);
    else setCode("");
    setJoining(false);
  }

  if (!open) {
    return <Button title="I have a join code" icon={KeyRound} variant="ghost" disabled={disabled} onPress={() => setOpen(true)} />;
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField
            accessibilityLabel="Join code"
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            onChangeText={(value) => {
              setCode(readJoinCode(value));
              setProblem("");
            }}
            onSubmitEditing={() => void join()}
            placeholder="Code or join link"
            returnKeyType="join"
            state={problem ? "invalid" : "default"}
            value={code}
          />
        </View>
        <Button title="Join" disabled={disabled || !code} loading={joining} onPress={() => void join()} />
      </View>
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
    </View>
  );
}
