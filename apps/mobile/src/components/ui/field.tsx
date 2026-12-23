import type { ReactNode } from "react";
import {
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Search, X } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { fonts, MAX_FONT_SCALE, radii, spacing } from "@/lib/tokens";

function FieldRoot({ children }: { children: ReactNode }) {
  return <View className="w-full gap-2">{children}</View>;
}

function FieldLabel({
  children,
  required,
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <Txt variant="label">
      {children}
      {required ? (
        <Txt variant="label" tone="destructive">
          {" *"}
        </Txt>
      ) : null}
    </Txt>
  );
}

function FieldDescription({ children }: { children: ReactNode }) {
  return (
    <Txt variant="caption" tone="muted">
      {children}
    </Txt>
  );
}

function FieldError({ children }: { children: ReactNode }) {
  return (
    <Txt accessibilityRole="alert" variant="caption" tone="destructive">
      {children}
    </Txt>
  );
}

export const Field = {
  Root: FieldRoot,
  Label: FieldLabel,
  Description: FieldDescription,
  Error: FieldError,
} as const;

type CompactSearchFieldProps = Omit<TextInputProps, "style"> & {
  accessibilityLabel: string;
  containerStyle?: StyleProp<ViewStyle>;
  onClear?: () => void;
};

export function CompactSearchField({
  accessibilityLabel,
  containerStyle,
  onClear,
  value,
  ...props
}: CompactSearchFieldProps) {
  const { color, cardBorder } = useTheme();
  const canClear = typeof value === "string" && value.length > 0 && !!onClear;

  return (
    <View
      className="w-full flex-row items-center"
      style={[
        {
          minHeight: 44,
          gap: spacing.sm,
          borderRadius: radii.pill,
          borderWidth: cardBorder,
          borderColor: color("border"),
          backgroundColor: color("secondary"),
          paddingLeft: spacing.lg,
          paddingRight: canClear ? spacing.xs : spacing.md,
        },
        containerStyle,
      ]}
    >
      <Search size={17} color={color("mutedForeground")} strokeWidth={1.75} />
      <TextInput
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        {...props}
        accessibilityLabel={accessibilityLabel}
        value={value}
        hitSlop={{ top: 2, bottom: 2 }}
        placeholderTextColor={color("mutedForeground")}
        selectionColor={color("primary")}
        className="min-w-0 flex-1 py-0 text-[15px]"
        style={{
          minHeight: 42,
          fontFamily: fonts.regular,
          color: color("foreground"),
        }}
      />
      {canClear ? (
        <PressableScale
          accessibilityLabel="Clear search"
          haptic={false}
          hitSlop={6}
          onPress={onClear}
          className="h-8 w-8 items-center justify-center rounded-full"
        >
          <X size={15} color={color("mutedForeground")} strokeWidth={1.75} />
        </PressableScale>
      ) : null}
    </View>
  );
}
