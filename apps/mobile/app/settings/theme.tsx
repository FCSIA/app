import { useMemo, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Check, RotateCcw } from "lucide-react-native";
import {
  blackOrWhiteOn,
  contrastRatio,
  hexToHslToken,
  hsl,
  hslTokenToRgb,
  parseHex as parseHexColor,
  rgbToHex,
  rgbToHsl,
  THEME_NAMES,
  themes,
  type ThemeName,
  type ThemeTokens,
} from "@ia/design-tokens";
import { AppDetailHeader } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import { Button, PressableScale, TextField, Txt, Switch, ListRow, useToast } from "@/components/ui";
import { useCurrentUser } from "@/lib/auth";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useGifAutoplay } from "@/lib/gif-playback";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";

const names = THEME_NAMES;
const editableColors = [
  { key: "background", label: "Background" },
  { key: "card", label: "Cards" },
  { key: "foreground", label: "Text" },
  { key: "primary", label: "Buttons" },
  { key: "accent", label: "Highlights" },
] as const;

const themeLabels: Record<ThemeName, string> = {
  light: "Light",
  dark: "Dark",
  "high-contrast": "High contrast",
  bubblegum: "Bubblegum",
  "bubblegum-dark": "Bubblegum Dark",
  custom: "Custom",
};

const swatches = [
  "#f8fafc",
  "#111827",
  "#f97316",
  "#2563eb",
  "#16a34a",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#facc15",
  "#ef4444",
] as const;

export default function ThemeScreen() {
  const theme = useTheme();
  const { showToast } = useToast();
  const [openColor, setOpenColor] = useState<string | null>(editableColors[0].key);
  const [draftHex, setDraftHex] = useState<Record<string, string>>(() => makeDraft(theme.customTokens));
  const customPreview = useMemo(() => {
    const next = { ...theme.customTokens };
    for (const item of editableColors) {
      const token = hexToHslToken(normalizeHexInput(draftHex[item.key]), { shorthand: true });
      if (token) next[item.key] = token;
    }
    applyReadablePairs(next);
    return next;
  }, [draftHex, theme.customTokens]);

  const problem = unreadableText(customPreview);

  function selectTheme(name: ThemeName) {
    theme.setTheme(name);
    if (name === "custom") setDraftHex(makeDraft(theme.customTokens));
  }

  function updateDraft(key: keyof ThemeTokens, hexValue: string) {
    setDraftHex((current) => ({ ...current, [key]: normalizeHexInput(hexValue) }));
  }

  function saveCustom() {
    theme.setCustomTokens(customPreview);
    setDraftHex(makeDraft(customPreview));
    showToast({ title: "Custom theme saved", tone: "success" });
  }

  function resetCustom() {
    theme.setCustomTokens(themes.custom);
    setDraftHex(makeDraft(themes.custom));
    showToast({ title: "Custom theme reset", tone: "success" });
  }

  return (
    <SwipePages
      header={(menu) => <AppDetailHeader title="Appearance" menu={menu} />}
      pages={[
        { id: "theme", title: "Theme", content: (
        <View
          accessibilityRole="radiogroup"
          style={{
            overflow: "hidden",
            borderRadius: radii.lg,
            borderWidth: theme.cardBorder,
            boxShadow: theme.cardShadow,
            borderColor: theme.color("border"),
            backgroundColor: theme.color("card"),
          }}
        >
          {names.map((name, index) => {
            const tokens = name === "custom" ? customPreview : themes[name];
            const selected = theme.name === name;
            return (
              <PressableScale
                key={name}
                accessibilityRole="radio"
                accessibilityLabel={`${themeLabels[name]} theme`}
                accessibilityState={{ checked: selected, selected }}
                onPress={() => selectTheme(name)}
                style={{
                  minHeight: layout.rowMinHeight,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.md,
                }}
              >
                {index ? <View style={{ position: "absolute", top: 0, right: spacing.lg, left: spacing.lg, height: StyleSheet.hairlineWidth, backgroundColor: theme.color("border") }} /> : null}
                <Txt numberOfLines={1} style={{ flex: 1 }}>
                  {themeLabels[name]}
                </Txt>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ flexDirection: "row", gap: spacing.xs }}
                >
                  {(["background", "card", "primary", "foreground"] as const).map((key) => (
                    <ColorPreview
                      key={key}
                      color={hsl(tokens[key])}
                      border={hsl(tokens.border)}
                      size={20}
                    />
                  ))}
                </View>
                <View style={{ width: 24, alignItems: "center" }}>
                  {selected ? <Check size={19} strokeWidth={2.5} color={theme.color("primary")} /> : null}
                </View>
              </PressableScale>
            );
          })}
        </View>
        ) },
        { id: "custom", title: "Colors", content: (
          <>
                <View>
          {editableColors.map((item, index) => (
            <ColorEditor
              key={item.key}
              label={item.label}
              value={draftHex[item.key]}
              preview={hexToRgb(draftHex[item.key]) ?? hsl(customPreview[item.key])}
              open={openColor === item.key}
              separated={index > 0}
              onOpen={() => setOpenColor(openColor === item.key ? null : item.key)}
              onChange={(value) => updateDraft(item.key, value)}
            />
          ))}
        </View>

        <ThemePreview tokens={customPreview} />
        {problem ? <Txt tone="destructive" accessibilityLiveRegion="polite">{problem}</Txt> : null}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button title="Save colors" disabled={!!problem} onPress={saveCustom} style={{ flexGrow: 1, minWidth: 180 }} />
          <Button
            title="Reset"
            variant="tertiary"
            icon={RotateCcw}
            onPress={resetCustom}
            style={{ minWidth: 112 }}
          />
        </View>
          </>
        ) },
        { id: "display", title: "Display", content: <DisplaySettings /> },
      ]}
    />
  );
}

