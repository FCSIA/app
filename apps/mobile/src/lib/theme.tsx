import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "./storage-keys";
import { themes, hsl, type ThemeName, type ThemeTokens } from "@ia/design-tokens";

type ThemeContextValue = {
  name: ThemeName;
  /** Which side the theme is on, for the parts the phone draws itself. */
  scheme: "light" | "dark";
  tokens: ThemeTokens;
  customTokens: ThemeTokens;
  setTheme: (name: ThemeName) => void;
  setCustomTokens: (tokens: ThemeTokens) => void;
  updateCustomToken: (key: keyof ThemeTokens, value: string) => void;
  color: (key: keyof ThemeTokens) => string;
  /** Cards stand out by their fill. Only high contrast, where every fill is black, needs an outline. */
  cardBorder: 0 | 1;
  /** Lifts a card off the page: a close and a soft shadow on light themes, a lit top edge on dark ones. */
  cardShadow: string | undefined;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_STORAGE_KEY = STORAGE_KEYS.theme;
const CUSTOM_THEME_STORAGE_KEY = STORAGE_KEYS.customTheme;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<ThemeName>("dark");
  const [customTokens, setCustomTokensState] = useState<ThemeTokens>(themes.custom);
  const tokens = name === "custom" ? customTokens : themes[name];

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY).then((stored) => {
      if (stored && stored in themes) setName(stored as ThemeName);
    });
    AsyncStorage.getItem(CUSTOM_THEME_STORAGE_KEY).then((stored) => {
      const parsed = parseStoredTheme(stored);
      if (parsed) setCustomTokensState(parsed);
    });
  }, []);

  // Alerts, the keyboard and date pickers are drawn by the phone, so tell it
  // which side the app's own theme is on or they turn unreadable.
  const scheme = isLight(tokens.background) ? "light" : "dark";
  useEffect(() => {
    Appearance.setColorScheme(scheme);
  }, [scheme]);

  function setTheme(next: ThemeName) {
    setName(next);
    AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
  }

  function setCustomTokens(next: ThemeTokens) {
    setCustomTokensState(next);
    setName("custom");
    AsyncStorage.multiSet([
      [THEME_STORAGE_KEY, "custom"],
      [CUSTOM_THEME_STORAGE_KEY, JSON.stringify(next)],
    ]).catch(() => {});
  }

  function updateCustomToken(key: keyof ThemeTokens, value: string) {
    setCustomTokens({ ...customTokens, [key]: value });
  }

  const value = useMemo<ThemeContextValue>(
    () => ({
      name,
      scheme,
      tokens,
      customTokens,
      setTheme,
      setCustomTokens,
      updateCustomToken,
      color: (key) => hsl(tokens[key]),
      cardBorder: name === "high-contrast" ? 1 : 0,
      cardShadow: cardShadow(name, scheme),
    }),
    [customTokens, name, scheme, tokens]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function cardShadow(name: ThemeName, scheme: "light" | "dark") {
  if (name === "high-contrast") return undefined;
  return scheme === "light"
    ? "0px 1px 2px rgba(20, 30, 40, 0.05), 0px 8px 24px rgba(20, 30, 40, 0.07)"
    : "inset 0px 1px 0px rgba(255, 255, 255, 0.05)";
}

/** Dark colors for whatever is inside, whichever theme is on, such as text over a photo. */
export function DarkSurface({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const value = useMemo<ThemeContextValue>(
    () => theme.scheme === "dark"
      ? theme
      : { ...theme, scheme: "dark", tokens: themes.dark, color: (key) => hsl(themes.dark[key]), cardShadow: cardShadow("dark", "dark") },
    [theme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider.");
  return context;
}

/** Whether a "hue saturation% lightness%" token is a light color. */
function isLight(token: string) {
  const lightness = Number.parseFloat(token.trim().split(/\s+/)[2] ?? "0");
  return lightness > 50;
}

function parseStoredTheme(stored: string | null) {
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as Partial<ThemeTokens>;
    const complete = { ...themes.custom, ...parsed };
    return complete;
  } catch {
    return null;
  }
}
