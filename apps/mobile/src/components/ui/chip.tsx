import { View } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { ScrollRow } from "@/components/ui/scroll-row";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

type FilterChipProps = {
  label: string;
  selected?: boolean;
  /** Neutral look for filters that are usually all on, so they do not shout. */
  quiet?: boolean;
  /** Opens a list of choices, shown by a small arrow. */
  menu?: boolean;
  onPress: () => void;
};

export function FilterChip({ label, selected, quiet, menu, onPress }: FilterChipProps) {
  const { color, cardBorder, cardShadow } = useTheme();
  return (
    <PressableScale
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{
        minHeight: 36,
        borderRadius: radii.pill,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        gap: 4,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: cardBorder,
        boxShadow: quiet && !selected ? cardShadow : undefined,
        borderColor: color("border"),
        backgroundColor: color(selected ? (quiet ? "secondary" : "primary") : quiet ? "card" : "secondary"),
      }}
    >
      <Txt variant="label" style={{ color: quiet ? color(selected ? "foreground" : "mutedForeground") : selected ? color("primaryForeground") : color("foreground") }} numberOfLines={1}>
        {label}
      </Txt>
      {menu ? <ChevronDown size={14} color={color(selected ? "foreground" : "mutedForeground")} strokeWidth={1.75} /> : null}
    </PressableScale>
  );
}

export function ChipGroup<T extends string>({
  values,
  selected,
  labels,
  scroll,
  onToggle,
}: {
  values: readonly T[];
  selected: readonly T[];
  labels?: Partial<Record<T, string>>;
  /** Keep to one quiet row that scrolls sideways instead of wrapping. */
  scroll?: boolean;
  onToggle: (value: T) => void;
}) {
  const chips = values.map((value) => (
    <FilterChip key={value} label={labels?.[value] ?? value} selected={selected.includes(value)} quiet={scroll} onPress={() => onToggle(value)} />
  ));
  if (scroll) {
    return (
      <ScrollRow>
        {chips}
      </ScrollRow>
    );
  }
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>{chips}</View>;
}
