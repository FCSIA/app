export type ThemeName = "light" | "dark" | "high-contrast" | "bubblegum" | "bubblegum-dark" | "custom";

export type ThemeTokens = {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarPrimary: string;
  sidebarPrimaryForeground: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  sidebarBorder: string;
  sidebarRing: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
};

export const badgeColors = {
  gray: "#a3a3a3",
  red: "#ef4444",
  orange: "#f97316",
  amber: "#f59e0b",
  yellow: "#eab308",
  lime: "#84cc16",
  green: "#22c55e",
  emerald: "#10b981",
  teal: "#14b8a6",
  cyan: "#06b6d4",
  blue: "#3b82f6",
  indigo: "#6366f1",
  violet: "#8b5cf6",
  purple: "#a855f7",
  fuchsia: "#d946ef",
  pink: "#ec4899",
  rose: "#f43f5e",
} as const;

export type BadgeColor = keyof typeof badgeColors;

export const themes: Record<ThemeName, ThemeTokens> = {
  light: {
    background: "150 10% 98%",
    foreground: "150 10% 10%",
    card: "0 0% 100%",
    cardForeground: "150 10% 10%",
    popover: "0 0% 100%",
    popoverForeground: "150 10% 10%",
    primary: "24 90% 34%",
    primaryForeground: "0 0% 100%",
    secondary: "150 8% 94%",
    secondaryForeground: "150 10% 18%",
    muted: "150 8% 96%",
    mutedForeground: "150 6% 37%",
    accent: "150 8% 94%",
    accentForeground: "150 10% 18%",
    destructive: "0 70% 37%",
    destructiveForeground: "0 0% 100%",
    border: "150 8% 90%",
    input: "150 8% 50%",
    ring: "24 90% 34%",
    chart1: "215 90% 60%",
    chart2: "25 90% 58%",
    chart3: "270 65% 65%",
    chart4: "142 68% 45%",
    chart5: "45 95% 58%",
    sidebar: "150 8% 6%",
    sidebarForeground: "150 5% 82%",
    sidebarPrimary: "24 90% 34%",
    sidebarPrimaryForeground: "0 0% 100%",
    sidebarAccent: "150 6% 14%",
    sidebarAccentForeground: "0 0% 100%",
    sidebarBorder: "150 6% 14%",
    sidebarRing: "24 90% 34%",
  },
  dark: {
    background: "220 22% 8%",
    foreground: "210 18% 95%",
    card: "220 20% 11%",
    cardForeground: "210 18% 95%",
    popover: "220 20% 11%",
    popoverForeground: "210 18% 95%",
    primary: "24 94% 58%",
    primaryForeground: "25 12% 8%",
    secondary: "220 18% 17%",
    secondaryForeground: "210 16% 92%",
    muted: "220 16% 14%",
    mutedForeground: "215 14% 70%",
    accent: "220 22% 19%",
    accentForeground: "210 16% 92%",
    destructive: "0 80% 72%",
    destructiveForeground: "0 0% 0%",
    border: "220 14% 28%",
    input: "220 14% 52%",
    ring: "24 94% 58%",
    chart1: "215 90% 65%",
    chart2: "25 92% 62%",
    chart3: "270 70% 70%",
    chart4: "142 70% 55%",
    chart5: "45 95% 62%",
    sidebar: "220 24% 6%",
    sidebarForeground: "210 14% 82%",
    sidebarPrimary: "24 94% 58%",
    sidebarPrimaryForeground: "25 12% 8%",
    sidebarAccent: "220 18% 15%",
    sidebarAccentForeground: "210 16% 92%",
    sidebarBorder: "220 14% 24%",
    sidebarRing: "24 94% 58%",
  },
  "high-contrast": {
    background: "0 0% 0%",
    foreground: "0 0% 100%",
    card: "0 0% 0%",
    cardForeground: "0 0% 100%",
    popover: "0 0% 0%",
    popoverForeground: "0 0% 100%",
    primary: "48 100% 60%",
    primaryForeground: "0 0% 0%",
    secondary: "0 0% 12%",
    secondaryForeground: "0 0% 100%",
    muted: "0 0% 8%",
    mutedForeground: "0 0% 88%",
    accent: "0 0% 12%",
    accentForeground: "0 0% 100%",
    destructive: "0 100% 69%",
    destructiveForeground: "0 0% 0%",
    border: "0 0% 100%",
    input: "0 0% 100%",
    ring: "48 100% 60%",
    chart1: "48 100% 60%",
    chart2: "0 100% 69%",
    chart3: "120 100% 69%",
    chart4: "200 100% 69%",
    chart5: "300 100% 70%",
    sidebar: "0 0% 0%",
    sidebarForeground: "0 0% 100%",
    sidebarPrimary: "48 100% 60%",
    sidebarPrimaryForeground: "0 0% 0%",
    sidebarAccent: "0 0% 12%",
    sidebarAccentForeground: "0 0% 100%",
    sidebarBorder: "0 0% 100%",
    sidebarRing: "48 100% 60%",
  },
  bubblegum: {
    background: "335 55% 95%",
    foreground: "330 55% 14%",
    card: "340 45% 99%",
    cardForeground: "330 55% 14%",
    popover: "340 45% 99%",
    popoverForeground: "330 55% 14%",
    primary: "328 75% 35%",
    primaryForeground: "0 0% 100%",
    secondary: "335 48% 91%",
    secondaryForeground: "330 55% 20%",
    muted: "335 35% 94%",
    mutedForeground: "330 30% 36%",
    accent: "300 45% 90%",
    accentForeground: "290 50% 22%",
    destructive: "0 70% 37%",
    destructiveForeground: "0 0% 100%",
    border: "330 25% 82%",
    input: "330 30% 55%",
    ring: "328 75% 35%",
    chart1: "328 92% 58%",
    chart2: "290 78% 60%",
    chart3: "200 82% 58%",
    chart4: "45 95% 58%",
    chart5: "150 62% 50%",
    sidebar: "330 50% 20%",
    sidebarForeground: "340 100% 96%",
    sidebarPrimary: "328 75% 65%",
    sidebarPrimaryForeground: "330 55% 14%",
    sidebarAccent: "330 38% 26%",
    sidebarAccentForeground: "0 0% 100%",
    sidebarBorder: "330 30% 32%",
    sidebarRing: "328 75% 65%",
  },
  "bubblegum-dark": {
    background: "330 36% 6%",
    foreground: "330 24% 96%",
    card: "330 30% 10%",
    cardForeground: "330 24% 96%",
    popover: "330 30% 10%",
    popoverForeground: "330 24% 96%",
    primary: "328 90% 68%",
    primaryForeground: "330 62% 13%",
    secondary: "330 25% 15%",
    secondaryForeground: "330 25% 93%",
    muted: "330 24% 12%",
    mutedForeground: "330 15% 68%",
    accent: "290 32% 20%",
    accentForeground: "290 20% 94%",
    destructive: "0 80% 72%",
    destructiveForeground: "0 0% 8%",
    border: "330 22% 21%",
    input: "330 18% 56%",
    ring: "328 90% 68%",
    chart1: "328 90% 68%",
    chart2: "290 72% 72%",
    chart3: "200 82% 68%",
    chart4: "45 95% 65%",
    chart5: "150 62% 60%",
    sidebar: "330 36% 5%",
    sidebarForeground: "330 20% 86%",
    sidebarPrimary: "328 90% 68%",
    sidebarPrimaryForeground: "330 62% 13%",
    sidebarAccent: "330 24% 12%",
    sidebarAccentForeground: "330 20% 92%",
    sidebarBorder: "330 20% 14%",
    sidebarRing: "328 90% 68%",
  },
  custom: {
    background: "150 8% 4%",
    foreground: "150 5% 96%",
    card: "150 8% 7%",
    cardForeground: "150 5% 96%",
    popover: "150 8% 7%",
    popoverForeground: "150 5% 96%",
    primary: "24 94% 58%",
    primaryForeground: "25 12% 8%",
    secondary: "150 6% 12%",
    secondaryForeground: "150 5% 92%",
    muted: "150 6% 10%",
    mutedForeground: "150 5% 60%",
    accent: "150 6% 12%",
    accentForeground: "150 5% 92%",
    destructive: "0 80% 72%",
    destructiveForeground: "0 0% 0%",
    border: "150 6% 14%",
    input: "150 6% 50%",
    ring: "24 94% 58%",
    chart1: "215 90% 65%",
    chart2: "25 92% 62%",
    chart3: "270 70% 70%",
    chart4: "142 70% 55%",
    chart5: "45 95% 62%",
    sidebar: "150 10% 3%",
    sidebarForeground: "150 5% 82%",
    sidebarPrimary: "24 94% 58%",
    sidebarPrimaryForeground: "25 12% 8%",
    sidebarAccent: "150 6% 10%",
    sidebarAccentForeground: "150 5% 92%",
    sidebarBorder: "150 6% 10%",
    sidebarRing: "24 94% 58%",
  },
};

export const radii = {
  /** Pictures and small blocks inside a card. */
  sm: 10,
  md: 14,
  /** Cards and other containers. */
  lg: 20,
  xl: 24,
  card: 20,
  /** Buttons, chips, search, tabs, and the circles behind icons. */
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
} as const;

export const typography = {
  fontFamily: "WorkSans",
  sizes: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 18,
    xl: 24,
    "2xl": 32,
  },
} as const;

export * from "./color";
