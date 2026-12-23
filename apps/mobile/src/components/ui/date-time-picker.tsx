import { useState } from "react";
import { Platform, View } from "react-native";
import DateTimePickerNative, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Clock } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Txt } from "@/components/ui/typography";
import { spacing } from "@/lib/tokens";

type DateTimePickerProps = {
  /** Stays beside the picked date, so two dates in one form can be told apart. */
  label?: string;
  value?: Date;
  onChange: (date: Date) => void;
  mode?: "date" | "time" | "datetime";
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
};

export function DateTimePicker({
  label,
  value,
  onChange,
  mode = "date",
  placeholder = "Select date",
  minimumDate,
  maximumDate,
}: DateTimePickerProps) {
  const [show, setShow] = useState(false);

  const onChangeNative = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === "android") setShow(false);
    if (selectedDate) onChange(selectedDate);
  };

  const isTimeOnly = mode === "time";
  const formattedValue = value
    ? format(
        value,
        isTimeOnly
          ? "h:mm a"
          : mode === "datetime"
            ? "MMM d, yyyy h:mm a"
            : "MMM d, yyyy",
      )
    : "";

  if (Platform.OS === "ios") {
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: 48,
          gap: spacing.sm,
        }}
      >
        {value === undefined && (
          <Button
            title={placeholder}
            variant="tertiary"
            icon={isTimeOnly ? Clock : CalendarIcon}
            onPress={() => onChange(new Date())}
            style={{ alignSelf: "flex-start" }}
          />
        )}
        {label && value !== undefined ? <Txt variant="label">{label}</Txt> : null}
        {(value !== undefined || show) && (
          <DateTimePickerNative
            accessibilityLabel={label}
            value={value || new Date()}
            mode={mode}
            display="compact"
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onChange={onChangeNative}
            style={{ flex: 1 }}
          />
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.xs }}>
      {label && value !== undefined ? <Txt variant="label">{label}</Txt> : null}
      <Button
        title={formattedValue || placeholder}
        variant="tertiary"
        icon={isTimeOnly ? Clock : CalendarIcon}
        onPress={() => setShow(true)}
        style={{ justifyContent: "flex-start", minHeight: 48 }}
      />
      {show && (
        <DateTimePickerNative
          value={value || new Date()}
          mode={mode}
          display="default"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={onChangeNative}
        />
      )}
    </View>
  );
}
