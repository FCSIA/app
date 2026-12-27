import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";

export const TAB_BAR_FADE_HEIGHT = spacing.lg;

/** Blends the scroll edge into the opaque space reserved for the native glass bar. */
export function AppTabBarFade({ bottom }: { bottom: number }) {
  const { color } = useTheme();
  const background = color("background");
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.fade, { bottom }]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="tabEdge" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={background} stopOpacity={0} />
            <Stop offset="100%" stopColor={background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tabEdge)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: "absolute",
    left: 0,
    right: 0,
    height: TAB_BAR_FADE_HEIGHT,
  },
});
