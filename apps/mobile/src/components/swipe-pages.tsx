import { useRef, useState, type ReactNode } from "react";
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useBottomSpace, usePageInsets } from "@/components/app-tabs-context";
import type { TitleMenuProps } from "@/components/ui/title-menu";
import { useTheme } from "@/lib/theme";
import { layout, spacing } from "@/lib/tokens";

export type SwipePage = { id: string; title: string; content: ReactNode };

const COLUMN = { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: spacing.lg } as const;

/** Side-by-side pages under a fixed header: swipe left and right, or pick one from the title. */
export function SwipePages({ header, pages, footer, initialId }: {
  /** Draws the header around the menu that switches pages; it becomes the page's title. */
  header: (menu: TitleMenuProps) => ReactNode;
  pages: readonly SwipePage[];
  /** Stays below every page, such as a Save button for changes made on any of them. */
  footer?: ReactNode;
  /** Opens on this page instead of the first one. */
  initialId?: string;
}) {
  const { color } = useTheme();
  const { top } = usePageInsets();
  const bottomSpace = useBottomSpace();
  const reduceMotion = useReducedMotion();
  const pager = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [currentId, setCurrentId] = useState(initialId ?? pages[0]?.id);
  const index = Math.max(0, pages.findIndex(({ id }) => id === currentId));

  function settle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    const { targetContentOffset, contentOffset } = event.nativeEvent;
    const page = pages[Math.round((targetContentOffset ?? contentOffset).x / width)];
    if (page) setCurrentId(page.id);
  }

  return (
    <View style={{ flex: 1, backgroundColor: color("background"), paddingTop: top }}>
      <View style={[COLUMN, { paddingTop: spacing.sm, paddingBottom: spacing.sm }]}>
        {header({
          label: "Switch page",
          options: pages.map(({ id, title }) => ({ value: id, label: title })),
          value: pages[index]?.id ?? "",
          onChange: (id) => {
            setCurrentId(id);
            pager.current?.scrollTo({ x: pages.findIndex((page) => page.id === id) * width, animated: !reduceMotion });
          },
        })}
      </View>
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          // Stay on the same page when the width or the set of pages changes.
          onContentSizeChange={() => pager.current?.scrollTo({ x: index * width, animated: false })}
          onScrollEndDrag={settle}
          onMomentumScrollEnd={settle}
          style={{ flex: 1 }}
        >
          {width
            ? pages.map((page, position) => (
                <ScrollView
                  key={page.id}
                  style={{ width }}
                  // A page that fits stays still, so it doesn't feel like more is hidden below.
                  alwaysBounceVertical={false}
                  automaticallyAdjustKeyboardInsets
                  keyboardShouldPersistTaps="handled"
                  accessibilityElementsHidden={position !== index}
                  importantForAccessibility={position === index ? "auto" : "no-hide-descendants"}
                  contentContainerStyle={[COLUMN, { paddingTop: spacing.sm, paddingBottom: (footer ? 0 : bottomSpace) + spacing.xl, gap: layout.pageGap }]}
                >
                  {page.content}
                </ScrollView>
              ))
            : null}
        </ScrollView>
        {/* On the first page, a swipe from the edge goes back instead of pulling the pages. */}
        {index === 0 ? <View collapsable={false} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 20 }} /> : null}
      </View>
      {footer ? (
        <View style={[COLUMN, { paddingTop: spacing.md, paddingBottom: bottomSpace + spacing.md, borderTopWidth: 1, borderTopColor: color("border") }]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}
