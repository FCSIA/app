import "react-native-gesture-handler";
import "../global.css";

import { Fragment, useEffect, useMemo } from "react";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { ConvexQueryCacheProvider } from "@/components/convex-query-cache-provider";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationTheme, useRouter, useSegments } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { LogBox, StatusBar, useWindowDimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { AppErrorBoundary, ScreenErrorBoundary } from "@/components/error-boundary";
import { LaunchAnimation } from "@/components/launch-animation";
import { AppLifecycle } from "@/components/app-lifecycle";
import { authClient } from "@/lib/auth-client";
import { ConnectionFrame } from "@/lib/connection";
import { convex } from "@/lib/convex";
import { useConvexAuth } from "@/lib/convex-react";
import { statusBarStyleForBackground } from "@/lib/status-bar-style";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { ToastProvider } from "@/components/ui";
import { clearOfflineCache } from "@/lib/offline-cache";
import { recordMobileFeedbackRoute } from "@/lib/feedback-route";
import { useLiveCurrentUser } from "@/lib/auth";
import { fonts, proseFonts } from "@/lib/tokens";
import { Onboarding } from '@/features/onboarding/onboarding';

// The opening animation takes over from the still launch image.
SplashScreen.preventAutoHideAsync().catch(() => {});

LogBox.ignoreLogs(["[RNScreens] SplitView is supported only for iOS"]);

const FONT_FILES = {
  [proseFonts.regular]: require("../assets/fonts/ia-compact/IACompact-Regular.ttf"),
  [proseFonts.semibold]: require("../assets/fonts/ia-compact/IACompact-SemiBold.ttf"),
  [fonts.regular]: require("../assets/fonts/WorkSans-Regular.ttf"),
  [fonts.medium]: require("../assets/fonts/WorkSans-Medium.ttf"),
  [fonts.semibold]: require("../assets/fonts/WorkSans-SemiBold.ttf"),
  [fonts.bold]: require("../assets/fonts/WorkSans-Bold.ttf"),
};

export const unstable_settings = { screenErrorBoundary: ScreenErrorBoundary };

function RootNavigator() {
  const { color, scheme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const backgroundColor = color("background");
  const foregroundColor = color("foreground");
  const barStyle = statusBarStyleForBackground(backgroundColor);

  // What shows behind a page while it slides. Left alone, it keeps the theme the
  // app opened with and flashes pale corners in dark mode.
  const navigationTheme = useMemo(() => {
    const base = scheme === "light" ? DefaultTheme : DarkTheme;
    return { ...base, colors: { ...base.colors, background: backgroundColor, card: backgroundColor, text: foregroundColor } };
  }, [backgroundColor, foregroundColor, scheme]);
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(backgroundColor).catch(() => {});
  }, [backgroundColor]);

  return (
    <NavigationTheme value={navigationTheme}>
      <StatusBar
        barStyle={barStyle}
        backgroundColor={backgroundColor}
        translucent={false}
      />
      <Stack
        // Open pages keep their old text sizes and clip the words when the
        // phone's text size changes, so each one is laid out again.
        screenLayout={({ children }) => <Fragment key={fontScale}>{children}</Fragment>}
        screenOptions={{
          headerShown: false,
          headerStyle: { backgroundColor },
          headerTintColor: foregroundColor,
          headerShadowVisible: false,
          contentStyle: { backgroundColor },
        }}
      />
    </NavigationTheme>
  );
}

/** Pages about you that open on top of the tabs. */
const SIGNED_IN_PAGES = new Set(["admin", "announcements", "courses", "feedback", "flex-friday", "route-finder", "settings", "snake", "wrapped"]);

function FeedbackRouteTracker() {
  const segments = useSegments();

  useEffect(() => {
    recordMobileFeedbackRoute(segments);
  }, [segments]);

  return null;
}

function SignInGate() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const router = useRouter();
  const page = useSegments()[0];

  useEffect(() => {
    if (isLoading || isAuthenticated || !page || !SIGNED_IN_PAGES.has(page)) return;
    if (router.canDismiss()) router.dismissAll();
    router.replace("/login");
  }, [isLoading, isAuthenticated, page, router]);

  return null;
}

function PasswordResetGate() {
  const user = useLiveCurrentUser();
  const router = useRouter();
  const segments = useSegments();
  const onPasswordPage = segments[0] === "change-password";

  useEffect(() => {
    if (!user) return;
    if (user.mustResetPassword && !onPasswordPage) {
      router.replace("/change-password");
    } else if (!user.mustResetPassword && onPasswordPage) {
      router.replace("/dashboard");
    }
  }, [onPasswordPage, router, user]);

  return null;
}

export default function Layout() {
  const [fontsLoaded, fontsError] = useFonts(FONT_FILES);
  useEffect(() => {
    void clearOfflineCache(true);
  }, []);

  // The still launch image stays up for this moment, so no text is drawn in another font first.
  if (!fontsLoaded && !fontsError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider
        statusBarTranslucent={false}
        navigationBarTranslucent={false}
      >
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <ConvexBetterAuthProvider client={convex} authClient={authClient}>
            <ConvexQueryCacheProvider>
              <ThemeProvider>
                <LaunchAnimation>
                  {/* Outside the sheets, so messages work inside them and show above them. */}
                  <ToastProvider>
                    <BottomSheetModalProvider>
                      <AppErrorBoundary>
                        <AppLifecycle />
                        <FeedbackRouteTracker />
                        <SignInGate />
                        <PasswordResetGate />
                        <ConnectionFrame>
                          <RootNavigator />
                        </ConnectionFrame>
                        <Onboarding />
                      </AppErrorBoundary>
                    </BottomSheetModalProvider>
                  </ToastProvider>
                </LaunchAnimation>
              </ThemeProvider>
            </ConvexQueryCacheProvider>
          </ConvexBetterAuthProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
