import {
  ScrollView,
  View,
  useWindowDimensions,
  type ScrollViewProps,
} from "react-native";
import { ChevronLeft } from "lucide-react-native";
import type { ReactNode, Ref } from "react";
import { AppDetailHeader, AppHeader } from "@/components/app-header";
import { useBottomSpace, useInAppTabs, usePageInsets } from "@/components/app-tabs-context";
import { IconButton } from "@/components/ui/icon-button";
import { goBack } from "@/lib/open-page";
import { useTheme } from "@/lib/theme";
import { layout, spacing } from "@/lib/tokens";

export { AppDetailHeader };

export type ScreenProps = ScrollViewProps & {
  title?: string;
  subtitle?: string;
  navigation?: ReactNode;
  header?: ReactNode;
  ref?: Ref<ScrollView>;
};

type ComposedScreenProps = Omit<ScreenProps, "contentContainerStyle"> & {
  contentContainerStyle?: ScreenProps["contentContainerStyle"];
};

export function Screen({
  title,
  subtitle,
  navigation,
  header,
  children,
  contentContainerStyle,
  ref,
  ...props
}: ScreenProps) {
  const { color } = useTheme();
  const { top } = usePageInsets();
  const bottomSpace = useBottomSpace();
  const inTabs = useInAppTabs();
  return (
    <View style={{ flex: 1, backgroundColor: color("background"), paddingTop: top }}>
      <ScrollView
        ref={ref}
        contentContainerStyle={[
          {
            width: "100%",
            maxWidth: 760,
            alignSelf: "center",
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: bottomSpace + spacing.xl,
            gap: layout.pageGap,
          },
          contentContainerStyle,
        ]}
        {...props}
      >
        {navigation === undefined && !header && !title ? <AppBackHeader /> : navigation}
        {header}
        {title ? (
          inTabs ? (
            <AppHeader title={title} subtitle={subtitle} />
          ) : (
            <AppDetailHeader title={title} subtitle={subtitle} />
          )
        ) : null}
        {children}
      </ScrollView>
    </View>
  );
}

export function FeedScreen({
  contentContainerStyle,
  ...props
}: ComposedScreenProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 768;

  return (
    <Screen
      contentContainerStyle={[
        {
          maxWidth: wide ? 880 : 720,
          paddingHorizontal: wide ? spacing.xl : spacing.lg,
          paddingTop: wide ? spacing.lg : spacing.sm,
        },
        contentContainerStyle,
      ]}
      {...props}
    />
  );
}

export function FormScreen({
  contentContainerStyle,
  ...props
}: ComposedScreenProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 768;

  return (
    <Screen
      contentContainerStyle={[
        {
          maxWidth: 640,
          paddingHorizontal: wide ? spacing.xl : spacing.lg,
          paddingTop: wide ? spacing.lg : spacing.sm,
        },
        contentContainerStyle,
      ]}
      {...props}
    />
  );
}

export function AppBackHeader({
  forceVisible = false,
}: {
  forceVisible?: boolean;
}) {
  const inTabs = useInAppTabs();

  if (inTabs && !forceVisible) return null;

  return (
    <View style={{ alignSelf: "flex-start" }}>
      <IconButton icon={ChevronLeft} label="Go back" onPress={goBack} />
    </View>
  );
}
