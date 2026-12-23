import { StyleSheet, Text, type TextProps } from "react-native";
import { fontForWeight, MAX_FONT_SCALE, text } from "@/lib/tokens";
import { useTheme } from "@/lib/theme";

type TxtProps = TextProps & {
  variant?: keyof typeof text;
  tone?: "default" | "muted" | "primary" | "destructive" | "inverse";
};

const TONES = {
  default: "foreground",
  muted: "mutedForeground",
  primary: "primary",
  destructive: "destructive",
  inverse: "background",
} as const;

export function Txt({ variant = "body", tone = "default", style, ...props }: TxtProps) {
  const { color } = useTheme();
  const { fontWeight, ...look } = StyleSheet.flatten([text[variant], { color: color(TONES[tone]) }, style]);
  return <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: fontForWeight(fontWeight), ...look }} {...props} />;
}
