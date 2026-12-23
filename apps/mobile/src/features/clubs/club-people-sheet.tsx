import { useMemo, useState } from "react";
import { View } from "react-native";
import { Check } from "lucide-react-native";
import { Avatar, Button, PressableScale, Sheet, TextField, Txt } from "@/components/ui";
import type { ClubDetail } from "@/features/clubs/club-management-settings-screen";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { displayName } from "~/apps/shared/user-name";

/** Tick people off the club's list, with a search for long ones. */
export function ClubPeopleSheet({
  open,
  title,
  people,
  selectedIds,
  onChange,
  onClose,
}: {
  open: boolean;
  title: string;
  people: ClubDetail["directory"];
  selectedIds: Id<"users">[];
  onChange: (ids: Id<"users">[]) => void;
  onClose: () => void;
}) {
  const { color } = useTheme();
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    return people.filter((person) => `${displayName(person)} ${person.firstName} ${person.lastName}`.toLocaleLowerCase().includes(words));
  }, [people, query]);

  return (
    <Sheet open={open} onClose={onClose} title={title} snapPoints={["85%"]} scrollable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField accessibilityLabel="Search people" placeholder="Search people" autoCorrect={false} value={query} onChangeText={setQuery} />
        </View>
        <Button title="Done" onPress={onClose} />
      </View>
      <View>
        {matches.map((person) => {
          const selected = selectedIds.includes(person._id);
          const name = displayName(person);
          return (
            <PressableScale
              key={person._id}
              accessibilityRole="checkbox"
              accessibilityLabel={name}
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(selected ? selectedIds.filter((id) => id !== person._id) : [...selectedIds, person._id])}
              style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: spacing.md }}
            >
              <Avatar person={person} size={32} />
              <View style={{ flex: 1 }}>
                <Txt variant="label" numberOfLines={1}>{name}</Txt>
                <Txt variant="caption" tone="muted" numberOfLines={1}>{person.roleName ?? "Member"}</Txt>
              </View>
              {selected ? <Check size={19} strokeWidth={2.5} color={color("primary")} /> : null}
            </PressableScale>
          );
        })}
        {!matches.length ? <Txt>Nobody by that name.</Txt> : null}
      </View>
    </Sheet>
  );
}
