import { useMemo } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import Svg, { Path, Rect } from "react-native-svg";
import { toQR } from "toqr";
import { radii } from "@/lib/tokens";

/** Blank modules around the code. Cameras need them to find it. */
const QUIET_ZONE = 4;
const MARK = require("../../assets/ia-orbit-default.png");

/** A scannable link. Always dark on white, whatever the theme. */
export function QrCode({ value, label, size = 176 }: { value: string; label: string; size?: number }) {
  const { path, box } = useMemo(() => {
    // Medium error correction leaves room for the mark in the middle.
    const modules = toQR(value, 2);
    const width = Math.sqrt(modules.length);
    let d = "";
    for (let index = 0; index < modules.length; index += 1) {
      if (modules[index]) d += `M${(index % width) + QUIET_ZONE} ${Math.floor(index / width) + QUIET_ZONE}h1v1h-1z`;
    }
    return { path: d, box: width + QUIET_ZONE * 2 };
  }, [value]);
  const mark = size * 0.15;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: size, height: size, alignSelf: "center", alignItems: "center", justifyContent: "center", borderRadius: radii.md, overflow: "hidden" }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} style={{ position: "absolute" }}>
        <Rect width={box} height={box} fill="#ffffff" />
        <Path d={path} fill="#c2410c" />
      </Svg>
      <View style={{ padding: 3, borderRadius: 7, backgroundColor: "#ffffff" }}>
        <Image source={MARK} style={{ width: mark, height: mark, borderRadius: 5 }} />
      </View>
    </View>
  );
}
