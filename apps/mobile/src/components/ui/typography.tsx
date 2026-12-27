import { StyleSheet, Text, type TextProps } from "react-native";
import { fontForWeight, MAX_FONT_SCALE, text } from "@/lib/tokens";
import { useTheme } from "@/lib/theme";

type TxtProps = TextProps & {
  /** Reading text such as messages and descriptive previews. */
  prose?: boolean;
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

export function Txt({ prose, variant = "body", tone = "default", style, ...props }: TxtProps) {
  const { color } = useTheme();
  const { fontWeight, ...look } = StyleSheet.flatten([text[variant], { color: color(TONES[tone]) }, style]);
  const fontFamily = fontForWeight(fontWeight, prose);
  return <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily, ...look }} {...props} />;
}
