import { useEffect } from "react";
import { Image, View } from "react-native";
import { WifiOff } from "lucide-react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Empty } from "@/components/ui/empty";
import { iaOrbitForTheme } from "@/components/ui/ia-orbit";
import { useDisconnected } from "@/lib/connection";
import { useTheme } from "@/lib/theme";

const SIZES = { sm: 48, md: 64, lg: 88 };

/** The school's phoenix, breathing slowly while something loads. */
export function IaLoadingMark({ size = "md" }: { size?: keyof typeof SIZES }) {
  const { name } = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.4, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [opacity, reduceMotion]);

  const breathing = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={breathing}>
      <Image source={iaOrbitForTheme(name)} resizeMode="contain" style={{ width: SIZES[size], height: SIZES[size], borderRadius: SIZES[size] * 0.225 }} />
    </Animated.View>
  );
}

/** Fills the page until it knows what to show, and says so when it can't find out. */
export function ScreenLoader() {
  const { color } = useTheme();
  const disconnected = useDisconnected();
  return (
    <View style={{ flex: 1, backgroundColor: color("background"), alignItems: "center", justifyContent: "center" }}>
      {disconnected ? (
        <Empty icon={WifiOff} title="Can’t load this yet" body="It opens by itself once you’re connected." />
      ) : (
        <IaLoadingMark />
      )}
    </View>
  );
}
