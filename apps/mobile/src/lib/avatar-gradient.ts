import { avatarGradientHues } from "~/apps/shared/avatar-gradient";

/**
 * The website's avatar colors. It writes them in oklch, which the phone cannot
 * draw, so they are converted here.
 */
export function avatarGradient(seed: string, dark: boolean) {
  const { from, to } = avatarGradientHues(seed);
  return dark
    ? { from: oklch(0.5, 0.11, from), to: oklch(0.38, 0.1, to), ink: oklch(0.97, 0.02, from) }
    : { from: oklch(0.86, 0.09, from), to: oklch(0.74, 0.12, to), ink: oklch(0.3, 0.07, from) };
}

function oklch(lightness: number, chroma: number, hue: number) {
  const angle = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(angle);
  const b = chroma * Math.sin(angle);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channels = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${channels.map((value) => {
    const linear = Math.min(1, Math.max(0, value));
    const encoded = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255).toString(16).padStart(2, "0");
  }).join("")}`;
}
