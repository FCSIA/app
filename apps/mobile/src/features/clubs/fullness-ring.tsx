import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "@/lib/theme";

const SIZE = 16;
const STROKE = 2.5;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** Fills up as a club nears its member limit. The count beside it says the same in words. */
export function FullnessRing({ members, limit }: { members: number; limit: number }) {
  const { color } = useTheme();
  const filled = limit > 0 ? Math.min(1, members / limit) : 1;
  return (
    <View accessible={false} style={{ width: SIZE, height: SIZE, transform: [{ rotate: "-90deg" }] }}>
      <Svg width={SIZE} height={SIZE}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={color("border")} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={color("mutedForeground")}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${LENGTH * filled} ${LENGTH}`}
          fill="none"
        />
      </Svg>
    </View>
  );
}
