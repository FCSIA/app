import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, useReducedMotion } from "react-native-reanimated";
import { Check, ChevronDown } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

export type TitleMenuOption<T extends string = string> = {
  value: T;
  label: string;
  /** What the page is called while this is open, when that differs from its name in the list. */
  title?: string;
};

export type TitleMenuProps<T extends string = string> = {
  options: readonly TitleMenuOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Says what the list switches, for people using VoiceOver. */
  label?: string;
};

const MENU_WIDTH = 232;

/** A page's title that drops down to the page's other views, so they need no row of their own. A chip is for a second choice beside it. */
export function TitleMenu<T extends string>({ options, value, onChange, label = "Switch view", size = "large" }: TitleMenuProps<T> & { size?: "large" | "section" | "chip" }) {
  const { color, scheme, cardBorder } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const anchor = useRef<View>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const current = options.find((option) => option.value === value) ?? options[0];
  if (!current) return null;
  const title = current.title ?? current.label;

  function open() {
    anchor.current?.measureInWindow((x, y, _width, anchorHeight) => {
      setPlace({ left: Math.max(spacing.md, Math.min(x - spacing.xs, width - MENU_WIDTH - spacing.md)), top: y + anchorHeight + spacing.xs });
    });
  }

  return (
    <>
      <View ref={anchor} collapsable={false} style={{ alignSelf: "flex-start", maxWidth: "100%" }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={label}
          accessibilityState={{ expanded: place !== null }}
          hitSlop={8}
          onPress={open}
          style={[
            { flexDirection: "row", alignItems: "center", gap: size === "large" ? 6 : 4 },
            size === "chip" ? { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: color("secondary") } : null,
          ]}
        >
          <Txt variant={size === "large" ? "largeTitle" : size === "chip" ? "label" : "section"} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
          <ChevronDown size={size === "large" ? 22 : 16} color={color("mutedForeground")} strokeWidth={1.75} />
        </PressableScale>
      </View>
      <Modal visible={place !== null} transparent animationType="none" statusBarTranslucent onRequestClose={() => setPlace(null)}>
        <Pressable accessibilityLabel="Close menu" onPress={() => setPlace(null)} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />
        {place ? (
          <Animated.View
            accessibilityViewIsModal
            entering={reduceMotion ? undefined : FadeIn.duration(140).easing(Easing.out(Easing.quad))}
            style={{
              position: "absolute",
              left: place.left,
              top: place.top,
              width: MENU_WIDTH,
              maxHeight: height - place.top - 60,
              overflow: "hidden",
              borderRadius: radii.lg,
              borderWidth: cardBorder,
              borderColor: color("border"),
              backgroundColor: color(scheme === "dark" ? "secondary" : "card"),
              boxShadow: "0 12px 32px rgba(0,0,0,0.28)",
            }}
          >
            <ScrollView bounces={false} contentContainerStyle={{ paddingVertical: spacing.sm }}>
              {options.map((option) => {
                const selected = option.value === current.value;
                return (
                  <PressableScale
                    key={option.value}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                    accessibilityLabel={option.label}
                    haptic
                    onPress={() => {
                      setPlace(null);
                      if (!selected) onChange(option.value);
                    }}
                    style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg }}
                  >
                    <Txt numberOfLines={1} style={{ flex: 1, fontWeight: selected ? "600" : "400" }}>{option.label}</Txt>
                    {selected ? <Check size={18} color={color("primary")} strokeWidth={2} /> : null}
                  </PressableScale>
                );
              })}
            </ScrollView>
          </Animated.View>
        ) : null}
      </Modal>
    </>
  );
}
