import { useEffect } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Card } from "@/components/ui/card";
import { RowGroup } from "@/components/ui/row-group";
import { useTheme } from "@/lib/theme";
import { duration, layout, radii, rowInset, spacing } from "@/lib/tokens";

const ROW_PICTURE = 36;
/** Uneven, like real titles. */
const LINE_WIDTHS = ["68%", "52%", "74%", "46%"] as const;

export function Skeleton({ style }: { style?: ViewStyle }) {
  const { color } = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 0.7;
      return;
    }
    opacity.value = withRepeat(withTiming(1, { duration: duration.slow * 3 }), -1, true);
  }, [opacity, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(opacity.value, [0, 1], [0.55, 1]),
  }));

  return (
    <Animated.View
      style={[
        {
          height: 18,
          borderRadius: radii.md,
          backgroundColor: color("secondary"),
        },
        style,
        animatedStyle,
      ]}
    />
  );
}

/** Rows with a round picture and two lines, the shape of most lists in the app. */
export function SkeletonRows({ count = 6, picture = true }: { count?: number; picture?: boolean }) {
  return (
    <RowGroup inset={picture ? rowInset(ROW_PICTURE) : layout.cardPadding}>
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={{
            minHeight: layout.rowMinHeight,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            paddingHorizontal: layout.cardPadding,
            paddingVertical: layout.rowPadding,
          }}
        >
          {picture ? <Skeleton style={{ width: ROW_PICTURE, height: ROW_PICTURE, borderRadius: radii.pill }} /> : null}
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton style={{ width: LINE_WIDTHS[index % LINE_WIDTHS.length], height: 14 }} />
            {picture ? <Skeleton style={{ width: "38%", height: 11 }} /> : null}
          </View>
        </View>
      ))}
    </RowGroup>
  );
}

/** Posts: who it is from, then a title and a few lines. */
export function SkeletonPosts({ count = 3 }: { count?: number }) {
  return (
    <View style={{ gap: layout.groupGap }}>
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} style={{ flexDirection: "row", gap: spacing.md }}>
          <Skeleton style={{ width: 40, height: 40, borderRadius: radii.pill }} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton style={{ width: "42%", height: 11 }} />
            <Skeleton style={{ width: LINE_WIDTHS[index % LINE_WIDTHS.length], height: 16 }} />
            <Skeleton style={{ height: 12 }} />
            <Skeleton style={{ width: "80%", height: 12 }} />
          </View>
        </Card>
      ))}
    </View>
  );
}

/** One thing on its own page: a picture and name, then a card about it. */
export function SkeletonDetail() {
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Skeleton style={{ width: 48, height: 48, borderRadius: radii.pill }} />
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Skeleton style={{ width: "62%", height: 18 }} />
          <Skeleton style={{ width: "36%", height: 12 }} />
        </View>
      </View>
      <Card style={{ gap: spacing.md }}>
        {["100%", "92%", "96%", "54%"].map((width) => (
          <Skeleton key={width} style={{ width: width as `${number}%`, height: 13 }} />
        ))}
      </Card>
    </View>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <View style={{ gap: spacing.md }}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={{ gap: spacing.sm, padding: spacing.md }}>
          <Skeleton style={{ width: "45%" }} />
          <Skeleton style={{ height: 64, width: "100%" }} />
        </View>
      ))}
    </View>
  );
}