function DisplaySettings() {
  const { autoplay, setAutoplay } = useGifAutoplay();
  const use24HourTime = useCurrentUser()?.use24HourTime ?? false;
  const updateTimeFormat = useMutation(api.users.me.updateTimeFormat).withOptimisticUpdate((store, { use24HourTime: next }) => {
    const me = store.getQuery(api.users.me.me, {});
    if (me) store.setQuery(api.users.me.me, {}, { ...me, use24HourTime: next });
  });
  const { showToast } = useToast();

  async function changeClock(next: boolean) {
    try {
      await updateTimeFormat({ use24HourTime: next });
    } catch (error) {
      showToast({ title: "Clock not changed", body: errorMessage(error), tone: "warning" });
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <ListRow title="24-hour clock" trailing={
        <Switch label="24-hour clock" value={use24HourTime} onValueChange={(next) => void changeClock(next)} />
      } />
      <ListRow title="Autoplay GIFs" trailing={
        <Switch label="Autoplay GIFs" value={autoplay} onValueChange={(next) => {
          void setAutoplay(next).catch(() => showToast({ title: "Playback setting not saved", tone: "warning" }));
        }} />
      } />
    </View>
  );
}

/** One color on one line. Its swatches open underneath when it is the one being changed. */
function ColorEditor({
  label,
  value,
  preview,
  open,
  separated,
  onOpen,
  onChange,
}: {
  label: string;
  value: string;
  preview: string;
  open: boolean;
  separated: boolean;
  onOpen: () => void;
  onChange: (value: string) => void;
}) {
  const { color } = useTheme();
  const isValid = parseHex(value) !== null;
  const normalizedValue = normalizeHexInput(value).toLowerCase();

  return (
    <View style={{ paddingVertical: spacing.sm, borderTopWidth: separated ? 1 : 0, borderTopColor: color("border") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <PressableScale
          accessibilityLabel={`${label} color`}
          accessibilityState={{ expanded: open }}
          onPress={onOpen}
          style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md }}
        >
          <ColorPreview color={preview} border={color("border")} size={26} />
          <Txt variant="label">{label}</Txt>
        </PressableScale>
        <View style={{ width: 118 }}>
          <TextField
            accessibilityLabel={`${label} hex value`}
            accessibilityHint="Enter three or six hexadecimal digits."
            density="compact"
            value={value}
            onChangeText={onChange}
            onFocus={open ? undefined : onOpen}
            placeholder="#f97316"
            autoCapitalize="none"
            autoCorrect={false}
            style={{ borderColor: color(isValid ? "border" : "destructive") }}
          />
        </View>
      </View>
      {!isValid ? <Txt variant="caption" tone="destructive">Enter 3 or 6 hex digits.</Txt> : null}
      {open ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {swatches.map((swatch) => (
            <ColorSwatch
              key={swatch}
              color={swatch}
              selected={normalizedValue === swatch}
              border={color("border")}
              selectedBorder={color("primary")}
              onPress={() => onChange(swatch)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ThemePreview({ tokens }: { tokens: ThemeTokens }) {
  return (
    <View
      accessible
      accessibilityLabel="Custom theme preview"
      style={{
        overflow: "hidden",
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: hsl(tokens.border),
        backgroundColor: hsl(tokens.background),
        padding: spacing.lg,
      }}
    >
      <View
        style={{
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: hsl(tokens.border),
          backgroundColor: hsl(tokens.card),
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ gap: spacing.xs }}>
          <Txt variant="label" style={{ color: hsl(tokens.cardForeground) }}>
            Preview
          </Txt>
          <Txt style={{ color: hsl(tokens.cardForeground) }}>Tomorrow’s schedule is ready.</Txt>
          <Txt variant="caption" style={{ color: hsl(tokens.mutedForeground) }}>
            Four classes · First period at 8:55 AM
          </Txt>
        </View>
        <View
          style={{
            alignSelf: "flex-start",
            minHeight: 44,
            borderRadius: radii.pill,
            backgroundColor: hsl(tokens.primary),
            paddingHorizontal: spacing.lg,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Txt variant="label" style={{ color: hsl(tokens.primaryForeground) }}>
            View schedule
          </Txt>
        </View>
      </View>
    </View>
  );
}

function ColorPreview({ color, border, size }: { color: string; border: string; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: color,
      }}
    />
  );
}

function ColorSwatch({
  color,
  selected,
  border,
  selectedBorder,
  onPress,
}: {
  color: string;
  selected: boolean;
  border: string;
  selectedBorder: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityLabel={`Use ${color}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ width: "20%", height: 44, alignItems: "center", justifyContent: "center" }}
    >
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: radii.pill,
          borderWidth: selected ? 3 : 1,
          borderColor: selected ? selectedBorder : border,
          backgroundColor: color,
        }}
      />
    </PressableScale>
  );
}

function makeDraft(tokens: ThemeTokens) {
  return Object.fromEntries(editableColors.map((item) => [item.key, hslTokenToHex(tokens[item.key])])) as Record<string, string>;
}

function normalizeHexInput(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function hslTokenToHex(token: string) {
  return rgbToHex(hslTokenToRgb(token));
}

function hexToRgb(value: string) {
  const rgb = parseHex(value);
  return rgb ? `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` : null;
}

function parseHex(value: string) {
  return parseHexColor(normalizeHexInput(value), { shorthand: true });
}

function applyReadablePairs(tokens: ThemeTokens) {
  tokens.primaryForeground = readableForeground(tokens.primary);
  tokens.accentForeground = readableForeground(tokens.accent);
  tokens.cardForeground = tokens.foreground;
  tokens.popover = tokens.card;
  tokens.popoverForeground = tokens.foreground;
  tokens.secondary = soften(tokens.card, tokens.background);
  tokens.secondaryForeground = tokens.foreground;
  tokens.muted = soften(tokens.card, tokens.background);
  tokens.mutedForeground = readableMuted(tokens.foreground, tokens.background);
  tokens.border = soften(tokens.foreground, tokens.background);
  tokens.input = tokens.border;
  tokens.ring = tokens.primary;
  tokens.sidebar = tokens.background;
  tokens.sidebarForeground = tokens.foreground;
  tokens.sidebarPrimary = tokens.primary;
  tokens.sidebarPrimaryForeground = tokens.primaryForeground;
  tokens.sidebarAccent = tokens.accent;
  tokens.sidebarAccentForeground = tokens.accentForeground;
  tokens.sidebarBorder = tokens.border;
  tokens.sidebarRing = tokens.primary;
}

function readableForeground(token: string) {
  const rgb = parseHex(hslTokenToHex(token));
  return rgb && blackOrWhiteOn(rgb) === "black" ? "150 10% 10%" : "0 0% 100%";
}

/** Says which colors would leave words unreadable, so they can't be saved by accident. */
function unreadableText(tokens: ThemeTokens) {
  const clashes = (["background", "card"] as const).filter((key) => {
    const text = parseHex(hslTokenToHex(tokens.foreground));
    const behind = parseHex(hslTokenToHex(tokens[key]));
    return text && behind && contrastRatio(text, behind) < 4.5;
  });
  if (!clashes.length) return null;
  const where = clashes.map((key) => (key === "card" ? "cards" : "the background")).join(" and ");
  return `Text is too hard to read on ${where}. Make one lighter or darker.`;
}

function readableMuted(foreground: string, background: string) {
  const fg = rgbToHslFromToken(foreground);
  const bg = rgbToHslFromToken(background);
  return `${Math.round(fg.h)} ${Math.round(fg.s * 100)}% ${bg.l > 0.5 ? "38%" : "66%"}`;
}

function soften(foreground: string, background: string) {
  const fg = rgbToHslFromToken(foreground);
  const bg = rgbToHslFromToken(background);
  return `${Math.round(fg.h)} ${Math.round(Math.min(fg.s, 0.18) * 100)}% ${bg.l > 0.5 ? "92%" : "14%"}`;
}

function rgbToHslFromToken(token: string) {
  const hex = hslTokenToHex(token);
  const rgb = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  return rgbToHsl(rgb);
}
