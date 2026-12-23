import { useState, type Ref } from "react";
import { Eye, EyeOff } from "lucide-react-native";
import { TextInput, View, type BlurEvent, type FocusEvent, type TextInputProps } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useSheetInput } from "@/components/ui/sheet-input-context";
import { useTheme } from "@/lib/theme";
import { fonts, MAX_FONT_SCALE, radii } from "@/lib/tokens";

type FieldDensity = "compact" | "default";
type FieldState = "default" | "invalid";

type TextFieldProps = TextInputProps & {
  density?: FieldDensity;
  state?: FieldState;
  ref?: Ref<TextInput>;
};

export function TextField({
  density = "default",
  state = "default",
  ref,
  ...props
}: TextFieldProps) {
  const { color } = useTheme();
  const withinSheet = useSheetInput();
  const { style, multiline, onFocus, onBlur, ...inputProps } = props;
  const [focused, setFocused] = useState(false);
  const compact = density === "compact";
  const Input = withinSheet ? BottomSheetTextInput : TextInput;
  return (
    <Input
      ref={ref as never}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      placeholderTextColor={color("mutedForeground")}
      selectionColor={color("primary")}
      multiline={multiline}
      aria-invalid={state === "invalid"}
      style={[
        {
          minHeight: compact ? 40 : 48,
          borderRadius: multiline ? radii.md : radii.pill,
          borderWidth: 1,
          borderColor:
            state === "invalid" ? color("destructive") : focused ? color("primary") : color("input"),
          backgroundColor: color("card"),
          color: color("foreground"),
          paddingHorizontal: multiline ? 14 : compact ? 16 : 18,
          paddingVertical: multiline ? (compact ? 10 : 12) : 0,
          fontFamily: fonts.regular,
          fontSize: 15,
          textAlignVertical: multiline ? "top" : "center",
        },
        style,
      ]}
      {...inputProps}
      onFocus={(event: FocusEvent) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event: BlurEvent) => {
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
}

/** A password box with a button that shows what has been typed. */
export function PasswordField({ style, ...props }: Omit<TextFieldProps, "secureTextEntry" | "multiline">) {
  const { color } = useTheme();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <View style={{ justifyContent: "center" }}>
      <TextField
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        {...props}
        secureTextEntry={!visible}
        style={[{ paddingRight: 48 }, style]}
      />
      <PressableScale
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        haptic={false}
        onPress={() => setVisible((current) => !current)}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          right: 0,
          width: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon size={18} color={color("mutedForeground")} strokeWidth={1.75} />
      </PressableScale>
    </View>
  );
}
