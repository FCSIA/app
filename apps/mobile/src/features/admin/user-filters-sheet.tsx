import { View } from "react-native";
import { Button, ChipGroup, Sheet, Txt } from "@/components/ui";
import { spacing } from "@/lib/tokens";
import { USER_FILTER_KEYS, USER_FILTERS, type UserFilter, type UserFilters } from "~/apps/shared/admin-user-filters";

/** Narrows the people list. Picking two values in one group shows people who match either. */
export function UserFiltersSheet({ open, filters, onChange, onClose }: {
  open: boolean;
  filters: UserFilters;
  onChange: (filters: UserFilters) => void;
  onClose: () => void;
}) {
  function toggle(key: UserFilter, value: string) {
    const current = filters[key] ?? [];
    const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    const { [key]: _replaced, ...rest } = filters;
    onChange(next.length ? { ...rest, [key]: next } : rest);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Filter people" snapPoints={["85%"]} scrollable>
      {USER_FILTER_KEYS.map((key) => (
        <View key={key} style={{ gap: spacing.sm }}>
          <Txt variant="label">{USER_FILTERS[key].label}</Txt>
          <ChipGroup
            values={USER_FILTERS[key].options.map((option) => option.value)}
            labels={Object.fromEntries(USER_FILTERS[key].options.map((option) => [option.value, option.label]))}
            selected={filters[key] ?? []}
            onToggle={(value) => toggle(key, value)}
          />
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button title="Clear all" variant="secondary" style={{ flex: 1 }} disabled={!Object.keys(filters).length} onPress={() => onChange({})} />
        <Button title="Show people" style={{ flex: 1 }} onPress={onClose} />
      </View>
    </Sheet>
  );
}
