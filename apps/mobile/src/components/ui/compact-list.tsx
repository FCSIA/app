import { Children, Fragment, createContext, use, useState, type ReactNode } from "react";
import {
  Pressable,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { ChevronRight, type LucideIcon } from "lucide-react-native";
import { Divider } from "@/components/ui/layout";
import { Txt } from "@/components/ui/typography";
import { joinClassNames } from "@/lib/class-names";
import { useTheme } from "@/lib/theme";
import { densityMetrics, MAX_FONT_SCALE, type Density } from "@/lib/tokens";

export type CompactListItemState =
  | "default"
  | "selected"
  | "unread"
  | "disabled"
  | "destructive";

type CompactListProps = ViewProps & {
  density?: Density;
  separation?: "none" | "full" | "leading";
  /** Width of the leading media when separators align with the text. */
  leadingWidth?: number;
};

type CompactListSectionHeaderProps = ViewProps & {
  title: string;
  count?: number;
  action?: ReactNode;
  density?: Density;
};

type CompactListItemBaseProps = Omit<
  PressableProps,
  "children" | "disabled" | "style"
> & {
  title: string;
  detail?: string;
  trailing?: ReactNode;
  /** Metadata beside the title leaves the full width below for the preview. */
  titleMeta?: ReactNode;
  /** A press opens another screen or a detail view. */
  navigation?: boolean;
  state?: CompactListItemState;
  density?: Density;
  style?: StyleProp<ViewStyle>;
  titleNumberOfLines?: number;
  detailNumberOfLines?: number;
};

type CompactListItemLeadingProps =
  | { icon?: LucideIcon; leading?: never }
  | { icon?: never; leading?: ReactNode };

export type CompactListItemProps = CompactListItemBaseProps &
  CompactListItemLeadingProps;

const CompactListDensityContext = createContext<Density>("compact");

export function CompactList({
  density = "compact",
  separation = "none",
  leadingWidth,
  children,
  className,
  ...props
}: CompactListProps) {
  const items = Children.toArray(children);
  const metrics = densityMetrics[density];
  const leadingInset =
    metrics.horizontalInset + (leadingWidth ?? metrics.iconSize) + metrics.contentGap;

  return (
    <CompactListDensityContext value={density}>
      <View
        accessibilityRole="list"
        className={joinClassNames("w-full", className)}
        {...props}
      >
        {items.map((child, index) => (
          <Fragment key={getChildKey(child, index)}>
            {index > 0 && separation !== "none" ? (
              <Divider
                style={{
                  marginStart: separation === "leading" ? leadingInset : metrics.horizontalInset,
                  marginEnd: metrics.horizontalInset,
                }}
              />
            ) : null}
            {child}
          </Fragment>
        ))}
      </View>
    </CompactListDensityContext>
  );
}

export function CompactListSectionHeader({
  title,
  count,
  action,
  density,
  className,
  style,
  ...props
}: CompactListSectionHeaderProps) {
  const inheritedDensity = use(CompactListDensityContext);
  const metrics = densityMetrics[density ?? inheritedDensity];

  return (
    <View
      accessibilityRole="header"
      className={joinClassNames(
        "flex-row items-center justify-between",
        className,
      )}
      style={[
        {
          minHeight: metrics.sectionHeaderHeight,
          paddingHorizontal: metrics.horizontalInset,
          gap: metrics.contentGap,
        },
        style,
      ]}
      {...props}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <Txt variant="overline" tone="muted" numberOfLines={1}>
          {title}
        </Txt>
        {count !== undefined ? (
          <Txt variant="caption" tone="muted">
            {count}
          </Txt>
        ) : null}
      </View>
      {action}
    </View>
  );
}

export function CompactListItem({
  icon: Icon,
  leading,
  title,
  detail,
  trailing,
  titleMeta,
  navigation = false,
  state = "default",
  density,
  style,
  titleNumberOfLines = 1,
  detailNumberOfLines = 1,
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  className,
  ...props
}: CompactListItemProps) {
  const { color, name } = useTheme();
  const { fontScale } = useWindowDimensions();
  // NativeWind drops function styles, so the pressed look is tracked here.
  const [pressed, setPressed] = useState(false);
  const inheritedDensity = use(CompactListDensityContext);
  const resolvedDensity = density ?? inheritedDensity;
  const metrics = densityMetrics[resolvedDensity];
  // Keep multi-line previews aligned even when only some titles have metadata.
  const multilinePreview = detailNumberOfLines > 1;
  const titleLineHeight = multilinePreview ? 18 : resolvedDensity === "comfortable" ? 22 : 20;
  const isDisabled = state === "disabled";
  const isSelected = state === "selected";
  const isUnread = state === "unread";
  const isDestructive = state === "destructive";
  const isInteractive = Boolean(onPress || onLongPress);
  const interactionInset = Math.max(
    0,
    (metrics.touchTarget - metrics.rowMinHeight) / 2,
  );
  const foregroundColor = isDestructive
    ? color("destructive")
    : isDisabled
      ? color("mutedForeground")
      : color("foreground");
  const selectedBackground = isSelected ? color("accent") : "transparent";
  const resolvedAccessibilityLabel = accessibilityLabel ?? (isUnread ? [title, detail, "Unread"].filter(Boolean).join(", ") : undefined);
  const resolvedAccessibilityState = {
    ...accessibilityState,
    ...(isDisabled ? { disabled: true } : {}),
    ...(isSelected ? { selected: true } : {}),
  };
  const content = (
    <>
      {isSelected ? (
        <View
          accessibilityElementsHidden
          className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full"
          style={{ backgroundColor: color("primary") }}
        />
      ) : null}
      {Icon ? (
        <Icon
          size={metrics.iconSize}
          color={foregroundColor}
          strokeWidth={isUnread ? 2.25 : 1.75}
        />
      ) : (
        leading
      )}
      <View className="min-w-0 flex-1">
        <View className="min-w-0 flex-row items-start gap-2">
          <Txt
            variant="body"
            numberOfLines={titleNumberOfLines}
            style={{
              flexShrink: 1,
              color: foregroundColor,
              fontWeight: isSelected || isUnread ? "600" : "500",
              lineHeight: titleLineHeight,
            }}
          >
            {title}
          </Txt>
          {isUnread ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="shrink-0 justify-center"
              // As tall as one line, so the dot stays on the first line of a title that wraps.
              style={{ height: titleLineHeight * Math.min(fontScale, MAX_FONT_SCALE) }}
            >
              <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color("primary") }} />
            </View>
          ) : null}
          {titleMeta ? <View style={{ marginStart: "auto" }}>{titleMeta}</View> : null}
        </View>
        {detail ? (
          <Txt
            prose
            variant={multilinePreview ? "caption" : "label"}
            tone="muted"
            numberOfLines={detailNumberOfLines}
            style={{ fontWeight: "400" }}
          >
            {detail}
          </Txt>
        ) : null}
      </View>
      {trailing}
      {navigation && onPress && !isDisabled ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="shrink-0"
        >
          <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} />
        </View>
      ) : null}
    </>
  );
  const baseStyle: StyleProp<ViewStyle> = [
    {
      minHeight: metrics.rowMinHeight,
      paddingHorizontal: metrics.horizontalInset,
      paddingVertical: metrics.verticalGap,
      gap: metrics.contentGap,
      borderRadius: metrics.radius,
      borderWidth: isSelected && name === "high-contrast" ? 1 : 0,
      borderColor: color("border"),
      backgroundColor: selectedBackground,
      opacity: isDisabled ? 0.5 : 1,
    },
    multilinePreview && detail ? { alignItems: "flex-start" } : undefined,
    style,
  ];

  if (!isInteractive) {
    return (
      <View
        accessibilityRole={accessibilityRole}
        accessibilityLabel={resolvedAccessibilityLabel}
        accessibilityState={resolvedAccessibilityState}
        className={joinClassNames("relative flex-row items-center", className)}
        style={baseStyle}
        {...props}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole={accessibilityRole ?? "button"}
      accessibilityLabel={resolvedAccessibilityLabel}
      accessibilityState={resolvedAccessibilityState}
      disabled={isDisabled}
      hitSlop={hitSlop ?? interactionInset}
      onLongPress={onLongPress}
      onPress={onPress}
      className={joinClassNames("relative flex-row items-center", className)}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[
        baseStyle,
        pressed && !isDisabled
          ? { backgroundColor: color("accent"), opacity: 0.74 }
          : null,
      ]}
      {...props}
    >
      {content}
    </Pressable>
  );
}

function getChildKey(child: ReactNode, index: number) {
  if (
    typeof child === "object" &&
    child !== null &&
    "key" in child &&
    child.key !== null
  ) {
    return String(child.key);
  }
  return String(index);
}
