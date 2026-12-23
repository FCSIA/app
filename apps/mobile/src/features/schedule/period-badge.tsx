import { Clock3, Utensils } from "lucide-react-native";
import { View } from "react-native";
import { Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { radii } from "@/lib/tokens";

export function PeriodBadge({
  periodNumber,
  emphasized = false,
}: {
  periodNumber: number;
  emphasized?: boolean;
}) {
  const { color } = useTheme();

  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: emphasized ? color("primary") : color("secondary"),
      }}
    >
      <Txt
        variant="label"
        style={{
          color: emphasized ? color("primaryForeground") : color("secondaryForeground"),
          fontVariant: ["tabular-nums"],
          fontWeight: "600",
        }}
      >
        {periodNumber}
      </Txt>
    </View>
  );
}

/** The mark at the start of a class row: its period, a fork for lunch, or a clock for anything else. */
export function BlockMark({ periodNumber, isLunch, emphasized }: { periodNumber?: number | null; isLunch: boolean; emphasized?: boolean }) {
  const { color } = useTheme();
  const Icon = isLunch ? Utensils : Clock3;
  return (
    <View style={{ width: 28, alignItems: "center", justifyContent: "center" }}>
      {!isLunch && typeof periodNumber === "number"
        ? <PeriodBadge periodNumber={periodNumber} emphasized={emphasized} />
        : <Icon size={18} color={color(emphasized ? "primary" : "mutedForeground")} strokeWidth={1.75} />}
    </View>
  );
}
