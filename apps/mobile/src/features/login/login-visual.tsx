import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "@/lib/theme";

// The front of the school in grey, made from the website's sign-in photo
// (apps/web/public/images/login-campus-columns.webp).
const SCHOOL = require("../../../assets/login-school.jpg");

/** The front of the school, fading into the page below it. */
export function LoginVisual({ height }: { height: number }) {
  const { color } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const background = color("background");

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setSize(event.nativeEvent.layout)}
      style={{ height: Math.round(height), overflow: "hidden" }}
    >
      {/* Ends a point early so no sliver of photo shows under the fade. */}
      <Image source={SCHOOL} contentFit="cover" contentPosition="top" style={[StyleSheet.absoluteFill, { bottom: 1 }]} />
      <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity={0.45} />
            <Stop offset="0.22" stopColor="#000" stopOpacity={0} />
            <Stop offset="0.55" stopColor={background} stopOpacity={0} />
            <Stop offset="0.8" stopColor={background} stopOpacity={0.75} />
            <Stop offset="1" stopColor={background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={size.width} height={size.height} fill="url(#fade)" />
      </Svg>
    </View>
  );
}
