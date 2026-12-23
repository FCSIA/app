import { useDeferredValue, useState } from "react";
import { View } from "react-native";
import { endOfDay, startOfDay } from "date-fns";
import { Check } from "lucide-react-native";
import { Avatar, Button, ChipGroup, DateTimePicker, PressableScale, Sheet, TextField, Txt } from "@/components/ui";
import { useQuery } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { AUDIT_CATEGORIES, type AuditCategory } from "~/apps/shared/audit";
import { displayName } from "~/apps/shared/user-name";

export type AuditFilterState = {
  categories: AuditCategory[];
  person?: { id: string; name: string };
  action?: string;
  record?: { type: string; id: string; name: string };
  startAt?: number;
  endAt?: number;
};

export const NO_AUDIT_FILTERS: AuditFilterState = { categories: [] };
const CATEGORY_KEYS = Object.keys(AUDIT_CATEGORIES) as AuditCategory[];

/** Narrows the audit log by subject, person and dates. */
export function AuditFiltersSheet({ open, filters, onChange, onClose }: {
  open: boolean;
  filters: AuditFilterState;
  onChange: (filters: AuditFilterState) => void;
  onClose: () => void;
}) {
  const { color } = useTheme();
  const [personSearch, setPersonSearch] = useState("");
  const search = useDeferredValue(personSearch.trim());
  const people = useQuery(api.audit.events.suggestActors, open && search ? { search, limit: 5 } : "skip");

  return (
    <Sheet open={open} onClose={onClose} title="Filter activity" snapPoints={["85%"]} scrollable>
      <View style={{ gap: spacing.md }}>
        <Txt variant="label">About</Txt>
        <ChipGroup
          values={CATEGORY_KEYS}
          labels={AUDIT_CATEGORIES}
          selected={filters.categories}
          onToggle={(value) => onChange({
            ...filters,
            categories: filters.categories.includes(value) ? filters.categories.filter((item) => item !== value) : [...filters.categories, value],
          })}
        />
      </View>

      <View style={{ gap: spacing.md }}>
        <Txt variant="label">Done by</Txt>
        {filters.person ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Check size={16} color={color("primary")} strokeWidth={1.75} />
            <Txt style={{ flex: 1 }}>{filters.person.name}</Txt>
            <Button title="Remove" size="sm" variant="ghost" onPress={() => onChange({ ...filters, person: undefined })} />
          </View>
        ) : (
          <>
            <TextField
              accessibilityLabel="Find a person"
              placeholder="Name or school ID"
              density="compact"
              autoCorrect={false}
              value={personSearch}
              onChangeText={setPersonSearch}
            />
            {people?.map((person) => (
              <PressableScale
                key={person._id}
                onPress={() => {
                  onChange({ ...filters, person: { id: person._id, name: displayName(person) } });
                  setPersonSearch("");
                }}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm }}
              >
                <Avatar person={person} size={32} />
                <Txt style={{ flex: 1 }}>{displayName(person)}</Txt>
                <Txt variant="caption" tone="muted">{person.uniqueId}</Txt>
              </PressableScale>
            ))}
            {people && !people.length ? <Txt variant="caption" tone="muted">Nobody matches that.</Txt> : null}
          </>
        )}
      </View>

      <View style={{ gap: spacing.md }}>
        <Txt variant="label">When</Txt>
        <DateTimePicker
          label="From"
          placeholder="From any day"
          value={filters.startAt ? new Date(filters.startAt) : undefined}
          maximumDate={filters.endAt ? new Date(filters.endAt) : new Date()}
          onChange={(date) => onChange({ ...filters, startAt: startOfDay(date).getTime() })}
        />
        <DateTimePicker
          label="To"
          placeholder="To today"
          value={filters.endAt ? new Date(filters.endAt) : undefined}
          minimumDate={filters.startAt ? new Date(filters.startAt) : undefined}
          maximumDate={new Date()}
          onChange={(date) => onChange({ ...filters, endAt: endOfDay(date).getTime() })}
        />
      </View>

      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button title="Clear all" variant="secondary" style={{ flex: 1 }} onPress={() => onChange(NO_AUDIT_FILTERS)} />
        <Button title="Show activity" style={{ flex: 1 }} onPress={onClose} />
      </View>
    </Sheet>
  );
}
