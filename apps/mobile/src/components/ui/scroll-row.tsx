import { useState, type ReactNode } from "react";
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";

const FADE_WIDTH = 40;

/** A row that scrolls sideways to the screen's edges, fading out on whichever side has more to see. */
export function ScrollRow({ children }: { children: ReactNode }) {
  const [size, setSize] = useState({ row: 0, content: 0 });
  const [edges, setEdges] = useState({ start: true, end: false });
  const overflows = size.content > size.row + 1;

  function onScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = nativeEvent.contentOffset.x;
    const start = x <= 4;
    const end = x >= size.content - size.row - 4;
    if (start !== edges.start || end !== edges.end) setEdges({ start, end });
  }

  return (
    <View style={{ marginHorizontal: -spacing.lg }} onLayout={({ nativeEvent: { layout } }) => setSize((current) => ({ ...current, row: layout.width }))}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={onScroll}
        onContentSizeChange={(content) => setSize((current) => ({ ...current, content }))}
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      >
        {children}
      </ScrollView>
      {overflows && !edges.start ? <Fade side="left" /> : null}
      {overflows && !edges.end ? <Fade side="right" /> : null}
    </View>
  );
}

function Fade({ side }: { side: "left" | "right" }) {
  const { color } = useTheme();
  const solid = color("background");
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        [side]: 0,
        width: FADE_WIDTH,
        experimental_backgroundImage: `linear-gradient(to ${side}, ${clear(solid)}, ${solid})`,
      }}
    />
  );
}

/** The same color with nothing showing, so the fade never passes through grey. */
function clear(hsl: string) {
  return hsl.replace(/^hsl\(/, "hsla(").replace(/\)$/, hsl.includes(",") ? ", 0)" : " / 0)");
}
