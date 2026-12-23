import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { WifiOff } from "lucide-react-native";
import { SafeAreaInsetsContext, SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "@/components/ui/typography";
import { useConvexConnectionState } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { useAppActive } from "@/lib/use-app-active";

// Waking the phone drops the connection for a moment; only a lasting drop is worth mentioning.
const GRACE_MS = 4000;

const DisconnectedContext = createContext(false);

/** Whether the app has been cut off from the school's server for more than a moment. */
export const useDisconnected = () => useContext(DisconnectedContext);

/** Puts one line above every page while the server can't be reached. */
export function ConnectionFrame({ children }: { children: ReactNode }) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const active = useAppActive();
  const { isWebSocketConnected } = useConvexConnectionState();
  const [noInternet, setNoInternet] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  const pageInsets = useMemo(() => (disconnected ? { ...insets, top: 0 } : insets), [disconnected, insets]);
  const message = noInternet ? "You’re offline" : "Can’t reach IA App. Trying again…";

  useEffect(() => NetInfo.addEventListener((state) => setNoInternet(state.isConnected === false)), []);

  useEffect(() => {
    if (isWebSocketConnected) setDisconnected(false);
    if (isWebSocketConnected || !active) return;
    const timer = setTimeout(() => setDisconnected(true), GRACE_MS);
    return () => clearTimeout(timer);
  }, [active, isWebSocketConnected]);

  useEffect(() => {
    if (disconnected) AccessibilityInfo.announceForAccessibility(message);
  }, [disconnected, message]);

  return (
    <DisconnectedContext value={disconnected}>
      <View style={{ flex: 1, backgroundColor: color("background") }}>
        {disconnected ? (
          <View
            accessible
            accessibilityLabel={message}
            style={{
              paddingTop: insets.top,
              paddingBottom: spacing.xs,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.xs,
            }}
          >
            <WifiOff color={color("mutedForeground")} size={14} />
            <Txt variant="caption" tone="muted">{message}</Txt>
          </View>
        ) : null}
        {/* Pages under the line don't also leave room for the status bar. Set by hand, because
            measuring gives no room at all while the app is still rising into place at launch. */}
        <SafeAreaProvider initialMetrics={initialWindowMetrics} style={{ flex: 1 }}>
          <SafeAreaInsetsContext value={pageInsets}>{children}</SafeAreaInsetsContext>
        </SafeAreaProvider>
      </View>
    </DisconnectedContext>
  );
}
