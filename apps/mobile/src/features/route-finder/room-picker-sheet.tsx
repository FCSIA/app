import { useState } from "react";
import { View } from "react-native";
import { Check } from "lucide-react-native";
import { CompactSearchField, PressableScale, Sheet, Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { searchRooms, type RoomOption } from "~/apps/shared/route-finder/room-search";
import { labelFor } from "~/apps/shared/route-finder/router";

/** One searchable list of every room in the building; small typos don't matter. */
export function RoomPickerSheet({
  open,
  title,
  value,
  onChange,
  onClose,
}: {
  open: boolean;
  title: string;
  value: RoomOption | null;
  onChange: (room: RoomOption) => void;
  onClose: () => void;
}) {
  const { color } = useTheme();
  const [query, setQuery] = useState("");
  const matches = open ? searchRooms(query) : [];

  function close() {
    setQuery("");
    onClose();
  }
  function pick(room: RoomOption) {
    onChange(room);
    close();
  }

  return (
    <Sheet open={open} onClose={close} title={title} snapPoints={["85%"]} scrollable>
      <CompactSearchField
        accessibilityLabel="Search rooms"
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Room number or name"
        returnKeyType="done"
        value={query}
        onChangeText={setQuery}
        onClear={() => setQuery("")}
        onSubmitEditing={(event) => {
          // The list can be a keystroke behind; what was typed is what counts.
          const typed = event.nativeEvent.text.trim();
          const [best] = typed ? searchRooms(typed) : [];
          if (best) pick(best);
        }}
      />
      {matches.length === 0 ? (
        <Txt tone="muted" style={{ paddingVertical: spacing.lg }}>No rooms match “{query.trim()}”.</Txt>
      ) : (
        <View>
          {matches.map((room) => {
            const selected = value?.room === room.room && value.floor === room.floor;
            return (
              <PressableScale
                key={`${room.floor}:${room.room}`}
                accessibilityLabel={`${labelFor(room.room, room.floor)}, floor ${room.floor}`}
                accessibilityState={{ selected }}
                haptic={false}
                onPress={() => pick(room)}
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                  borderBottomWidth: 1,
                  borderBottomColor: color("border"),
                }}
              >
                <Txt numberOfLines={1} style={{ flex: 1, fontWeight: selected ? "700" : "500" }}>
                  {labelFor(room.room, room.floor)}
                </Txt>
                <Txt variant="caption" tone="muted">Floor {room.floor}</Txt>
                {selected ? <Check size={16} color={color("primary")} strokeWidth={2.4} /> : null}
              </PressableScale>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}
