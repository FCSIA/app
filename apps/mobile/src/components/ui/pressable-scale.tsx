import type { ReactNode } from "react";
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { tapLight } from "@/lib/haptics";

type PressableScaleProps = Omit<PressableProps, "style"> & {
  children: ReactNode;
  haptic?: boolean;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_IN = { duration: 70, easing: Easing.out(Easing.cubic) };
const PRESS_OUT = { duration: 110, easing: Easing.out(Easing.cubic) };

/** A button that dips while it's held. */
export function PressableScale({
  children,
  haptic = true,
  scaleTo = 0.985,
  onPressIn,
  onPressOut,
  onPress,
  style,
  ...props
}: PressableScaleProps) {
  const reduceMotion = useReducedMotion();
  const held = useSharedValue(0);
  // The animated style wins over the button's own, so a faded button has to stay faded in here.
  const { opacity = 1 } = StyleSheet.flatten(style) ?? {};
  const rest = typeof opacity === "number" ? opacity : 1;
  const dip = useAnimatedStyle(() => ({
    opacity: rest * (1 - 0.24 * held.value),
    transform: [{ scale: reduceMotion ? 1 : 1 - (1 - scaleTo) * held.value }],
  }), [reduceMotion, rest, scaleTo]);

  return (
    <AnimatedPressable
      accessibilityRole={props.accessibilityRole ?? "button"}
      onPressIn={(event) => {
        held.value = withTiming(1, PRESS_IN);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        held.value = withTiming(0, PRESS_OUT);
        onPressOut?.(event);
      }}
      onPress={(event) => {
        // The phone reports the release late, after a tap that opens a page has
        // started drawing it, which would leave the button dimmed until then.
        held.value = withTiming(0, PRESS_OUT);
        if (haptic) void tapLight();
        onPress?.(event);
      }}
      style={[style, dip]}
      {...props}
    >
      {children}
    </AnimatedPressable>
  );
}
