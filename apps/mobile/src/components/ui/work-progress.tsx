import { View } from "react-native";
import { Progress } from "@/components/ui/progress";
import { Txt } from "@/components/ui/typography";
import type { WorkStep } from "@/lib/use-photo-upload";
import { spacing } from "@/lib/tokens";

/** Names the step under way, with a bar while its length is known. */
export function WorkProgress({ step }: { step: WorkStep | null }) {
  if (!step) return null;
  const percent = step.progress;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={step.label}
      accessibilityValue={percent === undefined ? undefined : { min: 0, max: 100, now: percent }}
      style={{ gap: spacing.sm }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
        <Txt variant="label">{`${step.label}…`}</Txt>
        {percent === undefined ? null : <Txt variant="label" style={{ fontVariant: ["tabular-nums"] }}>{`${percent}%`}</Txt>}
      </View>
      <Progress value={percent ?? 100} height={6} />
    </View>
  );
}
