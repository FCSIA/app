import type { ReactNode } from "react";
import { View } from "react-native";
import { Redirect } from "expo-router";
import { SkeletonRows } from "@/components/ui";
import { useConvexAuth } from "@/lib/convex-react";
import { canAccessAdminWorkspace, useLiveCurrentUser, type AppUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function AdminRouteGuard({ allow = canAccessAdminWorkspace, children }: {
  /** Who may open the page; any staff member unless it says otherwise. */
  allow?: (user: AppUser | null | undefined) => boolean;
  children: ReactNode;
}) {
  const auth = useConvexAuth();
  const user = useLiveCurrentUser();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();

  if (auth.isLoading || (auth.isAuthenticated && user === undefined)) {
    return (
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Checking admin access"
        style={{
          flex: 1,
          paddingTop: insets.top + 72,
          paddingHorizontal: spacing.lg,
          backgroundColor: color("background"),
        }}
      >
        <SkeletonRows />
      </View>
    );
  }

  if (!auth.isAuthenticated) return <Redirect href="/login" />;
  if (!allow(user)) return <Redirect href="/dashboard" />;

  return children;
}
