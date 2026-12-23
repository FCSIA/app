import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { ChevronDown, ChevronLeft, Search } from "lucide-react-native";
import { useInAppTabs } from "@/components/app-tabs-context";
import { Button, CompactSearchField, IconButton, PressableScale, TitleMenu, Txt, type TitleMenuProps } from "@/components/ui";
import { goBack } from "@/lib/open-page";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";

export type HeaderSearch = {
  value: string;
  onChange: (value: string) => void;
  /** What the box says while it is empty, such as "Search events". */
  placeholder: string;
};

// Every menu's values are its own; the header only passes them back.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type HeaderMenu = TitleMenuProps<any>;

type AppHeaderProps = {
  title?: string;
  subtitle?: string | null;
  /** Shown before the title. */
  leading?: ReactNode;
  action?: ReactNode;
  /** Turns the title into a drop-down of the page's views. */
  menu?: HeaderMenu;
  /** Adds a search button that swaps the title for a search box, so the box takes no room until it is wanted. */
  search?: HeaderSearch;
};

/** The top of a page: a tab gets a large title, and a page on top of the tabs gets a way back. */
export function AppHeader(props: AppHeaderProps) {
  return useInAppTabs() ? <TabHeader {...props} /> : <AppDetailHeader {...props} />;
}

/** Search takes over the header while it is open. */
function useHeaderSearch(search: HeaderSearch | undefined) {
  const [open, setOpen] = useState(false);
  if (!search) return { field: null, button: null };
  if (open || search.value) {
    const close = () => {
      search.onChange("");
      setOpen(false);
    };
    return {
      button: null,
      field: (
        <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <CompactSearchField
            accessibilityLabel={search.placeholder}
            containerStyle={{ flex: 1, width: undefined }}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus={open}
            placeholder={search.placeholder}
            returnKeyType="search"
            value={search.value}
            onChangeText={search.onChange}
            onClear={() => search.onChange("")}
          />
          <Button title="Cancel" accessibilityLabel="Cancel search" size="sm" variant="ghost" onPress={close} />
        </View>
      ),
    };
  }
  return { field: null, button: <IconButton icon={Search} label={search.placeholder} variant="ghost" onPress={() => setOpen(true)} /> };
}

function HeaderActions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, marginRight: -spacing.sm }}>{children}</View>;
}

function TabHeader({ title, subtitle, leading, action, menu, search }: AppHeaderProps) {
  const { field, button } = useHeaderSearch(search);
  if (field) return field;
  return (
    <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: leading ? spacing.md : spacing.sm }}>
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        {menu && menu.options.length > 1 ? (
          <TitleMenu {...menu} />
        ) : (
          <Txt variant="largeTitle" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={leading ? { fontSize: 22, lineHeight: 28 } : undefined}>
            {title ?? menu?.options[0]?.label}
          </Txt>
        )}
        {subtitle ? <Txt variant="caption" tone="muted" numberOfLines={1}>{subtitle}</Txt> : null}
      </View>
      <HeaderActions>
        {button}
        {action}
      </HeaderActions>
    </View>
  );
}

export function AppDetailHeader({
  title = "",
  subtitle,
  leading,
  action,
  menu,
  search,
  onTitlePress,
  titleAccessibilityLabel,
}: AppHeaderProps & {
  /** Makes the title a button, marked with a chevron, e.g. to switch channels. */
  onTitlePress?: () => void;
  titleAccessibilityLabel?: string;
}) {
  const { color } = useTheme();
  const { field, button } = useHeaderSearch(search);
  if (field) return field;
  const hasMenu = !!menu && menu.options.length > 1;
  // The open view is the title, so the page's own name moves to the line under it.
  const openView = hasMenu ? menu.options.find((option) => option.value === menu.value) : undefined;
  const caption = hasMenu
    ? [(openView?.title ?? openView?.label) === title ? null : title, subtitle].filter(Boolean).join(" · ")
    : subtitle;
  const titleBlock = (
    <>
      {hasMenu ? (
        <TitleMenu {...menu} size="section" />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Txt variant="section" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
          {onTitlePress ? <ChevronDown size={16} color={color("mutedForeground")} strokeWidth={1.75} /> : null}
        </View>
      )}
      {caption ? <Txt variant="caption" tone="muted" numberOfLines={1}>{caption}</Txt> : null}
    </>
  );

  return (
    <View style={{ width: "100%", minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <IconButton icon={ChevronLeft} label="Go back" onPress={goBack} />
      {leading}
      {onTitlePress && !hasMenu ? (
        <PressableScale
          accessibilityLabel={titleAccessibilityLabel ?? title}
          haptic={false}
          hitSlop={4}
          onPress={onTitlePress}
          style={{ minWidth: 0, flex: 1, minHeight: 44, justifyContent: "center", gap: 1 }}
        >
          {titleBlock}
        </PressableScale>
      ) : (
        <View style={{ minWidth: 0, flex: 1, gap: 1 }}>{titleBlock}</View>
      )}
      {button}
      {action}
    </View>
  );
}
