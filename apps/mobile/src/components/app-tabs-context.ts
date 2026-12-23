import { createContext, use } from "react";
import { useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";

/** The floating tab bar, above the home indicator. */
const TAB_BAR_HEIGHT = 58;

/**
 * The phone's own margins for a screen that is one of the tabs, or null for any
 * other screen. Tabs have a large title and the tab bar; screens stacked on top
 * of them go back instead. Context rather than the current route, because a
 * screen underneath keeps rendering while another one is on top of it.
 */
export const AppTabsContext = createContext<EdgeInsets | null>(null);

export function useInAppTabs() {
  return use(AppTabsContext) !== null;
}

/**
 * The space the clock and home indicator take up. Each native tab measures its
 * own margins and reports zero after a cold start, which puts its title under
 * the clock, so tabs use what was measured around the whole tab bar.
 */
export function usePageInsets() {
  const own = useSafeAreaInsets();
  return use(AppTabsContext) ?? own;
}

/** The space a page leaves at its end, so its last row clears the tab bar and home indicator. */
export function useBottomSpace() {
  return usePageInsets().bottom + (useInAppTabs() ? TAB_BAR_HEIGHT : 0);
}
