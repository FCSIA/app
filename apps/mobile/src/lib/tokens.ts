import type { TextStyle } from "react-native";
import { radii, spacing } from "@ia/design-tokens";

export { radii, spacing };

/**
 * The website's font. Each weight is its own file, so text names the file for
 * its weight instead of setting `fontWeight`, which would thicken it again.
 */
export const fonts = {
  regular: "WorkSans-Regular",
  medium: "WorkSans-Medium",
  semibold: "WorkSans-SemiBold",
  bold: "WorkSans-Bold",
} as const;

// Body copy has its own face so labels, names and headings retain Work Sans.
export const proseFonts = {
  regular: "IACompact-Regular",
  semibold: "IACompact-SemiBold",
} as const;

export function fontForWeight(weight: TextStyle["fontWeight"], prose = false) {
  const value = weight === "bold" ? 700 : Number(weight) || 400;
  if (prose) return value >= 600 ? proseFonts.semibold : proseFonts.regular;
  return value >= 700 ? fonts.bold : value >= 600 ? fonts.semibold : value >= 500 ? fonts.medium : fonts.regular;
}

/** The website's type sizes, one step larger where its text is meant for a mouse and a big screen. Large text is set tighter. */
export const text = {
  /** A number read at a glance, such as the time left in class. */
  figure: { fontSize: 44, fontWeight: "600", lineHeight: 48, letterSpacing: -1.6 },
  /** The name of a tab, at the top of its page. */
  largeTitle: { fontSize: 24, fontWeight: "700", lineHeight: 30, letterSpacing: -0.6 },
  display: { fontSize: 26, fontWeight: "700", lineHeight: 32, letterSpacing: -0.5 },
  title: { fontSize: 20, fontWeight: "600", lineHeight: 26, letterSpacing: -0.3 },
  section: { fontSize: 16, fontWeight: "600", lineHeight: 24, letterSpacing: -0.2 },
  body: { fontSize: 14, fontWeight: "400", lineHeight: 20 },
  label: { fontSize: 14, fontWeight: "500", lineHeight: 20 },
  caption: { fontSize: 13, fontWeight: "400", lineHeight: 18 },
  overline: { fontSize: 12, fontWeight: "500", lineHeight: 16 },
} as const;

/**
 * The gaps every page shares. The space between two groups is twice the space
 * inside one, which is what makes a page read as groups instead of a wall.
 */
export const layout = {
  /** Between the groups on a page. */
  pageGap: spacing.xl,
  /** From a group's title to its content, and between cards in one group. */
  groupGap: spacing.md,
  /** Inside a card, and at the sides of its rows. */
  cardPadding: spacing.lg,
  /** Above and below the text in a row. */
  rowPadding: spacing.md,
  rowMinHeight: 56,
  /** Between a row's title and the line under it. */
  textGap: 4,
  /** The circle behind a row's icon. */
  iconTile: 36,
} as const;

/** Where the line between two rows starts when they lead with something `width` wide. */
export function rowInset(width: number = layout.iconTile) {
  return layout.cardPadding + width + spacing.md;
}

/**
 * How far the phone's own text-size setting may enlarge text. Rows and buttons
 * still fit at this size; beyond it titles start to truncate.
 */
export const MAX_FONT_SCALE = 1.3;

export const elevation = {
  none: {
    shadowOpacity: 0,
    elevation: 0,
  },
  sm: {
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  md: {
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 2,
  },
} as const;

export const duration = { fast: 150, base: 220, slow: 320 } as const;

/**
 * Task-level density, not a global display preference.
 *
 * Compact geometry is intentionally smaller than the minimum touch target.
 * Interactive primitives should expand their hit area to `touchTarget` rather
 * than making every visible row or control 44px tall.
 */
export const densityMetrics = {
  compact: {
    visualControlHeight: 40,
    rowMinHeight: 48,
    touchTarget: 44,
    sectionHeaderHeight: 36,
    horizontalInset: spacing.md,
    contentGap: spacing.md,
    verticalGap: spacing.sm,
    iconSize: 20,
    radius: 8,
  },
  default: {
    visualControlHeight: 44,
    rowMinHeight: 52,
    touchTarget: 44,
    sectionHeaderHeight: 36,
    horizontalInset: spacing.lg,
    contentGap: spacing.md,
    verticalGap: 10,
    iconSize: 20,
    radius: radii.sm,
  },
  comfortable: {
    visualControlHeight: 48,
    rowMinHeight: 56,
    touchTarget: 48,
    sectionHeaderHeight: 40,
    horizontalInset: spacing.lg,
    contentGap: spacing.md,
    verticalGap: spacing.md,
    iconSize: 22,
    radius: radii.md,
  },
} as const;

export type Density = keyof typeof densityMetrics;
